
/* =========================================================
   IVAN CAPI LIGHTPAINTING
   Seguimiento de fuentes luminosas + guardado numerado
========================================================= */

const video = document.getElementById("camera");
const canvas = document.getElementById("lightCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const cameraButton = document.getElementById("cameraButton");
const oldRecordButton = document.getElementById("recordButton");
const stopButton = document.getElementById("stopButton");
const galleryButton = document.getElementById("galleryButton");
const settingsButton = document.getElementById("settingsButton");
const closeSettings = document.getElementById("closeSettings");

const settingsPanel = document.getElementById("settingsPanel");
const recordingStatus = document.getElementById("recordingStatus");
const message = document.getElementById("message");

const zoomControl = document.getElementById("zoom");
const sensitivityControl = document.getElementById("sensitivity");
const trailMode = document.getElementById("trailMode");
const timerControl = document.getElementById("timer");
const galleryInput = document.getElementById("galleryInput");

let cameraStream = null;
let recorder = null;
let recordedChunks = [];
let recordingCanvasStream = null;

let isRecording = false;
let isStarting = false;
let animationId = null;
let firstFrame = null;
let zoomCapability = null;

let lastAnalysisTime = 0;
let lastLight = null;
let lastLightTime = 0;

let pendingVideoBlob = null;
let pendingPhotoBlob = null;

// Lienzos de trabajo.
const trailCanvas = document.createElement("canvas");
const trailCtx = trailCanvas.getContext("2d");

const recordingCanvas = document.createElement("canvas");
const recordingCtx = recordingCanvas.getContext("2d");

const workCanvas = document.createElement("canvas");
const workCtx = workCanvas.getContext("2d", {
  willReadFrequently: true
});

const previousCanvas = document.createElement("canvas");
const previousCtx = previousCanvas.getContext("2d", {
  willReadFrequently: true
});

// Resolución de análisis. Conserva la proporción de la cámara.
const ANALYSIS_WIDTH = 320;
let ANALYSIS_HEIGHT = 240;

const ANALYSIS_INTERVAL = 50;
const MEASUREMENT_TIME = 2500;

/* =========================================================
   ESTILOS DEL PANEL DE GUARDADO
========================================================= */

function installSaveStyles() {
  if (document.getElementById("saveDialogStyles")) return;

  const style = document.createElement("style");
  style.id = "saveDialogStyles";

  style.textContent = `
    #saveDialog {
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(0,0,0,.78);
      backdrop-filter: blur(8px);
    }

    #saveDialog.visible {
      display: flex;
    }

    #saveDialog .save-card {
      width: min(100%, 360px);
      padding: 24px;
      color: white;
      background: #171d2a;
      border: 1px solid rgba(255,255,255,.16);
      border-radius: 18px;
      text-align: center;
      box-shadow: 0 15px 50px rgba(0,0,0,.45);
    }

    #saveDialog h2 {
      margin: 0 0 8px;
      font-size: 21px;
    }

    #saveDialog p {
      margin: 0 0 20px;
      color: #b8c0ce;
      font-size: 14px;
    }

    #saveDialog .save-options {
      display: grid;
      gap: 10px;
    }

    #saveDialog button {
      width: 100%;
      padding: 13px;
      border: 1px solid rgba(255,255,255,.15);
      border-radius: 10px;
      background: #283449;
      color: white;
      font-size: 15px;
      font-weight: 600;
    }

    #saveDialog button.primary {
      background: #c62838;
      border-color: #c62838;
    }

    #saveDialog button.discard {
      background: transparent;
      color: #ff9a9a;
    }

    #clearButton {
      border-color: rgba(255,255,255,.25);
    }
  `;

  document.head.appendChild(style);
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
        <button class="primary" data-save="both">
          Guardar vídeo y fotografía
        </button>

        <button data-save="video">
          Guardar solo vídeo
        </button>

        <button data-save="photo">
          Guardar solo fotografía
        </button>

        <button class="discard" data-save="discard">
          Descartar toma
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(dialog);

  dialog.querySelectorAll("[data-save]").forEach(button => {
    button.addEventListener("click", () => {
      handleSaveChoice(button.dataset.save);
    });
  });
}

/* =========================================================
   MENSAJES
========================================================= */

function showMessage(text) {
  if (!message) return;

  message.textContent = text;
  message.style.display = "block";

  clearTimeout(showMessage.timeout);

  showMessage.timeout = setTimeout(() => {
    message.style.display = "none";
  }, 3500);
}

/* =========================================================
   BOTONES
========================================================= */

function setMainButton(recording) {
  if (!cameraButton) return;

  cameraButton.disabled = false;

  cameraButton.innerHTML = recording
    ? '<span>■</span><small>Parar</small>'
    : '<span>●</span><small>Grabar</small>';

  cameraButton.classList.toggle("recording", recording);
}

function createClearButton() {
  const mainButtons = document.querySelector(".main-buttons");

  if (!mainButtons || document.getElementById("clearButton")) return;

  const button = document.createElement("button");

  button.id = "clearButton";
  button.className = "control-button";
  button.innerHTML = '<span>⌫</span><small>Borrar</small>';

  if (settingsButton) {
    mainButtons.insertBefore(button, settingsButton);
  } else {
    mainButtons.appendChild(button);
  }

  button.addEventListener("click", () => {
    clearTrails();

    if (cameraStream && video.readyState >= 2) {
      resetPreviousFrame();
    }

    lastLight = null;
    showMessage("Trazas borradas");
  });
}

/* =========================================================
   LIENZOS Y TAMAÑOS
========================================================= */

function updateAnalysisSize() {
  const ratio = video.videoWidth && video.videoHeight
    ? video.videoHeight / video.videoWidth
    : 0.75;

  ANALYSIS_HEIGHT = Math.max(
    120,
    Math.round(ANALYSIS_WIDTH * ratio)
  );

  workCanvas.width = ANALYSIS_WIDTH;
  workCanvas.height = ANALYSIS_HEIGHT;

  previousCanvas.width = ANALYSIS_WIDTH;
  previousCanvas.height = ANALYSIS_HEIGHT;
}

function resizeCanvases() {
  const width = Math.max(
    1,
    Math.floor(video.clientWidth || window.innerWidth)
  );

  const height = Math.max(
    1,
    Math.floor(video.clientHeight || window.innerHeight)
  );

  if (canvas.width === width && canvas.height === height) {
    return;
  }

  if (isRecording) return;

  canvas.width = width;
  canvas.height = height;

  trailCanvas.width = width;
  trailCanvas.height = height;

  recordingCanvas.width = width;
  recordingCanvas.height = height;

  clearTrails();

  if (video.readyState >= 2) {
    captureFirstFrame();
  }
}

function clearTrails() {
  trailCtx.clearRect(
    0,
    0,
    trailCanvas.width,
    trailCanvas.height
  );

  ctx.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  );
}

/* =========================================================
   FONDO FIJO
========================================================= */

function captureFirstFrame() {
  if (
    !video.videoWidth ||
    !video.videoHeight ||
    !canvas.width ||
    !canvas.height
  ) {
    return;
  }

  const base = document.createElement("canvas");

  base.width = canvas.width;
  base.height = canvas.height;

  base.getContext("2d").drawImage(
    video,
    0,
    0,
    base.width,
    base.height
  );

  firstFrame = base;
}

/* =========================================================
   CAMARA
========================================================= */

async function startCamera() {
  if (cameraStream) return true;

  if (
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    showMessage("La cámara necesita HTTPS y un navegador compatible.");
    return false;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    });

    video.srcObject = cameraStream;
    await video.play();

    if (!video.videoWidth) {
      await new Promise(resolve => {
        video.addEventListener("loadedmetadata", resolve, {
          once: true
        });
      });
    }

    updateAnalysisSize();
    resizeCanvases();
    captureFirstFrame();

    await setupZoom();

    recordingStatus.textContent = "CAMARA ACTIVA";
    setMainButton(false);

    showMessage("Cámara preparada");

    if (!animationId) {
      animationId = requestAnimationFrame(processFrames);
    }

    return true;

  } catch (error) {
    console.error("Error de cámara:", error);

    cameraStream = null;
    recordingStatus.textContent = "SIN CAMARA";

    showMessage("No se pudo activar la cámara. Revisa los permisos.");

    return false;
  }
}

/* =========================================================
   ZOOM
========================================================= */

async function setupZoom() {
  const track = cameraStream?.getVideoTracks()[0];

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

      zoomControl.min = 1;
      zoomControl.max = 5;
      zoomControl.step = 0.1;
      zoomControl.value = 1;
    }
  } catch (error) {
    zoomCapability = null;
  }
}

zoomControl?.addEventListener("input", async () => {
  if (!cameraStream) return;

  const track = cameraStream.getVideoTracks()[0];

  try {
    if (zoomCapability) {
      await track.applyConstraints({
        advanced: [{ zoom: Number(zoomControl.value) }]
      });
    } else {
      const value = Number(zoomControl.value);

      video.style.transform = `scale(${value})`;
      video.style.transformOrigin = "center center";

      canvas.style.transform = `scale(${value})`;
      canvas.style.transformOrigin = "center center";

      showMessage("Zoom digital");
    }
  } catch (error) {
    console.log("No se pudo aplicar el zoom:", error);
  }
});

/* =========================================================
   REFERENCIA DE LA ESCENA
========================================================= */

function resetPreviousFrame() {
  if (!video.videoWidth) return;

  workCtx.drawImage(
    video,
    0,
    0,
    ANALYSIS_WIDTH,
    ANALYSIS_HEIGHT
  );

  previousCtx.clearRect(
    0,
    0,
    ANALYSIS_WIDTH,
    ANALYSIS_HEIGHT
  );

  previousCtx.drawImage(workCanvas, 0, 0);
}

function waitForStableScene() {
  return new Promise(resolve => {
    showMessage("Midiendo la escena...");

    setTimeout(resolve, 2500);
  });
}

/* =========================================================
   DETECCION DE PUNTOS LUMINOSOS
========================================================= */

// Calcula brillo y saturación de un píxel.
function pixelProperties(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);

  return {
    brightness: max,
    saturation: max === 0 ? 0 : (max - min) / max
  };
}

// Busca regiones pequeñas, intensas y compactas.
// Se descartan regiones demasiado grandes o difusas.
function findLightCandidates(current, previous) {
  const width = ANALYSIS_WIDTH;
  const height = ANALYSIS_HEIGHT;
  const total = width * height;

  const currentData = current.data;
  const previousData = previous.data;

  const mask = new Uint8Array(total);
  const visited = new Uint8Array(total);

  const sensitivity = Number(sensitivityControl?.value || 90);

  // La sensibilidad del control ajusta el umbral de brillo.
  const brightnessThreshold = Math.max(
    135,
    Math.min(235, 155 + (sensitivity - 90) * 0.45)
  );

  for (let p = 0, i = 0; p < total; p++, i += 4) {
    const r = currentData[i];
    const g = currentData[i + 1];
    const b = currentData[i + 2];

    const oldR = previousData[i];
    const oldG = previousData[i + 1];
    const oldB = previousData[i + 2];

    const now = pixelProperties(r, g, b);
    const before = pixelProperties(oldR, oldG, oldB);

    const increase = now.brightness - before.brightness;

    // Fuentes de color: deben ser brillantes y cambiar.
    const coloredSource =
      now.brightness >= brightnessThreshold &&
      now.saturation >= 0.34 &&
      increase >= 16;

    // Fuentes blancas: se exige brillo muy alto.
    const whiteSource =
      now.brightness >= 238 &&
      increase >= 24;

    if (coloredSource || whiteSource) {
      mask[p] = 1;
    }
  }

  const candidates = [];
  const queue = new Int32Array(total);

  // Agrupación de píxeles vecinos en componentes.
  for (let start = 0; start < total; start++) {
    if (!mask[start] || visited[start]) continue;

    let head = 0;
    let tail = 0;

    queue[tail++] = start;
    visited[start] = 1;

    let area = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;

    let sumX = 0;
    let sumY = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumBrightness = 0;
    let sumSaturation = 0;

    while (head < tail) {
      const index = queue[head++];

      const x = index % width;
      const y = Math.floor(index / width);
      const i = index * 4;

      const r = currentData[i];
      const g = currentData[i + 1];
      const b = currentData[i + 2];

      const props = pixelProperties(r, g, b);

      area++;

      sumX += x;
      sumY += y;

      sumR += r;
      sumG += g;
      sumB += b;

      sumBrightness += props.brightness;
      sumSaturation += props.saturation;

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);

      const nx = [
        x - 1, x, x + 1,
        x - 1,     x + 1,
        x - 1, x, x + 1
      ];

      const ny = [
        y - 1, y - 1, y - 1,
        y,           y,
        y + 1, y + 1, y + 1
      ];

      for (let k = 0; k < 8; k++) {
        const xx = nx[k];
        const yy = ny[k];

        if (
          xx < 0 || xx >= width ||
          yy < 0 || yy >= height
        ) {
          continue;
        }

        const next = yy * width + xx;

        if (mask[next] && !visited[next]) {
          visited[next] = 1;
          queue[tail++] = next;
        }
      }
    }

    const boxWidth = maxX - minX + 1;
    const boxHeight = maxY - minY + 1;
    const boxArea = boxWidth * boxHeight;

    const compactness = area / Math.max(1, boxArea);
    const meanBrightness = sumBrightness / area;
    const meanSaturation = sumSaturation / area;

    // Rechaza regiones grandes, como manos y superficies.
    if (area > 700) continue;

    // Rechaza zonas muy alargadas o dispersas.
    if (boxWidth > 65 || boxHeight > 65) continue;
    if (compactness < 0.08) continue;

    // Puntuación: brillo, color y concentración.
    const score =
      meanBrightness * 0.55 +
      meanSaturation * 95 +
      compactness * 45 -
      Math.log(area + 1) * 3;

    candidates.push({
      x: sumX / area,
      y: sumY / area,
      area,
      width: boxWidth,
      height: boxHeight,
      r: sumR / area,
      g: sumG / area,
      b: sumB / area,
      brightness: meanBrightness,
      saturation: meanSaturation,
      score
    });
  }

  return candidates;
}

/* =========================================================
   SEGUIMIENTO DEL EMISOR
========================================================= */

function chooseTrackedLight(candidates, timestamp) {
  if (!candidates.length) {
    if (timestamp - lastLightTime > 450) {
      lastLight = null;
    }

    return null;
  }

  // Si ya tenemos una fuente, buscamos la más cercana.
  if (lastLight) {
    let best = null;
    let bestScore = -Infinity;

    for (const candidate of candidates) {
      const dx = candidate.x - lastLight.x;
      const dy = candidate.y - lastLight.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // Evita saltar a otra luz muy alejada.
      if (distance > 55) continue;

      const score =
        candidate.score - distance * 1.8;

      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best) return best;
  }

  // Si no hay seguimiento previo, elegimos el candidato
  // más intenso y concentrado.
  candidates.sort((a, b) => b.score - a.score);

  return candidates[0];
}

/* =========================================================
   DIBUJO DE LA TRAZA
========================================================= */

function drawTrackedLight(light, timestamp) {
  if (!light) return;

  const scaleX = trailCanvas.width / ANALYSIS_WIDTH;
  const scaleY = trailCanvas.height / ANALYSIS_HEIGHT;

  const x = light.x * scaleX;
  const y = light.y * scaleY;

  // Conservamos una anchura aproximada según el tamaño
  // aparente del emisor en la imagen.
  const apparentSize = Math.max(
    light.width * scaleX,
    light.height * scaleY
  );

  const lineWidth = Math.max(
    2,
    Math.min(18, apparentSize)
  );

  const color = `rgb(
    ${Math.round(light.r)},
    ${Math.round(light.g)},
    ${Math.round(light.b)}
  )`;

  const natural = trailMode?.value === "natural";

  trailCtx.save();
  trailCtx.globalCompositeOperation = "lighter";

  // Une la posición anterior con la actual.
  if (lastLight) {
    const oldX = lastLight.x * scaleX;
    const oldY = lastLight.y * scaleY;

    const dx = x - oldX;
    const dy = y - oldY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    // Evita líneas largas cuando se pierde el seguimiento.
    if (distance < Math.min(trailCanvas.width, trailCanvas.height) * 0.22) {
      trailCtx.beginPath();
      trailCtx.moveTo(oldX, oldY);
      trailCtx.lineTo(x, y);

      trailCtx.strokeStyle = color;
      trailCtx.lineWidth = lineWidth;
      trailCtx.lineCap = "round";
      trailCtx.lineJoin = "round";

      trailCtx.globalAlpha = natural ? 0.78 : 1;
      trailCtx.stroke();
    }
  }

  // Conserva también el tamaño visible del punto emisor.
  trailCtx.beginPath();
  trailCtx.arc(
    x,
    y,
    Math.max(1.5, lineWidth / 2),
    0,
    Math.PI * 2
  );

  trailCtx.fillStyle = color;
  trailCtx.globalAlpha = natural ? 0.85 : 1;
  trailCtx.fill();

  // Halo moderado.
  trailCtx.beginPath();
  trailCtx.arc(
    x,
    y,
    Math.max(3, lineWidth * 1.5),
    0,
    Math.PI * 2
  );

  trailCtx.fillStyle = color;
  trailCtx.globalAlpha = natural ? 0.12 : 0.07;
  trailCtx.fill();

  trailCtx.restore();

  lastLight = {
    x: light.x,
    y: light.y
  };

  lastLightTime = timestamp;
}

/* =========================================================
   ANALISIS DE CADA FOTOGRAMA
========================================================= */

function detectLightSource(timestamp) {
  if (!isRecording || video.readyState < 2) return;

  // Captura de la imagen actual.
  workCtx.drawImage(
    video,
    0,
    0,
    ANALYSIS_WIDTH,
    ANALYSIS_HEIGHT
  );

  const current = workCtx.getImageData(
    0,
    0,
    ANALYSIS_WIDTH,
    ANALYSIS_HEIGHT
  );

  const previous = previousCtx.getImageData(
    0,
    0,
    ANALYSIS_WIDTH,
    ANALYSIS_HEIGHT
  );

  const candidates = findLightCandidates(
    current,
    previous
  );

  const selected = chooseTrackedLight(
    candidates,
    timestamp
  );

  if (selected) {
    drawTrackedLight(selected, timestamp);
  }

  // La imagen original actual pasa a ser la referencia.
  previousCtx.clearRect(
    0,
    0,
    ANALYSIS_WIDTH,
    ANALYSIS_HEIGHT
  );

  previousCtx.drawImage(workCanvas, 0, 0);
}

/* =========================================================
   COMPOSICION DEL VIDEO
========================================================= */

function drawRecordingFrame() {
  if (!recordingCanvas.width) return;

  recordingCtx.clearRect(
    0,
    0,
    recordingCanvas.width,
    recordingCanvas.height
  );

  recordingCtx.globalCompositeOperation = "source-over";

  // Imagen de cámara en directo.
  recordingCtx.drawImage(
    video,
    0,
    0,
    recordingCanvas.width,
    recordingCanvas.height
  );

  // Trazas encima de la imagen.
  recordingCtx.globalCompositeOperation = "lighter";
  recordingCtx.drawImage(trailCanvas, 0, 0);
  recordingCtx.globalCompositeOperation = "source-over";
}

/* =========================================================
   BUCLE PRINCIPAL
========================================================= */

function processFrames(timestamp) {
  if (!cameraStream) return;

  if (video.readyState >= 2) {
    resizeCanvases();

    if (
      isRecording &&
      timestamp - lastAnalysisTime >= ANALYSIS_INTERVAL
    ) {
      detectLightSource(timestamp);
      lastAnalysisTime = timestamp;
    }

    ctx.clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    ctx.drawImage(trailCanvas, 0, 0);

    if (isRecording) {
      drawRecordingFrame();
    }
  }

  animationId = requestAnimationFrame(processFrames);
}

/* =========================================================
   TEMPORIZADOR
========================================================= */

function waitForTimer(seconds) {
  return new Promise(resolve => {
    if (seconds <= 0) {
      resolve();
      return;
    }

    let remaining = seconds;
    showMessage("Comenzamos en " + remaining);

    const timer = setInterval(() => {
      remaining--;

      if (remaining > 0) {
        showMessage("Comenzamos en " + remaining);
      } else {
        clearInterval(timer);
        resolve();
      }
    }, 1000);
  });
}

/* =========================================================
   FORMATOS DE VIDEO
========================================================= */

function getVideoFormat() {
  if (!window.MediaRecorder) return "";

  const formats = [
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm"
  ];

  for (const format of formats) {
    if (MediaRecorder.isTypeSupported(format)) {
      return format;
    }
  }

  return "";
}

/* =========================================================
   INICIAR GRABACION
========================================================= */

async function startRecording() {
  if (isRecording || isStarting) return;

  if (!cameraStream) {
    const ready = await startCamera();
    if (!ready) return;
  }

  if (
    !window.MediaRecorder ||
    !recordingCanvas.captureStream
  ) {
    showMessage("Este navegador no permite grabar el vídeo compuesto.");
    return;
  }

  isStarting = true;
  cameraButton.disabled = true;

  try {
    await waitForTimer(Number(timerControl?.value || 0));

    clearTrails();

    lastLight = null;
    lastLightTime = 0;

    // Medición inicial sin acumular trazas.
    await waitForStableScene();

    captureFirstFrame();

    if (!firstFrame) {
      throw new Error("No se pudo capturar el fondo inicial.");
    }

    // Tomamos la referencia justo antes de grabar.
    resetPreviousFrame();

    await new Promise(resolve => setTimeout(resolve, 250));

    resetPreviousFrame();

    recordedChunks = [];

    const format = getVideoFormat();

    recordingCanvasStream = recordingCanvas.captureStream(20);

    recorder = new MediaRecorder(
      recordingCanvasStream,
      format ? { mimeType: format } : {}
    );

    recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    recorder.onerror = event => {
      console.error("Error de grabación:", event);
      showMessage("Error durante la grabación.");
    };

    recorder.onstop = finishRecording;

    isRecording = true;
    lastAnalysisTime = 0;

    recorder.start(1000);

    isStarting = false;
    cameraButton.disabled = false;

    setMainButton(true);
    recordingStatus.textContent = "GRABANDO";

    showMessage("Grabando. Mueve la fuente luminosa.");

  } catch (error) {
    console.error(error);

    isRecording = false;
    isStarting = false;

    cameraButton.disabled = false;
    setMainButton(false);

    showMessage("No se pudo iniciar la grabación.");
  }
}

/* =========================================================
   DETENER Y PREPARAR ARCHIVOS
========================================================= */

function stopRecording() {
  if (!isRecording || !recorder) return;

  isRecording = false;

  setMainButton(false);
  recordingStatus.textContent = "FINALIZANDO";

  if (recorder.state !== "inactive") {
    recorder.stop();
  }

  if (recordingCanvasStream) {
    recordingCanvasStream.getTracks().forEach(track => track.stop());
    recordingCanvasStream = null;
  }

  showMessage("Preparando la toma...");
}

async function finishRecording() {
  const mimeType = recorder?.mimeType || "video/webm";

  pendingVideoBlob = new Blob(
    recordedChunks,
    { type: mimeType }
  );

  pendingPhotoBlob = await createFinalPhoto();

  recordingStatus.textContent = "TOMA FINALIZADA";

  createSaveDialog();

  document.getElementById("saveDialog").classList.add("visible");
}

/* =========================================================
   FOTOGRAFIA FINAL
========================================================= */

function createFinalPhoto() {
  return new Promise(resolve => {
    if (!firstFrame) {
      resolve(null);
      return;
    }

    const finalCanvas = document.createElement("canvas");

    finalCanvas.width = firstFrame.width;
    finalCanvas.height = firstFrame.height;

    const finalCtx = finalCanvas.getContext("2d");

    // Fondo: exclusivamente el primer fotograma.
    finalCtx.drawImage(firstFrame, 0, 0);

    // Encima: recorrido del emisor luminoso.
    finalCtx.globalCompositeOperation = "lighter";
    finalCtx.drawImage(trailCanvas, 0, 0);

    finalCtx.globalCompositeOperation = "source-over";

    finalCanvas.toBlob(blob => {
      resolve(blob);
    }, "image/jpeg", 0.95);
  });
}

/* =========================================================
   NOMBRES CORRELATIVOS
========================================================= */

function getNextFileNumber() {
  let number = 1;

  try {
    number = Number(
      localStorage.getItem("ivanCapiFileNumber") || 1
    );
  } catch (error) {
    number = Date.now() % 100000;
  }

  return number;
}

function reserveNextFileNumber() {
  const number = getNextFileNumber();

  try {
    localStorage.setItem(
      "ivanCapiFileNumber",
      String(number + 1)
    );
  } catch (error) {
    console.warn("No se pudo guardar el contador:", error);
  }

  return String(number).padStart(3, "0");
}

/* =========================================================
   DESCARGA
========================================================= */

function downloadFile(blob, filename) {
  if (!blob) return;

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 15000);
}

function handleSaveChoice(choice) {
  const dialog = document.getElementById("saveDialog");

  if (dialog) {
    dialog.classList.remove("visible");
  }

  if (choice === "discard") {
    pendingVideoBlob = null;
    pendingPhotoBlob = null;

    showMessage("Toma descartada");
    recordingStatus.textContent = "CAMARA ACTIVA";
    return;
  }

  const number = reserveNextFileNumber();

  const baseName = "Ivan-Capi-" + number;

  const mimeType = pendingVideoBlob?.type || "video/webm";

  const extension = mimeType.includes("mp4")
    ? "mp4"
    : "webm";

  if (
    (choice === "video" || choice === "both") &&
    pendingVideoBlob
  ) {
    downloadFile(
      pendingVideoBlob,
      baseName + "." + extension
    );
  }

  if (
    (choice === "photo" || choice === "both") &&
    pendingPhotoBlob
  ) {
    downloadFile(
      pendingPhotoBlob,
      baseName + ".jpg"
    );
  }

  pendingVideoBlob = null;
  pendingPhotoBlob = null;

  recordingStatus.textContent = "CAMARA ACTIVA";

  showMessage("Archivos preparados: " + baseName);
}

/* =========================================================
   CONTROLES
========================================================= */

cameraButton?.addEventListener("click", () => {
  if (isRecording) {
    stopRecording();
  } else {
    startRecording();
  }
});

if (oldRecordButton) {
  oldRecordButton.style.display = "none";
}

if (stopButton) {
  stopButton.style.display = "none";
}

stopButton?.addEventListener("click", stopRecording);

settingsButton?.addEventListener("click", () => {
  settingsPanel?.classList.remove("hidden");
});

closeSettings?.addEventListener("click", () => {
  settingsPanel?.classList.add("hidden");
});

galleryButton?.addEventListener("click", () => {
  galleryInput?.click();
});

galleryInput?.addEventListener("change", event => {
  const files = event.target.files;

  if (files?.length) {
    showMessage(files.length + " archivo(s) seleccionado(s)");
  }
});

window.addEventListener("resize", () => {
  if (cameraStream && !isRecording) {
    updateAnalysisSize();
    resizeCanvases();
    captureFirstFrame();
  }
});

window.addEventListener("pagehide", () => {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
  }
});

/* =========================================================
   ARRANQUE
========================================================= */

window.addEventListener("load", () => {
  createClearButton();
  createSaveDialog();
  startCamera();
});

console.log("Iván Capi Lightpainting preparado");
