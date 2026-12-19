/* =========================================================
   IVAN CAPI LIGHTPAINTING
   Captura de toda la superficie luminosa: puntos, barras,
   colores, destellos y ráfagas.
========================================================= */

const video = document.getElementById("camera");
const canvas = document.getElementById("lightCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const cameraButton = document.getElementById("cameraButton");
const settingsButton = document.getElementById("settingsButton");
const closeSettings = document.getElementById("closeSettings");
const settingsPanel = document.getElementById("settingsPanel");
const recordingStatus = document.getElementById("recordingStatus");
const message = document.getElementById("message");

const zoomControl = document.getElementById("zoom");
const sensitivityControl = document.getElementById("sensitivity");
const trailMode = document.getElementById("trailMode");
const timerControl = document.getElementById("timer");

let cameraStream = null;
let recorder = null;
let recordedChunks = [];
let recordingCanvasStream = null;
let isRecording = false;
let isFinalizing = false;
let isStarting = false;
let animationId = null;
let firstFrame = null;
let zoomCapability = null;
let digitalZoomFactor = 1;
let lastAnalysisTime = 0;
let pendingVideoBlob = null;
let pendingPhotoBlob = null;
let traceSpeed = 75;
let lifecycleVersion = 0;
let recordingOrientation = null;

const trailCanvas = document.createElement("canvas");
const trailCtx = trailCanvas.getContext("2d");
const recordingCanvas = document.createElement("canvas");
const recordingCtx = recordingCanvas.getContext("2d");
const workCanvas = document.createElement("canvas");
const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
const previousCanvas = document.createElement("canvas");
const previousCtx = previousCanvas.getContext("2d", { willReadFrequently: true });
const lightMaskCanvas = document.createElement("canvas");
const lightMaskCtx = lightMaskCanvas.getContext("2d", { willReadFrequently: true });
const accumulationCanvas = document.createElement("canvas");
const accumulationCtx = accumulationCanvas.getContext("2d", { willReadFrequently: true });
// Referencia inmutable de la escena capturada al iniciar la toma.
const baselineCanvas = document.createElement("canvas");
const baselineCtx = baselineCanvas.getContext("2d", { willReadFrequently: true });

const ANALYSIS_WIDTH = 640;
let ANALYSIS_HEIGHT = 360;
const ANALYSIS_INTERVAL_MIN = 24;
const ANALYSIS_INTERVAL_MAX = 33;

// A mayor velocidad solicitada, muestreamos más a menudo, sin forzar
// más frecuencia que la que permitan la cámara y el navegador.
function getAnalysisInterval() {
  const speed = Math.max(0, Math.min(100, Number(traceSpeed) || 0));
  return Math.round(ANALYSIS_INTERVAL_MAX -
    (ANALYSIS_INTERVAL_MAX - ANALYSIS_INTERVAL_MIN) * speed / 100);
}

/* ---------------- GUARDADO ---------------- */

function installSaveStyles() {
  if (document.getElementById("saveDialogStyles")) return;
  const style = document.createElement("style");
  style.id = "saveDialogStyles";
  style.textContent = `
    #saveDialog{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.78);backdrop-filter:blur(8px)}
    #saveDialog.visible{display:flex}
    #saveDialog .save-card{width:min(100%,360px);padding:24px;color:white;background:#171d2a;border:1px solid rgba(255,255,255,.16);border-radius:18px;text-align:center;box-shadow:0 15px 50px rgba(0,0,0,.45)}
    #saveDialog h2{margin:0 0 8px;font-size:21px}
    #saveDialog p{margin:0 0 20px;color:#b8c0ce;font-size:14px}
    #saveDialog .save-options{display:grid;gap:10px}
    #saveDialog button{width:100%;padding:13px;border:1px solid rgba(255,255,255,.15);border-radius:10px;background:#283449;color:white;font-size:15px;font-weight:600}
    #saveDialog button.primary{background:#c62838;border-color:#c62838}
    #saveDialog button.discard{background:transparent;color:#ff9a9a}
    #clearButton{border-color:rgba(255,255,255,.25)}
  `;
  document.head.appendChild(style);
}

function updateSaveDialogOptions() {
  const dialog = document.getElementById("saveDialog");
  if (!dialog) return;
  const hasPhoto = Boolean(pendingPhotoBlob);
  const hasVideo = Boolean(pendingVideoBlob);
  const photo = dialog.querySelector('[data-save="photo"]');
  const videoOption = dialog.querySelector('[data-save="video"]');
  const both = dialog.querySelector('[data-save="both"]');
  if (photo) photo.hidden = !hasPhoto;
  if (videoOption) videoOption.hidden = !hasVideo;
  if (both) both.hidden = !(hasPhoto && hasVideo);
}

function createSaveDialog() {
  installSaveStyles();
  if (document.getElementById("saveDialog")) return;
  const dialog = document.createElement("div");
  dialog.id = "saveDialog";
  dialog.innerHTML = `
    <div class="save-card">
      <h2>¿Qué hacemos con esta toma?</h2>
      <p>Elige qué archivos quieres conservar.</p>
      <div class="save-options">
        <button data-save="photo">Guardar solo fotografía</button>
        <button data-save="video">Guardar solo vídeo</button>
        <button class="primary" data-save="both">Guardar foto y vídeo</button>
        <button class="discard" data-save="discard">Descartar toma</button>
      </div>
    </div>`;
  document.body.appendChild(dialog);
  dialog.querySelectorAll("[data-save]").forEach(button => {
    button.addEventListener("click", () => handleSaveChoice(button.dataset.save));
  });
}

/* ---------------- MENSAJES Y CONTROLES ---------------- */

function showMessage(text) {
  if (!message) return;
  message.textContent = text;
  message.style.display = "block";
  clearTimeout(showMessage.timeout);
  showMessage.timeout = setTimeout(() => { message.style.display = "none"; }, 3500);
}

function setMainButton(recording) {
  if (!cameraButton) return;
  cameraButton.disabled = false;
  cameraButton.innerHTML = recording
    ? '<span>■</span><small>Detener</small>'
    : '<span>●</span><small>Grabar</small>';
  cameraButton.classList.toggle("recording", recording);
  cameraButton.setAttribute("aria-label", recording ? "Detener grabación" : "Iniciar grabación");
  const galleryButton = document.getElementById("galleryButton");
  if (galleryButton) galleryButton.disabled = recording || isFinalizing;
}

function createTraceSpeedControl() {
  if (!settingsPanel || document.getElementById("traceSpeed")) return;
  const wrap = document.createElement("div");
  wrap.id = "traceSpeedWrap";
  wrap.style.cssText = "margin:14px 0;";
  const label = document.createElement("label");
  label.htmlFor = "traceSpeed";
  label.textContent = "Frecuencia de análisis";
  label.style.cssText = "display:block;margin-bottom:7px;";
  const range = document.createElement("input");
  range.type = "range"; range.id = "traceSpeed";
  range.min = "0"; range.max = "100"; range.step = "5"; range.value = String(traceSpeed);
  range.style.width = "100%";
  const caption = document.createElement("div");
  caption.style.cssText = "display:flex;justify-content:space-between;font-size:12px;opacity:.8;margin-top:4px;";
  caption.innerHTML = "<span>Normal</span><strong>Alta</strong>";
  const note = document.createElement("small");
  note.id = "traceSpeedNote";
  note.textContent = "Ajusta cada cuánto se analizan los fotogramas.";
  note.style.cssText = "display:block;font-size:11px;opacity:.7;margin-top:5px;";
  wrap.append(label, range, caption, note);
  const sensitivityLabel = settingsPanel.querySelector('label[for="sensitivity"]');
  if (sensitivityLabel) settingsPanel.insertBefore(wrap, sensitivityLabel);
  else settingsPanel.appendChild(wrap);
  try {
    const saved = Number(localStorage.getItem("ivanCapiTraceSpeed"));
    if (Number.isFinite(saved) && saved >= 0 && saved <= 100) {
      traceSpeed = saved; range.value = String(saved);
    }
  } catch (error) {}
  range.addEventListener("input", () => {
    traceSpeed = Number(range.value);
    try { localStorage.setItem("ivanCapiTraceSpeed", String(traceSpeed)); } catch (error) {}
    note.textContent = traceSpeed >= 80 ? "Análisis muy frecuente"
      : traceSpeed >= 55 ? "Análisis frecuente"
      : traceSpeed >= 30 ? "Análisis equilibrado" : "Análisis pausado";
  });
}

function createClearButton() {
  const mainButtons = document.querySelector(".main-buttons");
  if (!mainButtons || document.getElementById("clearButton")) return;
  const button = document.createElement("button");
  button.id = "clearButton";
  button.className = "control-button";
  button.innerHTML = '<span>⌫</span><small>Borrar</small>';
  if (settingsButton) mainButtons.insertBefore(button, settingsButton);
  else mainButtons.appendChild(button);
  button.addEventListener("click", () => {
    clearTrails();
    if (cameraStream && video.readyState >= 2) resetPreviousFrame();
    showMessage("Trazas borradas");
  });
}

function addSliderReadout(sliderId, suffix = "") {
  const slider = document.getElementById(sliderId);
  if (!slider || slider.dataset.readoutReady) return;
  const readout = document.createElement("span");
  readout.className = "slider-readout";
  const update = () => { readout.textContent = slider.value + suffix; };
  slider.insertAdjacentElement("afterend", readout);
  slider.addEventListener("input", update);
  slider.dataset.readoutReady = "true";
  update();
}

/* ---------------- LIENZOS ---------------- */

function updateAnalysisSize() {
  // El análisis debe tener la misma proporción que el área visible del vídeo
  // (object-fit: cover), no la proporción completa del sensor.
  const displayWidth = video.clientWidth || window.innerWidth || ANALYSIS_WIDTH;
  const displayHeight = video.clientHeight || window.innerHeight || 0.75 * ANALYSIS_WIDTH;
  const ratio = displayHeight / displayWidth;
  ANALYSIS_HEIGHT = Math.max(160, Math.round(ANALYSIS_WIDTH * ratio));
  for (const c of [workCanvas, previousCanvas, lightMaskCanvas, accumulationCanvas, baselineCanvas]) {
    c.width = ANALYSIS_WIDTH;
    c.height = ANALYSIS_HEIGHT;
  }
}

// Reproduce el recorte centrado de CSS object-fit: cover.
// Se usa en análisis, referencia y fondo para mantener coordenadas coincidentes.
function drawVideoCover(targetCtx, targetWidth, targetHeight, source = video) {
  const inputWidth = source?.videoWidth || source?.width || 0;
  const inputHeight = source?.videoHeight || source?.height || 0;
  if (!inputWidth || !inputHeight || !targetWidth || !targetHeight) return;
  const scale = Math.max(targetWidth / inputWidth, targetHeight / inputHeight);
  // El zoom digital se aplica como recorte de fuente, no como una segunda
  // transformación del lienzo. Análisis, fondo y vídeo usan el mismo encuadre.
  const zoom = Math.max(1, digitalZoomFactor || 1);
  const sourceWidth = inputWidth / scale / zoom;
  const sourceHeight = inputHeight / scale / zoom;
  const sourceX = (inputWidth - sourceWidth) / 2;
  const sourceY = (inputHeight - sourceHeight) / 2;
  targetCtx.drawImage(
    source,
    sourceX, sourceY, sourceWidth, sourceHeight,
    0, 0, targetWidth, targetHeight
  );
}

function resizeCanvases() {
  const width = Math.max(1, Math.floor(video.clientWidth || window.innerWidth));
  const height = Math.max(1, Math.floor(video.clientHeight || window.innerHeight));
  if (canvas.width === width && canvas.height === height) return;
  if (isRecording || isFinalizing) return;
  canvas.width = width; canvas.height = height;
  trailCanvas.width = width; trailCanvas.height = height;
  recordingCanvas.width = width; recordingCanvas.height = height;
  clearTrails();
}

function clearTrails() {
  trailCtx.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
  accumulationCtx.clearRect(0, 0, accumulationCanvas.width, accumulationCanvas.height);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function captureFirstFrame() {
  if (!video.videoWidth || !video.videoHeight || !canvas.width || !canvas.height) return;

  // Conserva el fondo al máximo tamaño nativo disponible, manteniendo
  // exactamente la proporción del área visible que usa el análisis.
  const displayRatio = canvas.height / canvas.width;
  let outputWidth = video.videoWidth;
  let outputHeight = Math.round(outputWidth * displayRatio);
  if (outputHeight > video.videoHeight) {
    outputHeight = video.videoHeight;
    outputWidth = Math.round(outputHeight / displayRatio);
  }

  const base = document.createElement("canvas");
  base.width = outputWidth;
  base.height = outputHeight;
  drawVideoCover(base.getContext("2d"), base.width, base.height);
  firstFrame = base;
  // La referencia de detección se deriva de la misma primera fotografía.
  // No se actualiza con fotogramas posteriores durante la toma.
  baselineCtx.clearRect(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  baselineCtx.drawImage(firstFrame, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
}

/* ---------------- CÁMARA Y EXPOSICIÓN ---------------- */

async function setCameraExposureMode(mode) {
  const track = cameraStream?.getVideoTracks()[0];
  if (!track || !track.getCapabilities || !track.applyConstraints) return false;
  try {
    const capabilities = track.getCapabilities();
    const modes = capabilities.exposureMode || [];
    if (!modes.includes(mode)) return false;
    await track.applyConstraints({ advanced: [{ exposureMode: mode }] });
    // Que applyConstraints se resuelva no garantiza que el dispositivo
    // haya aplicado el modo solicitado: comprobamos la configuración efectiva.
    const settings = track.getSettings ? track.getSettings() : {};
    return settings.exposureMode === mode;
  } catch (error) {
    console.info("Modo de exposición no disponible:", error);
    return false;
  }
}

async function tryLockCameraExposure() {
  return await setCameraExposureMode("locked");
}

async function startCamera() {
  if (cameraStream) return true;
  const startupLifecycleVersion = lifecycleVersion;
  if (!navigator.mediaDevices?.getUserMedia) {
    showMessage("La cámara necesita HTTPS y un navegador compatible.");
    return false;
  }
  let requestedStream = null;
  try {
    requestedStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }
    });
    // Si la página se suspendió mientras el permiso/cámara estaba pendiente,
    // no debemos conservar un stream que llega tarde desde getUserMedia.
    if (startupLifecycleVersion !== lifecycleVersion) {
      requestedStream.getTracks().forEach(track => track.stop());
      return false;
    }
    cameraStream = requestedStream;
    video.srcObject = cameraStream;
    await video.play();
    if (startupLifecycleVersion !== lifecycleVersion) {
      requestedStream.getTracks().forEach(track => track.stop());
      if (cameraStream === requestedStream) cameraStream = null;
      if (video.srcObject === requestedStream) video.srcObject = null;
      return false;
    }
    if (!video.videoWidth) {
      await new Promise(resolve => video.addEventListener("loadedmetadata", resolve, { once: true }));
    }
    if (startupLifecycleVersion !== lifecycleVersion) {
      requestedStream.getTracks().forEach(track => track.stop());
      if (cameraStream === requestedStream) cameraStream = null;
      if (video.srcObject === requestedStream) video.srcObject = null;
      return false;
    }
    updateAnalysisSize();
    resizeCanvases();
    firstFrame = null;
    await setupZoom();
    if (startupLifecycleVersion !== lifecycleVersion) {
      requestedStream.getTracks().forEach(track => track.stop());
      if (cameraStream === requestedStream) cameraStream = null;
      if (video.srcObject === requestedStream) video.srcObject = null;
      return false;
    }
    recordingStatus.textContent = "CAMARA ACTIVA";
    setMainButton(false);
    showMessage("Cámara preparada");
    if (!animationId) animationId = requestAnimationFrame(processFrames);
    return true;
  } catch (error) {
    console.error("Error de cámara:", error);
    requestedStream?.getTracks?.().forEach(track => track.stop());
    cameraStream = null;
    video.srcObject = null;
    recordingStatus.textContent = "SIN CAMARA";
    showMessage("No se pudo activar la cámara. Revisa los permisos.");
    return false;
  }
}

/* ---------------- ZOOM ---------------- */

async function setupZoom() {
  const track = cameraStream?.getVideoTracks()[0];
  digitalZoomFactor = 1;
  video.style.transform = "";
  canvas.style.transform = "";
  if (!track || !zoomControl) return;
  try {
    const capabilities = track.getCapabilities();
    if (capabilities.zoom) {
      zoomCapability = capabilities.zoom;
      zoomControl.min = capabilities.zoom.min;
      zoomControl.max = capabilities.zoom.max;
      zoomControl.step = capabilities.zoom.step || 0.1;
      zoomControl.value = capabilities.zoom.min;
    } else {
      zoomCapability = null;
      zoomControl.min = 1; zoomControl.max = 5; zoomControl.step = 0.1; zoomControl.value = 1;
    }
  } catch (error) { zoomCapability = null; }
}

zoomControl?.addEventListener("input", async () => {
  if (!cameraStream) return;
  const track = cameraStream.getVideoTracks()[0];
  try {
    if (zoomCapability) {
      await track.applyConstraints({ advanced: [{ zoom: Number(zoomControl.value) }] });
    } else {
      const value = Number(zoomControl.value);
      digitalZoomFactor = Math.max(1, value);
      video.style.transform = `scale(${digitalZoomFactor})`;
      video.style.transformOrigin = "center center";
      // El lienzo no se transforma: sus píxeles ya se calculan con el
      // mismo recorte digital que la imagen de cámara.
      canvas.style.transform = "";
      showMessage("Zoom digital");
    }
  } catch (error) { console.log("No se pudo aplicar el zoom:", error); }
});

/* ---------------- REFERENCIA ENTRE FOTOGRAMAS ---------------- */

function resetPreviousFrame() {
  if (!video.videoWidth) return;
  drawVideoCover(workCtx, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  previousCtx.clearRect(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  previousCtx.drawImage(workCanvas, 0, 0);
}

/* =========================================================
   DETECTOR NUEVO: PINTA TODA LA REGIÓN LUMINOSA
   No reduce una barra a un punto central. Cada píxel válido
   conserva su posición y color; las estelas se acumulan.
========================================================= */

function getPixelBrightness(r, g, b) {
  return Math.max(r, g, b);
}

// Brillo máximo de canal usado por el umbral del detector.
// No interviene en la política de sustitución RGB de la acumulación.
// Solo considera nueva una muestra que difiere de la fotografía inicial.
// La referencia es inmutable; la comparación RGB se hace por píxel y no
// combina canales ni convierte cambios de iluminación base en trazas.
function isNewLightComparedWithBase(r, g, b, baseR, baseG, baseB, threshold) {
  return Math.max(Math.abs(r - baseR), Math.abs(g - baseG), Math.abs(b - baseB)) >= threshold;
}

// Clasificación pura compartida por el detector y las pruebas de secuencia.
// Mantiene intactos los umbrales: solo separa la decisión por píxel del Canvas.
function isEligibleLightPixel(r, g, b, pr, pg, pb, br, bg, bb, brightnessThreshold, deltaThreshold) {
  const brightness = getPixelBrightness(r, g, b);
  const oldBrightness = getPixelBrightness(pr, pg, pb);
  const maxDelta = Math.max(Math.abs(r - pr), Math.abs(g - pg), Math.abs(b - pb));
  const brightnessDelta = brightness - oldBrightness;
  const maxChannel = Math.max(r, g, b);
  const minChannel = Math.min(r, g, b);
  const saturation = maxChannel === 0 ? 0 : (maxChannel - minChannel) / maxChannel;
  const brightEnough = brightness >= brightnessThreshold;
  const changedFromInitial = isNewLightComparedWithBase(r, g, b, br, bg, bb, deltaThreshold);
  const changedEnough = maxDelta >= deltaThreshold
    || brightnessDelta >= deltaThreshold
    || changedFromInitial;
  const colored = saturation >= 0.16;
  const whiteOrNeutral = brightness >= Math.max(205, brightnessThreshold + 18);
  return brightEnough && changedEnough && changedFromInitial && (colored || whiteOrNeutral);
}

// La acumulación conserva muestras RGB completas por píxel;
// los tres canales viajan juntos y no se sintetizan colores ni intensidades.
function shouldReplaceAccumulatedPixel(r, g, b) {
  // Cada muestra detectada es una observación real de la luz en ese instante.
  // La última muestra válida sustituye a la anterior para conservar cambios
  // reales de color e intensidad, sin mezclar canales ni sintetizar valores.
  return Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b);
}

function detectAndPaintAllLight(timestamp) {
  if (!isRecording || video.readyState < 2) return;

  drawVideoCover(workCtx, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  const current = workCtx.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  const previous = previousCtx.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  const baseline = baselineCtx.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  const src = current.data;
  const old = previous.data;
  const base = baseline.data;
  const out = lightMaskCtx.createImageData(ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  const dst = out.data;

  const sensitivity = Number(sensitivityControl?.value || 90);
  // Sensibilidad alta baja el umbral, sin convertir toda la escena en traza.
  const brightnessThreshold = Math.max(105, Math.min(225, 190 - (sensitivity - 10) * 0.58));
  const speedFactor = traceSpeed / 100;
  const deltaThreshold = 10 - speedFactor * 3.5;
  const total = ANALYSIS_WIDTH * ANALYSIS_HEIGHT;
  const active = new Uint8Array(total);

  // Primera pasada: detecta píxeles brillantes que han cambiado respecto
  // al fotograma anterior. Se comprueba cambio RGB, no solo brillo:
  // esto ayuda con luces de colores que alternan tonos.
  for (let p = 0, i = 0; p < total; p++, i += 4) {
    const r = src[i], g = src[i + 1], b = src[i + 2];
    const pr = old[i], pg = old[i + 1], pb = old[i + 2];
    const br = base[i], bg = base[i + 1], bb = base[i + 2];
    // La clasificación real por píxel se prueba directamente sin cámara física.
    // La máscara espacial posterior permanece intacta.
    if (isEligibleLightPixel(r, g, b, pr, pg, pb, br, bg, bb, brightnessThreshold, deltaThreshold)) active[p] = 1;
  }

  // Segunda pasada: elimina píxeles aislados de ruido, pero conserva
  // puntos muy intensos y componentes finos como punteros.
  for (let y = 0; y < ANALYSIS_HEIGHT; y++) {
    for (let x = 0; x < ANALYSIS_WIDTH; x++) {
      const p = y * ANALYSIS_WIDTH + x;
      if (!active[p]) continue;

      const i = p * 4;
      const brightness = getPixelBrightness(src[i], src[i + 1], src[i + 2]);
      let neighbours = 0;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(ANALYSIS_HEIGHT - 1, y + 1); yy++) {
        for (let xx = Math.max(0, x - 1); xx <= Math.min(ANALYSIS_WIDTH - 1, x + 1); xx++) {
          if (xx === x && yy === y) continue;
          if (active[yy * ANALYSIS_WIDTH + xx]) neighbours++;
        }
      }

      if (neighbours >= 1 || brightness >= 238) {
        dst[i] = src[i];
        dst[i + 1] = src[i + 1];
        dst[i + 2] = src[i + 2];
        dst[i + 3] = 255;
      }
    }
  }

  lightMaskCtx.putImageData(out, 0, 0);

  // Acumulación RGB por muestra completa: nunca se maximizan los canales
  // por separado ni se elige un color artificial. En cada posición, la
  // última muestra válida detectada sustituye a la anterior y conserva
  // el color e intensidad observados en ese instante. Al apagarse la luz,
  // el detector deja de emitir muestras y el último valor permanece.
  const accumulated = accumulationCtx.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  const acc = accumulated.data;
  for (let i = 0; i < dst.length; i += 4) {
    if (dst[i + 3] === 0) continue;
    if (shouldReplaceAccumulatedPixel(dst[i], dst[i + 1], dst[i + 2])) {
      acc[i] = dst[i];
      acc[i + 1] = dst[i + 1];
      acc[i + 2] = dst[i + 2];
      acc[i + 3] = 255;
    }
  }
  accumulationCtx.putImageData(accumulated, 0, 0);

  // La vista de trazas se reconstruye desde la acumulación persistente.
  // El modo natural modifica solo la presentación, no los datos guardados.
  const natural = trailMode?.value === "natural";
  trailCtx.save();
  trailCtx.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
  trailCtx.globalCompositeOperation = "source-over";
  trailCtx.globalAlpha = natural ? 0.88 : 1;
  // La ampliación de la máscara de luz debe conservar los límites y el RGB de cada muestra.
  // El suavizado interpolaba los bordes y reducía el grosor/longitud de barras finas.
  trailCtx.imageSmoothingEnabled = false;
  trailCtx.drawImage(accumulationCanvas, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT,
    0, 0, trailCanvas.width, trailCanvas.height);
  trailCtx.restore();

  // El fotograma actual pasa a ser la nueva referencia.
  previousCtx.clearRect(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
  previousCtx.drawImage(workCanvas, 0, 0);
}

function drawRecordingFrame(currentFrame = video) {
  if (!recordingCanvas.width || !currentFrame) return;

  // El vídeo final muestra el fotograma actual de cámara una sola vez:
  // Iván aparece trabajando y moviéndose, pero sus posiciones anteriores
  // no se acumulan. La fotografía final sigue usando firstFrame fijo.
  recordingCtx.clearRect(0, 0, recordingCanvas.width, recordingCanvas.height);
  recordingCtx.globalCompositeOperation = "source-over";
  const currentWidth = currentFrame.videoWidth || currentFrame.width || 0;
  const currentHeight = currentFrame.videoHeight || currentFrame.height || 0;
  if (currentWidth && currentHeight) {
    drawVideoCover(recordingCtx, recordingCanvas.width, recordingCanvas.height, currentFrame);
  } else {
    // Respaldo para inicialización y pruebas sin fotograma de cámara disponible.
    recordingCtx.drawImage(firstFrame, 0, 0, recordingCanvas.width, recordingCanvas.height);
  }

  // Solo esta capa persiste entre fotogramas: contiene las muestras de luz
  // detectadas, nunca una copia del cuerpo o del movimiento del artista.
  recordingCtx.globalCompositeOperation = "source-over";
  recordingCtx.drawImage(trailCanvas, 0, 0, recordingCanvas.width, recordingCanvas.height);
}

function processFrames(timestamp) {
  if (!cameraStream) return;
  if (video.readyState >= 2) {
    resizeCanvases();
    if (isRecording && timestamp - lastAnalysisTime >= getAnalysisInterval()) {
      detectAndPaintAllLight(timestamp);
      lastAnalysisTime = timestamp;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(trailCanvas, 0, 0);
    if (isRecording) drawRecordingFrame();
  }
  animationId = requestAnimationFrame(processFrames);
}

/* ---------------- TEMPORIZADOR Y FORMATO ---------------- */

function waitForTimer(seconds) {
  return new Promise(resolve => {
    if (seconds <= 0) return resolve();
    let remaining = seconds;
    showMessage("Comenzamos en " + remaining);
    const timer = setInterval(() => {
      remaining--;
      if (remaining > 0) showMessage("Comenzamos en " + remaining);
      else { clearInterval(timer); resolve(); }
    }, 1000);
  });
}

function isAppleMobilePlatform() {
  const platform = navigator.platform || "";
  const userAgent = navigator.userAgent || "";
  // iPadOS puede identificarse como MacIntel cuando usa navegación de escritorio.
  return /iPhone|iPad|iPod/i.test(userAgent) ||
    (platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function getVideoFormat() {
  const requiresMp4 = isAppleMobilePlatform();
  if (!window.MediaRecorder || typeof MediaRecorder.isTypeSupported !== "function") return "";
  // En iOS solicitamos MP4 cuando el navegador lo anuncia. Si no puede
  // confirmarlo, dejamos que MediaRecorder use su formato predeterminado:
  // Safari ya gestionaba así la exportación MP4 en la versión de referencia.
  // Nunca solicitamos WebM explícitamente en iOS; finishRecording valida
  // después el MIME real de los fragmentos antes de ofrecer el archivo.
  const formats = requiresMp4
    ? ["video/mp4"]
    : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  for (const format of formats) {
    try {
      if (MediaRecorder.isTypeSupported(format)) return format;
    } catch (error) {
      // La consulta MIME puede no estar disponible en algunos navegadores.
      return "";
    }
  }
  return "";
}

/* ---------------- GRABACIÓN ---------------- */

async function startRecording() {
  if (isRecording || isStarting || isFinalizing) return;
  const startupLifecycleVersion = lifecycleVersion;
  if (!cameraStream && !(await startCamera())) return;
  if (startupLifecycleVersion !== lifecycleVersion) return;
  if (!window.MediaRecorder || !recordingCanvas.captureStream) {
    showMessage("Este navegador no permite grabar el vídeo compuesto.");
    return;
  }

  isStarting = true;
  cameraButton.disabled = true;

  try {
    await waitForTimer(Number(timerControl?.value || 0));
    if (startupLifecycleVersion !== lifecycleVersion) return;
    clearTrails();
    await setCameraExposureMode("continuous");

    await new Promise(resolve => {
      showMessage("Midiendo la escena...");
      setTimeout(resolve, 2500);
    });
    if (startupLifecycleVersion !== lifecycleVersion) return;

    // El bloqueo se intenta solo al iniciar la toma y se comprueba
    // leyendo los ajustes efectivos que expone el navegador.
    const exposureLocked = await tryLockCameraExposure();
    if (startupLifecycleVersion !== lifecycleVersion) return;

    captureFirstFrame();
    if (!firstFrame) throw new Error("No se pudo capturar el fondo inicial.");

    resetPreviousFrame();
    await new Promise(resolve => setTimeout(resolve, 120));
    if (startupLifecycleVersion !== lifecycleVersion) return;
    resetPreviousFrame();

    recordedChunks = [];
    const format = getVideoFormat();
    if (format === null) {
      throw new Error("Este dispositivo iOS no ofrece grabación MP4 compatible. No se generará un WebM que no puedas guardar correctamente.");
    }
    recordingCanvasStream = recordingCanvas.captureStream(20);
    recorder = new MediaRecorder(recordingCanvasStream, format ? { mimeType: format } : {});
    recorder.ondataavailable = event => {
      if (event.data?.size > 0) recordedChunks.push(event.data);
    };
    recorder.onerror = handleRecorderError;
    recorder.onstop = finishRecording;

    recordingOrientation = window.innerWidth >= window.innerHeight ? "landscape" : "portrait";
    isRecording = true;
    lastAnalysisTime = 0;
    recorder.start(500);
    isStarting = false;
    cameraButton.disabled = false;
    setMainButton(true);
    recordingStatus.textContent = "GRABANDO";
    showMessage(exposureLocked
      ? "Grabando. Exposición bloqueada."
      : "Grabando. No se pudo confirmar el bloqueo de exposición en este dispositivo.");
  } catch (error) {
    console.error(error);
    isRecording = false;
    isStarting = false;
    cameraButton.disabled = false;
    setMainButton(false);
    if (recordingCanvasStream) {
      recordingCanvasStream.getTracks().forEach(track => track.stop());
      recordingCanvasStream = null;
    }
    recorder = null;
    await setCameraExposureMode("continuous");
    showMessage(error?.message || "No se pudo iniciar la grabación.");
  }
}

function handleRecorderError(event) {
  console.error("Error de grabación:", event);
  showMessage("Error durante la grabación. Intentando recuperar el vídeo...");
  // Si la grabación seguía activa, se solicita un cierre ordenado para
  // recoger los fragmentos disponibles y liberar el stream del canvas.
  if (isRecording) stopRecording();
}

function stopRecording() {
  if (!isRecording || !recorder) return;
  isRecording = false;
  isFinalizing = true;
  recordingOrientation = null;
  setMainButton(false);
  recordingStatus.textContent = "FINALIZANDO";
  // MediaRecorder necesita emitir el último dataavailable y el evento
  // stop antes de cerrar las pistas del canvas. El cierre se hace en
  // finishRecording(), cuando ya se ha recibido onstop.
  try {
    if (recorder.state !== "inactive") recorder.stop();
    else finishRecording();
    setCameraExposureMode("continuous");
    showMessage("Preparando la toma...");
  } catch (error) {
    console.error("No se pudo detener MediaRecorder:", error);
    isFinalizing = false;
    const galleryButton = document.getElementById("galleryButton");
    if (galleryButton) galleryButton.disabled = isRecording;
    if (recordingCanvasStream) {
      recordingCanvasStream.getTracks().forEach(track => track.stop());
      recordingCanvasStream = null;
    }
    setCameraExposureMode("continuous");
    recordingStatus.textContent = "ERROR AL FINALIZAR";
    showMessage("No se pudo cerrar la grabación. Puedes iniciar otra toma.");
  }
}

async function finishRecording() {
  let videoError = null;
  let photoError = null;
  try {
    // Este evento llega después del último dataavailable de MediaRecorder.
    // Ahora sí es seguro cerrar las pistas usadas para capturar el canvas.
    if (recordingCanvasStream) {
      recordingCanvasStream.getTracks().forEach(track => track.stop());
      recordingCanvasStream = null;
    }

    pendingVideoBlob = null;
    pendingPhotoBlob = null;

    // Vídeo y fotografía se preparan de forma independiente: si falla un
    // formato de vídeo en iOS, la foto fija aún debe poder guardarse.
    try {
      const chunkMimeType = recordedChunks.find(chunk => chunk?.type)?.type;
      const recorderMimeType = recorder?.mimeType || "";
      const expectedMimeType = recorderMimeType || "";
      const actualMimeType = chunkMimeType || expectedMimeType;
      if (isAppleMobilePlatform() && !actualMimeType.toLowerCase().startsWith("video/mp4")) {
        throw new Error("iOS ha devuelto un vídeo que no es MP4. No se ofrecerá como archivo compatible.");
      }
      if (expectedMimeType && chunkMimeType &&
          expectedMimeType.split(";")[0].toLowerCase() !== chunkMimeType.split(";")[0].toLowerCase()) {
        throw new Error("El formato real de los fragmentos no coincide con el formato solicitado.");
      }
      const mimeType = actualMimeType || "video/webm";
      pendingVideoBlob = new Blob(recordedChunks, { type: mimeType });
    } catch (error) {
      videoError = error;
      pendingVideoBlob = null;
      console.error("No se pudo preparar el vídeo:", error);
    }

    try {
      pendingPhotoBlob = await createFinalPhoto();
      if (!pendingPhotoBlob) throw new Error("No se generó la fotografía final.");
    } catch (error) {
      photoError = error;
      pendingPhotoBlob = null;
      console.error("No se pudo preparar la fotografía:", error);
    }

    if (pendingVideoBlob || pendingPhotoBlob) {
      recordingStatus.textContent = pendingVideoBlob && pendingPhotoBlob
        ? "TOMA FINALIZADA"
        : pendingVideoBlob ? "VÍDEO LISTO · FOTO NO DISPONIBLE" : "FOTO LISTA · VÍDEO NO DISPONIBLE";
      createSaveDialog();
      updateSaveDialogOptions();
      document.getElementById("saveDialog").classList.add("visible");
      if (videoError || photoError) {
        showMessage(pendingVideoBlob
          ? "El vídeo está disponible; la fotografía no se pudo generar."
          : "La fotografía está disponible; el vídeo no se pudo generar.");
      }
    } else {
      recordingStatus.textContent = "ERROR AL FINALIZAR";
      showMessage("No se pudo preparar ni la fotografía ni el vídeo. Inténtalo de nuevo.");
    }
  } catch (error) {
    console.error("Error inesperado al finalizar la captura:", error);
    recordingStatus.textContent = "ERROR AL FINALIZAR";
    showMessage("Ocurrió un error al preparar los archivos.");
  } finally {
    isFinalizing = false;
    const galleryButton = document.getElementById("galleryButton");
    if (galleryButton) galleryButton.disabled = isRecording;
    if (cameraStream) {
      updateAnalysisSize();
      resizeCanvases();
    }
  }
}

/* ---------------- FOTO FINAL: FONDO + TRAZAS ---------------- */

function createFinalPhoto() {
  return new Promise(resolve => {
    if (!firstFrame) return resolve(null);
    const finalCanvas = document.createElement("canvas");
    finalCanvas.width = firstFrame.width;
    finalCanvas.height = firstFrame.height;
    const finalCtx = finalCanvas.getContext("2d");
    finalCtx.drawImage(firstFrame, 0, 0);
    // La capa de trazas ya contiene muestras RGB completas y transparentes.
    // source-over evita recombinar sus canales con los del fondo.
    finalCtx.globalCompositeOperation = "source-over";
    // La capa de trazas se escala al tamaño nativo del fondo fijo.
    finalCtx.drawImage(trailCanvas, 0, 0, finalCanvas.width, finalCanvas.height);
    // PNG evita la compresión con pérdida de JPEG, especialmente dañina en puntos y líneas finas.
    finalCanvas.toBlob(blob => resolve(blob), "image/png");
  });
}

/* ---------------- DESCARGA ---------------- */

function getNextFileNumber() {
  let number = 1;
  try { number = Number(localStorage.getItem("ivanCapiFileNumber") || 1); }
  catch (error) { number = Date.now() % 100000; }
  return number;
}

function reserveNextFileNumber() {
  const number = getNextFileNumber();
  try { localStorage.setItem("ivanCapiFileNumber", String(number + 1)); }
  catch (error) { console.warn("No se pudo guardar el contador:", error); }
  return String(number).padStart(3, "0");
}

function downloadFile(blob, filename) {
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}


/* ---------------- GALERÍA PRIVADA DE LA APP ---------------- */

const GALLERY_DB_NAME = "ivanCapiGallery";
const GALLERY_STORE_NAME = "savedMedia";

function openGalleryDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("Almacenamiento local no disponible"));
    const request = indexedDB.open(GALLERY_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(GALLERY_STORE_NAME)) {
        const store = db.createObjectStore(GALLERY_STORE_NAME, { keyPath: "id", autoIncrement: true });
        store.createIndex("createdAt", "createdAt");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("No se pudo abrir la galería"));
  });
}

function blobToArrayBuffer(blob) {
  if (blob && typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("No se pudo preparar el archivo"));
    reader.readAsArrayBuffer(blob);
  });
}

async function saveGalleryItems(items) {
  if (!items.length) return;
  // ArrayBuffer es más interoperable que Blob como valor estructurado en
  // IndexedDB, especialmente en WebKit/Safari. El MIME se conserva aparte.
  const records = await Promise.all(items.map(async item => ({
    name: item.name,
    kind: item.kind,
    data: await blobToArrayBuffer(item.blob),
    mimeType: item.blob.type || "application/octet-stream",
    createdAt: Date.now()
  })));
  const db = await openGalleryDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(GALLERY_STORE_NAME, "readwrite");
      const store = transaction.objectStore(GALLERY_STORE_NAME);
      records.forEach(record => store.add(record));
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error("No se pudieron guardar los archivos"));
      transaction.onabort = () => reject(transaction.error || new Error("Se canceló el guardado"));
    });
  } finally { db.close(); }
}

async function readGalleryItems() {
  const db = await openGalleryDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(GALLERY_STORE_NAME, "readonly").objectStore(GALLERY_STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result
        .map(item => ({ ...item, blob: item.data ? new Blob([item.data], { type: item.mimeType }) : item.blob }))
        .sort((a, b) => b.createdAt - a.createdAt));
      request.onerror = () => reject(request.error || new Error("No se pudo leer la galería"));
    });
  } finally { db.close(); }
}

async function deleteGalleryItem(id) {
  const db = await openGalleryDatabase();
  try {
    await new Promise((resolve, reject) => {
      const request = db.transaction(GALLERY_STORE_NAME, "readwrite").objectStore(GALLERY_STORE_NAME).delete(id);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error || new Error("No se pudo borrar el archivo"));
    });
  } finally { db.close(); }
}

function createGalleryDialog() {
  if (document.getElementById("galleryDialog")) return;
  const dialog = document.createElement("section");
  dialog.id = "galleryDialog";
  dialog.className = "gallery-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "galleryTitle");
  dialog.innerHTML = `
    <div class="gallery-card">
      <header class="gallery-header">
        <div><h2 id="galleryTitle">Mi galería</h2><p>Fotografías y vídeos guardados en esta app</p></div>
        <button type="button" id="closeGallery" aria-label="Cerrar galería">✕</button>
      </header>
      <div id="galleryItems" class="gallery-items" aria-live="polite"></div>
    </div>`;
  document.body.appendChild(dialog);
  dialog.querySelector("#closeGallery").addEventListener("click", closeGallery);
  dialog.addEventListener("click", event => { if (event.target === dialog) closeGallery(); });
}

function closeGallery() {
  const dialog = document.getElementById("galleryDialog");
  if (dialog) dialog.classList.remove("visible");
  const list = document.getElementById("galleryItems");
  if (list) {
    list.querySelectorAll("[data-object-url]").forEach(link => URL.revokeObjectURL(link.href));
    list.replaceChildren();
  }
}

async function openGallery() {
  createGalleryDialog();
  const dialog = document.getElementById("galleryDialog");
  const list = document.getElementById("galleryItems");
  dialog.classList.add("visible");
  list.textContent = "Cargando archivos…";
  try {
    const items = await readGalleryItems();
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "gallery-empty";
      empty.textContent = "Todavía no hay tomas guardadas. Al detener una captura podrás conservar la foto, el vídeo o ambos.";
      list.appendChild(empty);
      return;
    }
    for (const item of items) {
      const card = document.createElement("article");
      card.className = "gallery-item";
      const title = document.createElement("strong");
      title.textContent = item.name;
      const meta = document.createElement("small");
      meta.textContent = (item.kind === "photo" ? "Fotografía" : "Vídeo") + " · " +
        new Date(item.createdAt).toLocaleString();
      const preview = document.createElement("a");
      const url = URL.createObjectURL(item.blob);
      const thumbnail = document.createElement(item.kind === "photo" ? "img" : "video");
      thumbnail.className = "gallery-thumbnail";
      thumbnail.src = url;
      if (item.kind === "photo") thumbnail.alt = item.name;
      else {
        thumbnail.controls = true;
        thumbnail.preload = "metadata";
        thumbnail.playsInline = true;
        thumbnail.setAttribute("aria-label", "Reproducir " + item.name);
      }
      preview.href = url;
      preview.target = "_blank";
      preview.rel = "noopener";
      preview.dataset.objectUrl = "true";
      preview.textContent = item.kind === "photo" ? "Abrir fotografía" : "Abrir vídeo";
      const download = document.createElement("a");
      download.href = url;
      download.download = item.name;
      download.dataset.objectUrl = "true";
      download.textContent = "Guardar en el dispositivo";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Borrar";
      remove.addEventListener("click", async () => {
        try {
          await deleteGalleryItem(item.id);
          URL.revokeObjectURL(url);
          card.remove();
          if (!list.querySelector(".gallery-item")) {
            const empty = document.createElement("p");
            empty.className = "gallery-empty";
            empty.textContent = "La galería está vacía.";
            list.appendChild(empty);
          }
        } catch (error) { showMessage("No se pudo borrar ese archivo."); }
      });
      card.append(title, meta, thumbnail, preview, download, remove);
      list.appendChild(card);
    }
  } catch (error) {
    console.error("Error al abrir la galería:", error);
    list.textContent = "No se pudo acceder al almacenamiento de la galería en este navegador.";
  }
}

async function handleSaveChoice(choice) {
  const dialog = document.getElementById("saveDialog");
  if (dialog) dialog.classList.remove("visible");
  if (choice === "discard") {
    pendingVideoBlob = null; pendingPhotoBlob = null;
    showMessage("Toma descartada");
    recordingStatus.textContent = "CAMARA ACTIVA";
    return;
  }
  const number = reserveNextFileNumber();
  const baseName = "Ivan-Capi-" + number;
  const mimeType = pendingVideoBlob?.type || "video/webm";
  const extension = mimeType.includes("mp4") ? "mp4" : "webm";
  const items = [];
  if ((choice === "video" || choice === "both") && pendingVideoBlob) {
    items.push({ name: baseName + "." + extension, kind: "video", blob: pendingVideoBlob });
  }
  if ((choice === "photo" || choice === "both") && pendingPhotoBlob) {
    items.push({ name: baseName + ".png", kind: "photo", blob: pendingPhotoBlob });
  }
  if (!items.length) {
    showMessage("No hay archivos disponibles para guardar en esta toma.");
    pendingVideoBlob = null;
    pendingPhotoBlob = null;
    recordingStatus.textContent = "CAMARA ACTIVA";
    return;
  }
  // Iniciar las descargas durante el propio gesto del usuario. Safari/iOS
  // puede bloquearlas si esperamos antes a una operación asíncrona de IndexedDB.
  items.forEach(item => downloadFile(item.blob, item.name));
  try {
    await saveGalleryItems(items);
    showMessage("Guardado en Mi galería y exportado al dispositivo: " + baseName);
  } catch (error) {
    console.error("No se pudo guardar en la galería interna:", error);
    // La descarga ya se inició; no se repite para evitar archivos duplicados.
    showMessage("Exportación iniciada. El almacenamiento de Mi galería no está disponible.");
  }
  pendingVideoBlob = null; pendingPhotoBlob = null;
  recordingStatus.textContent = "CAMARA ACTIVA";
}


/* ---------------- PANEL FN ---------------- */

function openSettingsPanel() {
  if (!settingsPanel) return;
  settingsPanel.classList.remove("hidden");
  settingsPanel.style.removeProperty("display");
  settingsPanel.setAttribute("aria-hidden", "false");
}

function closeSettingsPanel() {
  if (!settingsPanel) return;
  settingsPanel.classList.add("hidden");
  settingsPanel.style.display = "none";
  settingsPanel.setAttribute("aria-hidden", "true");
}

cameraButton?.addEventListener("click", () => {
  if (isRecording) stopRecording();
  else startRecording();
});

settingsButton?.addEventListener("click", event => {
  event.preventDefault(); event.stopPropagation(); openSettingsPanel();
});
closeSettings?.addEventListener("click", event => {
  event.preventDefault(); event.stopPropagation(); closeSettingsPanel();
});

window.addEventListener("resize", () => {
  if (isRecording) {
    const currentOrientation = window.innerWidth >= window.innerHeight ? "landscape" : "portrait";
    if (recordingOrientation && currentOrientation !== recordingOrientation) {
      // El encuadre de análisis y el fondo se fijan al iniciar la toma.
      // Si cambia la orientación, detenemos limpiamente antes de mezclar
      // fotogramas con recortes distintos en la misma composición.
      stopRecording();
      showMessage("Toma detenida: la orientación cambió. Inicia otra toma para mantener el encuadre.");
      return;
    }
  }
  if (cameraStream && !isRecording) {
    updateAnalysisSize();
    resizeCanvases();
  }
});
window.addEventListener("pagehide", () => {
  // Invalidamos cualquier arranque asíncrono que siga esperando temporizador,
  // medición o constraints: no debe comenzar una toma después de ocultar la app.
  lifecycleVersion++;
  if (isRecording) stopRecording();
  if (isStarting) {
    isStarting = false;
    if (cameraButton) cameraButton.disabled = false;
    setMainButton(false);
  }

  // Safari/iOS puede restaurar esta página desde bfcache: liberar la cámara
  // y limpiar la referencia evita reutilizar un stream ya detenido.
  const streamToRelease = cameraStream;
  cameraStream = null;
  if (video.srcObject === streamToRelease) video.srcObject = null;
  if (streamToRelease) streamToRelease.getTracks().forEach(track => track.stop());
  if (animationId) cancelAnimationFrame(animationId);
  animationId = 0;
});

window.addEventListener("pageshow", event => {
  // Solo reabrimos automáticamente al restaurar una página suspendida.
  // La carga inicial sigue respetando el flujo normal de permisos.
  if (event.persisted && !cameraStream) startCamera();
});

/* ---------------- ARRANQUE ---------------- */

window.addEventListener("load", () => {
  createClearButton();
  createTraceSpeedControl();
  createSaveDialog();
  createGalleryDialog();
  document.getElementById("galleryButton")?.addEventListener("click", openGallery);
  addSliderReadout("zoom", "×");
  addSliderReadout("sensitivity");
  addSliderReadout("traceSpeed");
  closeSettingsPanel();
  startCamera();
});

console.log("Iván Capi Lightpainting: detector de superficie luminosa preparado");
