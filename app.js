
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
    Math.min(235, 155 - (sensitivity - 90) * 0.45)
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

/* =========================================================
   MEJORA 1 - SEGUIMIENTO SUAVE E INTERPOLACION
   No modifica el detector original ni la grabacion.
========================================================= */

(() => {

  let trackingState = null;

  /* SELECCION INTELIGENTE DEL EMISOR */

  chooseTrackedLight = function(candidates, timestamp) {

    // Si se han borrado las trazas, reiniciamos el seguimiento.
    if (!lastLight) {
      trackingState = null;
    }

    if (!candidates.length) {

      if (
        trackingState &&
        timestamp - trackingState.time > 240
      ) {
        trackingState = null;
        lastLight = null;
        lastLightTime = 0;
      }

      return null;
    }

    // Primer punto: elegimos el candidato más fiable.
    if (!trackingState) {
      candidates.sort((a, b) => b.score - a.score);
      return candidates[0];
    }

    const elapsed = Math.max(
      0,
      Math.min(120, timestamp - trackingState.time)
    );

    // Predecimos dónde debería encontrarse la luz.
    const predictedX =
      trackingState.x + trackingState.vx * elapsed;

    const predictedY =
      trackingState.y + trackingState.vy * elapsed;

    const speedRatio = traceSpeed / 100;

    const maxDistance = 44 + speedRatio * 38;

    let best = null;
    let bestScore = -Infinity;

    for (const candidate of candidates) {

      const dx = candidate.x - predictedX;
      const dy = candidate.y - predictedY;

      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance > maxDistance) continue;

      const sizeDifference = Math.abs(
        Math.max(candidate.width, candidate.height) -
        trackingState.size
      );

      const colorDifference =
        Math.abs(candidate.r - trackingState.r) +
        Math.abs(candidate.g - trackingState.g) +
        Math.abs(candidate.b - trackingState.b);

      const score =
        candidate.score -
        distance * 1.25 -
        sizeDifference * 0.12 -
        colorDifference * 0.018;

      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    return best;
  };


  /* DIBUJO CONTINUO Y ADAPTATIVO */

  drawTrackedLight = function(light, timestamp) {

    if (!light) return;

    const scaleX =
      trailCanvas.width / ANALYSIS_WIDTH;

    const scaleY =
      trailCanvas.height / ANALYSIS_HEIGHT;

    let x = light.x;
    let y = light.y;

    const natural = trailMode?.value === "natural";

    const apparentSize = Math.max(
      light.width * scaleX,
      light.height * scaleY
    );

    // El grosor responde al tamaño del emisor.
    const lineWidth = Math.max(
      1.2,
      Math.min(10, apparentSize * 0.38)
    );

    // Suavizamos ligeramente el color sin cambiar su tonalidad.
    let r = light.r;
    let g = light.g;
    let b = light.b;

    if (trackingState) {
      r = trackingState.r * 0.25 + light.r * 0.75;
      g = trackingState.g * 0.25 + light.g * 0.75;
      b = trackingState.b * 0.25 + light.b * 0.75;
    }

    const color = `rgb(
      ${Math.round(r)},
      ${Math.round(g)},
      ${Math.round(b)}
    )`;

    // Suavizado de posición.
    if (trackingState) {

      const alpha = 0.68 + (traceSpeed / 100) * 0.22;

      x =
        trackingState.x +
        (light.x - trackingState.x) * alpha;

      y =
        trackingState.y +
        (light.y - trackingState.y) * alpha;
    }

    const displayX = x * scaleX;
    const displayY = y * scaleY;

    trailCtx.save();

    trailCtx.globalCompositeOperation = "lighter";
    trailCtx.strokeStyle = color;
    trailCtx.fillStyle = color;
    trailCtx.lineWidth = lineWidth;
    trailCtx.lineCap = "round";
    trailCtx.lineJoin = "round";

    // Unimos el punto nuevo con el anterior.
    if (trackingState) {

      const oldX = trackingState.x * scaleX;
      const oldY = trackingState.y * scaleY;

      const dx = displayX - oldX;
      const dy = displayY - oldY;

      const distance = Math.sqrt(dx * dx + dy * dy);

      const elapsed = timestamp - trackingState.time;

      const maxBridge =
        Math.min(trailCanvas.width, trailCanvas.height) * 0.24;

      if (elapsed <= 320 && distance <= maxBridge) {

        // Interpolación de puntos para evitar huecos.
        const steps = Math.min(
          120,
          Math.max(
            1,
            Math.ceil(distance / Math.max(1.5, lineWidth * 0.4))
          )
        );

        trailCtx.beginPath();
        trailCtx.moveTo(oldX, oldY);

        for (let i = 1; i <= steps; i++) {

          const progress = i / steps;

          const pointX = oldX + dx * progress;
          const pointY = oldY + dy * progress;

          trailCtx.lineTo(pointX, pointY);
        }

        trailCtx.globalAlpha = natural ? 0.82 : 1;
        trailCtx.stroke();
      }
    }

    // Núcleo luminoso.
    trailCtx.beginPath();

    trailCtx.arc(
      displayX,
      displayY,
      Math.max(1.4, lineWidth * 0.43),
      0,
      Math.PI * 2
    );

    trailCtx.globalAlpha = natural ? 0.9 : 1;
    trailCtx.fill();

    // Halo suave para conservar la sensación luminosa.
    trailCtx.beginPath();

    trailCtx.arc(
      displayX,
      displayY,
      Math.max(2, lineWidth * 0.85),
      0,
      Math.PI * 2
    );

    trailCtx.globalAlpha = natural ? 0.10 : 0.035;
    trailCtx.fill();

    trailCtx.restore();

    // Actualizamos la velocidad y posición del seguimiento.
    let vx = 0;
    let vy = 0;

    if (trackingState) {

      const elapsed = Math.max(
        1,
        timestamp - trackingState.time
      );

      vx = (x - trackingState.x) / elapsed;
      vy = (y - trackingState.y) / elapsed;
    }

    trackingState = {
      x,
      y,
      vx,
      vy,
      size: Math.max(light.width, light.height),
      r,
      g,
      b,
      time: timestamp
    };

    lastLight = { x, y };
    lastLightTime = timestamp;
  };

  console.log("Seguimiento mejorado activado");

})();

// =====================================
// VALORES VISIBLES DE LOS DESLIZADORES
// =====================================

window.addEventListener("load", () => {
    function addSliderReadout(sliderId, suffix = "") {
        const slider = document.getElementById(sliderId);
        if (!slider || slider.dataset.readoutReady) return;

        const readout = document.createElement("span");
        readout.className = "slider-readout";

        function updateReadout() {
            readout.textContent = slider.value + suffix;
        }

        slider.insertAdjacentElement("afterend", readout);
        slider.addEventListener("input", updateReadout);

        slider.dataset.readoutReady = "true";
        updateReadout();
    }

    addSliderReadout("zoom", "×");
    addSliderReadout("sensitivity");
    addSliderReadout("traceSpeed");
});

/* =========================================================
   IVAN CAPI - MEJORA DE SEGUIMIENTO Y EXPOSICION
   Añadir al FINAL del app.js actual.
========================================================= */

(() => {
  let tracking = null;
  let missedSince = 0;

  const clamp = (value, min, max) =>
    Math.max(min, Math.min(max, value));

  /* -----------------------------------------
     EXPOSICION: SOLO BLOQUEAR AL GRABAR
  ----------------------------------------- */

  tryLockCameraExposure = async function () {
    const track = cameraStream?.getVideoTracks()[0];

    if (!track?.getCapabilities || !track?.applyConstraints) {
      return false;
    }

    try {
      const capabilities = track.getCapabilities();
      const modes = capabilities.exposureMode || [];

      // No usamos manual sin controlar ISO y tiempo.
      // Solo aceptamos un bloqueo real.
      if (!modes.includes("locked")) {
        console.info("Bloqueo de exposición no disponible.");
        return false;
      }

      await track.applyConstraints({
        advanced: [{ exposureMode: "locked" }]
      });

      console.info("Exposición bloqueada.");
      return true;

    } catch (error) {
      console.info("No se pudo bloquear la exposición:", error);
      return false;
    }
  };

  async function releaseCameraExposure() {
    const track = cameraStream?.getVideoTracks()[0];

    if (!track?.getCapabilities || !track?.applyConstraints) {
      return;
    }

    try {
      const capabilities = track.getCapabilities();
      const modes = capabilities.exposureMode || [];

      if (modes.includes("continuous")) {
        await track.applyConstraints({
          advanced: [{ exposureMode: "continuous" }]
        });
      }
    } catch (error) {
      console.info("No se pudo restaurar la exposición automática.");
    }
  }

  /* -----------------------------------------
     CAMARA: PREVISUALIZACION AUTOMATICA
  ----------------------------------------- */

  startCamera = async function () {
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

      // No bloqueamos exposición ni capturamos fondo aquí.
      firstFrame = null;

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
  };

  /* -----------------------------------------
     REDIMENSIONAR SIN CAPTURAR EL FONDO
  ----------------------------------------- */

  resizeCanvases = function () {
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

    // El fondo se captura únicamente al comenzar a grabar.
  };

  /* -----------------------------------------
     SELECCION DEL EMISOR
  ----------------------------------------- */

  chooseTrackedLight = function (candidates, timestamp) {
    if (!candidates.length) {
      if (!missedSince) missedSince = timestamp;

      // No mantenemos una trayectoria antigua indefinidamente.
      if (tracking && timestamp - tracking.time > 140) {
        tracking = null;
        lastLight = null;
        lastLightTime = 0;
      }

      return null;
    }

    missedSince = 0;

    // Primera detección o recuperación después de perder la luz.
    if (!tracking || timestamp - tracking.time > 100) {
      tracking = null;

      candidates.sort((a, b) => b.score - a.score);

      return candidates[0];
    }

    const elapsed = Math.max(1, timestamp - tracking.time);

    const predictedX = tracking.x + tracking.vx * elapsed;
    const predictedY = tracking.y + tracking.vy * elapsed;

    const speed = traceSpeed / 100;
    const maxDistance = 35 + speed * 45;

    let best = null;
    let bestScore = -Infinity;

    for (const candidate of candidates) {
      const dx = candidate.x - predictedX;
      const dy = candidate.y - predictedY;
      const distance = Math.hypot(dx, dy);

      if (distance > maxDistance) continue;

      const candidateSize = Math.max(
        candidate.width,
        candidate.height
      );

      const sizeDifference = Math.abs(
        candidateSize - tracking.size
      );

      const colorDifference =
        Math.abs(candidate.r - tracking.r) +
        Math.abs(candidate.g - tracking.g) +
        Math.abs(candidate.b - tracking.b);

      const score =
        candidate.score -
        distance * 1.35 -
        sizeDifference * 0.18 -
        colorDifference * 0.012;

      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    // Si no encontramos el mismo emisor, no saltamos a otro.
    return best;
  };

  /* -----------------------------------------
     DIBUJO DE TRAZA
  ----------------------------------------- */

  drawTrackedLight = function (light, timestamp) {
    if (!light) return;

    const scaleX = trailCanvas.width / ANALYSIS_WIDTH;
    const scaleY = trailCanvas.height / ANALYSIS_HEIGHT;

    let x = light.x;
    let y = light.y;

    const natural = trailMode?.value === "natural";

    const apparentSize = Math.max(
      light.width * scaleX,
      light.height * scaleY
    );

    // Más fiel al tamaño aparente del emisor.
    const lineWidth = clamp(
      apparentSize * 0.85,
      2,
      24
    );

    let r = light.r;
    let g = light.g;
    let b = light.b;

    if (tracking) {
      const colorBlend = 0.78;

      r = tracking.r * (1 - colorBlend) + light.r * colorBlend;
      g = tracking.g * (1 - colorBlend) + light.g * colorBlend;
      b = tracking.b * (1 - colorBlend) + light.b * colorBlend;

      // Suavizado moderado para evitar saltos.
      const smoothing = 0.82;

      x = tracking.x + (light.x - tracking.x) * smoothing;
      y = tracking.y + (light.y - tracking.y) * smoothing;
    }

    const displayX = x * scaleX;
    const displayY = y * scaleY;

    trailCtx.save();
    trailCtx.globalCompositeOperation = "lighter";

    trailCtx.strokeStyle =
      `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;

    trailCtx.fillStyle = trailCtx.strokeStyle;
    trailCtx.lineWidth = lineWidth;
    trailCtx.lineCap = "round";
    trailCtx.lineJoin = "round";

    // Solo unimos detecciones recientes y cercanas.
    // Nunca rellenamos pérdidas largas con rectas falsas.
    if (tracking) {
      const elapsed = timestamp - tracking.time;

      const oldX = tracking.x * scaleX;
      const oldY = tracking.y * scaleY;

      const distance = Math.hypot(
        displayX - oldX,
        displayY - oldY
      );

      const maxDistance = Math.max(
        12,
        lineWidth * 3.5
      );

      if (elapsed <= 85 && distance <= maxDistance) {
        trailCtx.beginPath();
        trailCtx.moveTo(oldX, oldY);
        trailCtx.lineTo(displayX, displayY);

        trailCtx.globalAlpha = natural ? 0.88 : 1;
        trailCtx.stroke();
      }
    }

    // Núcleo luminoso.
    trailCtx.beginPath();
    trailCtx.arc(
      displayX,
      displayY,
      Math.max(1.5, lineWidth * 0.48),
      0,
      Math.PI * 2
    );

    trailCtx.globalAlpha = natural ? 0.95 : 1;
    trailCtx.fill();

    // Halo exterior.
    trailCtx.beginPath();
    trailCtx.arc(
      displayX,
      displayY,
      Math.max(2.5, lineWidth * 1.15),
      0,
      Math.PI * 2
    );

    trailCtx.globalAlpha = natural ? 0.12 : 0.045;
    trailCtx.fill();

    trailCtx.restore();

    let vx = 0;
    let vy = 0;

    if (tracking) {
      const elapsed = Math.max(1, timestamp - tracking.time);

      vx = (x - tracking.x) / elapsed;
      vy = (y - tracking.y) / elapsed;
    }

    tracking = {
      x,
      y,
      vx,
      vy,
      size: Math.max(light.width, light.height),
      r,
      g,
      b,
      time: timestamp
    };

    lastLight = { x, y };
    lastLightTime = timestamp;
  };

  /* -----------------------------------------
     GRABAR: MEDIR, BLOQUEAR Y CAPTURAR FONDO
  ----------------------------------------- */

  startRecording = async function () {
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
      // Aseguramos exposición automática antes de medir.
      await releaseCameraExposure();

      await waitForTimer(Number(timerControl?.value || 0));

      clearTrails();

      tracking = null;
      missedSince = 0;
      lastLight = null;
      lastLightTime = 0;

      // Dejamos que la cámara mida la escena.
      showMessage("Midiendo la escena y ajustando exposición...");
      await new Promise(resolve => setTimeout(resolve, 2500));

      // Bloqueo solo si el dispositivo lo permite.
      const exposureLocked = await tryLockCameraExposure();

      if (!exposureLocked) {
        console.info("La cámara continuará con exposición automática.");
      }

      // El fondo se captura después de medir la escena.
      captureFirstFrame();

      if (!firstFrame) {
        throw new Error("No se pudo capturar el fondo inicial.");
      }

      resetPreviousFrame();

      await new Promise(resolve => setTimeout(resolve, 150));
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

      recorder.start(500);

      isStarting = false;
      cameraButton.disabled = false;

      setMainButton(true);
      recordingStatus.textContent = "GRABANDO";

      showMessage("Grabando. Mueve la fuente luminosa.");

    } catch (error) {
      console.error("Error al iniciar:", error);

      isRecording = false;
      isStarting = false;

      await releaseCameraExposure();

      cameraButton.disabled = false;
      setMainButton(false);

      showMessage("No se pudo iniciar la grabación.");
    }
  };

  /* -----------------------------------------
     RESTAURAR EXPOSICION AL FINALIZAR
  ----------------------------------------- */

  const originalFinishRecording = finishRecording;

  finishRecording = async function () {
    await originalFinishRecording();
    await releaseCameraExposure();
  };

  /* -----------------------------------------
     REINICIAR SEGUIMIENTO AL BORRAR
  ----------------------------------------- */

  const originalClearTrails = clearTrails;

  clearTrails = function () {
    originalClearTrails();

    tracking = null;
    missedSince = 0;
    lastLight = null;
    lastLightTime = 0;
  };

  console.log("Iván Capi: seguimiento y exposición mejorados.");
})();
