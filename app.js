/* =========================================================
   IVAN CAPI LIGHTPAINTING
   Seguimiento luminoso, velocidad regulable y guardado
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

const ANALYSIS_WIDTH = 360;
let ANALYSIS_HEIGHT = 300;

let traceSpeed = 75;
const MIN_ANALYSIS_INTERVAL = 30;
const MAX_ANALYSIS_INTERVAL = 55;

/* =========================================================
   PANEL DE GUARDADO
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
   BOTONES Y VELOCIDAD
========================================================= */

function setMainButton(recording) {
  if (!cameraButton) return;

  cameraButton.disabled = false;

  cameraButton.innerHTML = recording
    ? '<span>■</span><small>Parar</small>'
    : '<span>●</span><small>Grabar</small>';

  cameraButton.classList.toggle("recording", recording);
}

function createTraceSpeedControl() {
  if (!settingsPanel || document.getElementById("traceSpeed")) return;

  const wrap = document.createElement("div");
  wrap.id = "traceSpeedWrap";
  wrap.style.cssText = "margin:14px 0;";

  const label = document.createElement("label");
  label.htmlFor = "traceSpeed";
  label.textContent = "Velocidad de traza";
  label.style.cssText = "display:block;margin-bottom:7px;";

  const range = document.createElement("input");
  range.type = "range";
  range.id = "traceSpeed";
  range.min = "0";
  range.max = "100";
  range.step = "5";
  range.value = String(traceSpeed);
  range.style.width = "100%";

  const caption = document.createElement("div");
  caption.style.cssText =
    "display:flex;justify-content:space-between;font-size:12px;opacity:.8;margin-top:4px;";
  caption.innerHTML = "<span>Lenta</span><strong>Rápida</strong>";

  const note = document.createElement("small");
  note.id = "traceSpeedNote";
  note.textContent = "Rapidez de seguimiento del emisor";
  note.style.cssText =
    "display:block;font-size:11px;opacity:.7;margin-top:5px;";

  wrap.append(label, range, caption, note);

  const sensitivityLabel =
    settingsPanel.querySelector('label[for="sensitivity"]');

  if (sensitivityLabel) {
    settingsPanel.insertBefore(wrap, sensitivityLabel);
  } else {
    settingsPanel.appendChild(wrap);
  }

  try {
    const saved = Number(localStorage.getItem("ivanCapiTraceSpeed"));

    if (Number.isFinite(saved) && saved >= 0 && saved <= 100) {
      traceSpeed = saved;
      range.value = String(saved);
    }
  } catch (error) {}

  range.addEventListener("input", () => {
    traceSpeed = Number(range.value);

    try {
      localStorage.setItem("ivanCapiTraceSpeed", String(traceSpeed));
    } catch (error) {}

    note.textContent = traceSpeed >= 80
      ? "Seguimiento muy rápido"
      : traceSpeed >= 55
        ? "Seguimiento rápido"
        : traceSpeed >= 30
          ? "Seguimiento equilibrado"
          : "Seguimiento suave";
  });
}

function getAnalysisInterval() {
  const ratio = traceSpeed / 100;

  return Math.round(
    MAX_ANALYSIS_INTERVAL -
    ratio * (MAX_ANALYSIS_INTERVAL - MIN_ANALYSIS_INTERVAL)
  );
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
   CAMARA Y EXPOSICION
========================================================= */

async function tryLockCameraExposure() {
  const track = cameraStream?.getVideoTracks()[0];

  if (!track || !track.getCapabilities || !track.applyConstraints) {
    return false;
  }

  try {
    const capabilities = track.getCapabilities();
    const modes = capabilities.exposureMode || [];

    if (modes.includes("manual")) {
      await track.applyConstraints({
        advanced: [{ exposureMode: "manual" }]
      });

      return true;
    }

    if (modes.includes("locked")) {
      await track.applyConstraints({
        advanced: [{ exposureMode: "locked" }]
      });

      return true;
    }
  } catch (error) {
    console.info("El navegador no permite bloquear la exposición:", error);
  }

  return false;
}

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

    const exposureLocked = await tryLockCameraExposure();

    captureFirstFrame();

    if (!exposureLocked) {
      console.info(
        "Exposición automática: el dispositivo no ofrece bloqueo web."
      );
    }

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

function pixelProperties(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);

  return {
    brightness: max,
    saturation: max === 0 ? 0 : (max - min) / max
  };
}

function findLightCandidates(current, previous) {
  const width = ANALYSIS_WIDTH;
  const height = ANALYSIS_HEIGHT;
  const total = width * height;

  const currentData = current.data;
  const previousData = previous.data;

  const mask = new Uint8Array(total);
  const visited = new Uint8Array(total);

  const sensitivity = Number(sensitivityControl?.value || 90);

  const brightnessThreshold = Math.max(
    125,
    Math.min(235, 155 + (sensitivity - 90) * 0.45)
  );

  const speedRatio = traceSpeed / 100;
  const colorDelta = Math.round(16 - speedRatio * 8);
  const whiteDelta = Math.round(24 - speedRatio * 12);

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

    const coloredSource =
      now.brightness >= brightnessThreshold &&
      now.saturation >= 0.30 &&
      increase >= colorDelta;

    const whiteSource =
      now.brightness >= 232 &&
      increase >= whiteDelta;

    if (coloredSource || whiteSource) {
      mask[p] = 1;
    }
  }

  const candidates = [];
  const queue = new Int32Array(total);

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
        x - 1, x + 1,
        x - 1, x, x + 1
      ];

      const ny = [
        y - 1, y - 1, y - 1,
        y, y,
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

    if (area > 700) continue;
    if (boxWidth > 65 || boxHeight > 65) continue;
    if (compactness < 0.08) continue;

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
    if (timestamp - lastLightTime > 550) {
      lastLight = null;
    }

    return null;
  }

  if (lastLight) {
    let best = null;
    let bestScore = -Infinity;

    for (const candidate of candidates) {
      const dx = candidate.x - lastLight.x;
      const dy = candidate.y - lastLight.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      const maxDistance = 48 + (traceSpeed / 100) * 42;

      if (distance > maxDistance) continue;

      const score =
        candidate.score - distance * (traceSpeed >= 70 ? 1.0 : 1.5);

      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best) return best;
  }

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

  const apparentSize = Math.max(
    light.width * scaleX,
    light.height * scaleY
  );

  const lineWidth = Math.max(
    1.2,
    Math.min(6.5, apparentSize * 0.45)
  );

  const color = `rgb(
    ${Math.round(light.r)},
    ${Math.round(light.g)},
    ${Math.round(light.b)}
  )`;

  const natural = trailMode?.value === "natural";

  trailCtx.save();
  trailCtx.globalCompositeOperation = "lighter";

  if (lastLight) {
    const oldX = lastLight.x * scaleX;
    const oldY = lastLight.y * scaleY;

    const dx = x - oldX;
    const dy = y - oldY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    const elapsed = timestamp - lastLightTime;

    if (
      elapsed < 260 &&
      distance < Math.min(trailCanvas.width, trailCanvas.height) * 0.24
    ) {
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

  trailCtx.beginPath();
  trailCtx.arc(
    x,
    y,
    Math.max(1.8, lineWidth * 0.75),
    0,
    Math.PI * 2
  );

  trailCtx.fillStyle = color;
  trailCtx.globalAlpha = natural ? 0.07 : 0.025;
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

  const candidates = findLightCandidates(current, previous);

  const selected = chooseTrackedLight(candidates, timestamp);

  if (selected) {
    drawTrackedLight(selected, timestamp);
  }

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

  recordingCtx.drawImage(
    video,
    0,
    0,
    recordingCanvas.width,
    recordingCanvas.height
  );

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
      timestamp - lastAnalysisTime >= getAnalysisInterval()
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

    await new Promise(resolve => {
      showMessage("Midiendo la escena...");
      setTimeout(resolve, 2500);
    });

    captureFirstFrame();

    if (!firstFrame) {
      throw new Error("No se pudo capturar el fondo inicial.");
    }

    resetPreviousFrame();

    await new Promise(resolve => setTimeout(resolve, 250));

    resetPreviousFrame();

    recordedChunks = [];

    const format = getVideoFormat();

    recordingCanvasStream = recordingCanvas.captureStream(30);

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

    recorder.start(500);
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

    finalCtx.drawImage(firstFrame, 0, 0);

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
   DESCARGA Y GUARDADO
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
  createTraceSpeedControl();
  createSaveDialog();
  startCamera();
});

console.log("Iván Capi Lightpainting preparado");

/* V8 - SEGUIMIENTO MAS FLUIDO */

const v8Track = {
  x: null, y: null,
  vx: 0, vy: 0,
  time: 0,
  misses: 0
};

function getAnalysisInterval() {
  return Math.round(55 - (traceSpeed / 100) * 30);
}

function findLightCandidates(current, previous) {
  const width = ANALYSIS_WIDTH;
  const height = ANALYSIS_HEIGHT;
  const total = width * height;
  const a = current.data;
  const b = previous.data;
  const mask = new Uint8Array(total);
  const visited = new Uint8Array(total);

  const sensitivity = Number(sensitivityControl?.value || 90);
  const threshold = Math.max(
    125,
    Math.min(238, 158 + (sensitivity - 90) * 0.42)
  );

  const deltaLimit = 19 - (traceSpeed / 100) * 9;

  for (let p = 0, i = 0; p < total; p++, i += 4) {
    const r = a[i], g = a[i + 1], bl = a[i + 2];
    const oldR = b[i], oldG = b[i + 1], oldB = b[i + 2];

    const max = Math.max(r, g, bl);
    const min = Math.min(r, g, bl);
    const saturation = max ? (max - min) / max : 0;
    const oldMax = Math.max(oldR, oldG, oldB);

    const brightnessRise = max - oldMax;
    const colorChange = Math.max(
      Math.abs(r - oldR),
      Math.abs(g - oldG),
      Math.abs(bl - oldB)
    );

    const colored = max >= threshold && saturation >= 0.18;
    const whiteOrWarm = max >= 238 &&
      (r >= 210 || g >= 210 || bl >= 210);

    if (
      (colored || whiteOrWarm) &&
      (brightnessRise >= deltaLimit ||
       colorChange >= deltaLimit + 5)
    ) {
      mask[p] = 1;
    }
  }

  const queue = new Int32Array(total);
  const found = [];

  for (let start = 0; start < total; start++) {
    if (!mask[start] || visited[start]) continue;

    let head = 0, tail = 0;
    queue[tail++] = start;
    visited[start] = 1;

    let area = 0;
    let minX = width, minY = height;
    let maxX = 0, maxY = 0;
    let sumX = 0, sumY = 0;
    let sumR = 0, sumG = 0, sumB = 0;
    let sumBright = 0;

    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const y = Math.floor(index / width);
      const i = index * 4;

      const r = a[i], g = a[i + 1], bl = a[i + 2];

      area++;
      sumX += x;
      sumY += y;
      sumR += r;
      sumG += g;
      sumB += bl;
      sumBright += Math.max(r, g, bl);

      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);

      for (
        let yy = Math.max(0, y - 1);
        yy <= Math.min(height - 1, y + 1);
        yy++
      ) {
        for (
          let xx = Math.max(0, x - 1);
          xx <= Math.min(width - 1, x + 1);
          xx++
        ) {
          const n = yy * width + xx;

          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const compactness = area / Math.max(1, bw * bh);

    if (
      area > 850 ||
      bw > 72 ||
      bh > 72 ||
      compactness < 0.055
    ) continue;

    const brightness = sumBright / area;
    const score =
      brightness * 0.55 +
      compactness * 75 -
      Math.log(area + 1) * 2.8;

    found.push({
      x: sumX / area,
      y: sumY / area,
      width: bw,
      height: bh,
      area,
      r: sumR / area,
      g: sumG / area,
      b: sumB / area,
      brightness,
      score
    });
  }

  return found;
}

function chooseTrackedLight(candidates, timestamp) {
  if (!candidates.length) {
    v8Track.misses++;

    if (timestamp - v8Track.time > 240) {
      v8Track.x = null;
      v8Track.y = null;
      v8Track.vx = 0;
      v8Track.vy = 0;
      lastLight = null;
    }

    return null;
  }

  if (v8Track.x !== null) {
    const elapsed = Math.max(
      0.016,
      Math.min(0.18, (timestamp - v8Track.time) / 1000)
    );

    const predictedX = v8Track.x + v8Track.vx * elapsed * 0.65;
    const predictedY = v8Track.y + v8Track.vy * elapsed * 0.65;
    const maxDistance = 35 + traceSpeed * 0.75;

    let best = null;
    let bestScore = -Infinity;

    for (const candidate of candidates) {
      const distance = Math.hypot(
        candidate.x - predictedX,
        candidate.y - predictedY
      );

      if (distance > maxDistance) continue;

      const score =
        candidate.score - distance * (0.9 - traceSpeed * 0.003);

      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best) return best;

    if (timestamp - v8Track.time < 240) return null;
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

function drawTrackedLight(light, timestamp) {
  if (!light) return;

  const sx = trailCanvas.width / ANALYSIS_WIDTH;
  const sy = trailCanvas.height / ANALYSIS_HEIGHT;

  const x = light.x * sx;
  const y = light.y * sy;

  const apparent = Math.max(
    light.width * sx,
    light.height * sy
  );

  const width = Math.max(
    1.15,
    Math.min(7, apparent * 0.34)
  );

  const color = `rgb(
    ${Math.round(light.r)},
    ${Math.round(light.g)},
    ${Math.round(light.b)}
  )`;

  const natural = trailMode?.value === "natural";

  trailCtx.save();
  trailCtx.globalCompositeOperation = "lighter";
  trailCtx.lineCap = "round";
  trailCtx.lineJoin = "round";
  trailCtx.strokeStyle = color;
  trailCtx.lineWidth = width;
  trailCtx.globalAlpha = natural ? 0.78 : 0.96;

  if (v8Track.x !== null) {
    const oldX = v8Track.x * sx;
    const oldY = v8Track.y * sy;
    const elapsed = timestamp - v8Track.time;
    const distance = Math.hypot(x - oldX, y - oldY);

    const maxBridge =
      Math.min(trailCanvas.width, trailCanvas.height) * 0.32;

    if (elapsed <= 260 && distance <= maxBridge) {
      const midX = (oldX + x) / 2;
      const midY = (oldY + y) / 2;

      trailCtx.beginPath();
      trailCtx.moveTo(oldX, oldY);
      trailCtx.quadraticCurveTo(oldX, oldY, midX, midY);
      trailCtx.lineTo(x, y);
      trailCtx.stroke();
    }

    if (elapsed > 0) {
      const dt = Math.max(0.016, elapsed / 1000);
      const newVx = (light.x - v8Track.x) / dt;
      const newVy = (light.y - v8Track.y) / dt;

      v8Track.vx = v8Track.vx * 0.35 + newVx * 0.65;
      v8Track.vy = v8Track.vy * 0.35 + newVy * 0.65;
    }
  }

  trailCtx.globalAlpha = natural ? 0.82 : 1;
  trailCtx.fillStyle = color;
  trailCtx.beginPath();
  trailCtx.arc(x, y, Math.max(0.8, width * 0.42), 0, Math.PI * 2);
  trailCtx.fill();

  trailCtx.restore();

  v8Track.x = light.x;
  v8Track.y = light.y;
  v8Track.time = timestamp;
  v8Track.misses = 0;

  lastLight = { x: light.x, y: light.y };
  lastLightTime = timestamp;
}

function detectLightSource(timestamp) {
  if (!isRecording || video.readyState < 2) return;

  workCtx.drawImage(
    video, 0, 0,
    ANALYSIS_WIDTH, ANALYSIS_HEIGHT
  );

  const current = workCtx.getImageData(
    0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT
  );

  const previous = previousCtx.getImageData(
    0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT
  );

  const candidates = findLightCandidates(current, previous);
  const selected = chooseTrackedLight(candidates, timestamp);

  if (selected) drawTrackedLight(selected, timestamp);

  previousCtx.clearRect(
    0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT
  );

  previousCtx.drawImage(workCanvas, 0, 0);
}

const v8OriginalStartRecording = startRecording;

startRecording = async function () {
  v8Track.x = null;
  v8Track.y = null;
  v8Track.vx = 0;
  v8Track.vy = 0;
  v8Track.time = 0;
  v8Track.misses = 0;

  return v8OriginalStartRecording();
};