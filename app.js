/* =========================================
   IVAN CAPI LIGHTPAINTING
   MOTOR DE CAMARA Y ESTELAS LUMINOSAS
========================================= */

const video = document.getElementById("camera");
const canvas = document.getElementById("lightCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const cameraButton = document.getElementById("cameraButton");
const recordButton = document.getElementById("recordButton");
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
const captureMode = document.getElementById("captureMode");
const timerControl = document.getElementById("timer");
const galleryInput = document.getElementById("galleryInput");

let cameraStream = null;
let recorder = null;
let recordedChunks = [];

let isRecording = false;
let animationId = null;

let trailCanvas = document.createElement("canvas");
let trailCtx = trailCanvas.getContext("2d");

let workCanvas = document.createElement("canvas");
let workCtx = workCanvas.getContext("2d", {
  willReadFrequently: true
});

let recordingCanvas = document.createElement("canvas");
let recordingCtx = recordingCanvas.getContext("2d");

let firstFrame = null;
let recordingCanvasStream = null;
let zoomCapability = null;

let lastFrameTime = 0;

const WORK_WIDTH = 480;
const WORK_HEIGHT = 270;

// =========================================
// MENSAJES
// =========================================

function showMessage(text) {
  message.textContent = text;
  message.style.display = "block";

  clearTimeout(showMessage.timeout);

  showMessage.timeout = setTimeout(() => {
    message.style.display = "none";
  }, 3000);
}

// =========================================
// TAMAÑO DE LOS LIENZOS
// =========================================

function resizeCanvases() {
  const width = Math.max(1, Math.floor(video.clientWidth));
  const height = Math.max(1, Math.floor(video.clientHeight));

  if (!width || !height) return;

  if (canvas.width === width && canvas.height === height) {
    return;
  }

  canvas.width = width;
  canvas.height = height;

  trailCanvas.width = width;
  trailCanvas.height = height;

  recordingCanvas.width = width;
  recordingCanvas.height = height;

  clearTrails();

  firstFrame = null;

  if (video.readyState >= 2 && !isRecording) {
    captureFirstFrame();
  }
}

function clearTrails() {
  trailCtx.clearRect(
    0, 0,
    trailCanvas.width,
    trailCanvas.height
  );

  ctx.clearRect(
    0, 0,
    canvas.width,
    canvas.height
  );
}

// =========================================
// ACTIVAR CAMARA
// =========================================

async function startCamera() {

  if (!navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia) {
    showMessage("La cámara requiere HTTPS");
    return;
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

    resizeCanvases();
    captureFirstFrame();

    await setupZoom();

    cameraButton.disabled = true;

    recordingStatus.textContent = "CAMARA ACTIVA";

    showMessage("Cámara preparada");

    animationId = requestAnimationFrame(processFrames);

  } catch (error) {

    console.error(error);

    showMessage(
      "No se pudo activar la cámara. Comprueba los permisos."
    );
  }
}

// =========================================
// CERRAR CAMARA
// =========================================

function stopCamera() {

  if (isRecording) {
    stopRecording();
  }

  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }

  video.srcObject = null;

  clearTrails();

  firstFrame = null;

  cameraButton.disabled = false;

  recordingStatus.textContent = "PREPARADO";

  showMessage("Cámara desconectada");
}

// =========================================
// PRIMER FOTOGRAMA
// =========================================

function captureFirstFrame() {

  if (!video.videoWidth || !video.videoHeight) return;

  const baseCanvas = document.createElement("canvas");

  baseCanvas.width = canvas.width;
  baseCanvas.height = canvas.height;

  const baseCtx = baseCanvas.getContext("2d");

  baseCtx.drawImage(
    video,
    0, 0,
    baseCanvas.width,
    baseCanvas.height
  );

  firstFrame = baseCanvas;
}

// =========================================
// ZOOM
// =========================================

async function setupZoom() {

  const track = cameraStream?.getVideoTracks()[0];

  if (!track) return;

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
      zoomControl.value = 1;
    }

  } catch (error) {

    console.log("Zoom avanzado no disponible");
  }
}

zoomControl.addEventListener("input", async () => {

  if (!cameraStream) return;

  const track = cameraStream.getVideoTracks()[0];

  try {

    if (zoomCapability) {

      await track.applyConstraints({
        advanced: [{
          zoom: Number(zoomControl.value)
        }]
      });

    } else {

      showMessage("Zoom óptico no disponible en este dispositivo");
    }

  } catch (error) {

    console.log("No se pudo aplicar el zoom", error);
  }
});

// =========================================
// PROCESAMIENTO DE LUZ
// =========================================

function detectLights() {

  // IMPORTANTE:
  // No detectamos ni acumulamos luz si no estamos grabando.

  if (!isRecording) return;

  if (!video.videoWidth || !video.videoHeight) return;

  workCanvas.width = WORK_WIDTH;
  workCanvas.height = WORK_HEIGHT;

  workCtx.drawImage(
    video,
    0, 0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  const image = workCtx.getImageData(
    0, 0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  const pixels = image.data;

  const sensitivity = Number(sensitivityControl.value);

  for (let i = 0; i < pixels.length; i += 4) {

    const red = pixels[i];
    const green = pixels[i + 1];
    const blue = pixels[i + 2];

    const brightness = Math.max(red, green, blue);

    const alpha = Math.max(
      0,
      Math.min(255, (brightness - sensitivity) * 2)
    );

    if (brightness < sensitivity) {

      pixels[i + 3] = 0;

    } else {

      // Conservamos el color real de la fuente.
      pixels[i + 3] = alpha;
    }
  }

  workCtx.putImageData(image, 0, 0);

  const naturalMode = trailMode.value === "natural";

  if (naturalMode) {
    trailCtx.globalAlpha = 0.85;
  } else {
    trailCtx.globalAlpha = 1;
  }

  trailCtx.globalCompositeOperation = "lighter";

  // Resplandor alrededor de la fuente luminosa.

  trailCtx.save();

  trailCtx.globalAlpha = naturalMode ? 0.25 : 0.35;
  trailCtx.filter = "blur(9px)";

  trailCtx.drawImage(
    workCanvas,
    0, 0,
    trailCanvas.width,
    trailCanvas.height
  );

  trailCtx.restore();

  // Conservamos forma y color detectados.

  trailCtx.globalAlpha = naturalMode ? 0.8 : 1;
  trailCtx.filter = "none";

  trailCtx.drawImage(
    workCanvas,
    0, 0,
    trailCanvas.width,
    trailCanvas.height
  );

  trailCtx.globalAlpha = 1;
  trailCtx.globalCompositeOperation = "source-over";
}

// =========================================
// COMPOSICION DE VIDEO
// =========================================

function drawRecordingFrame() {

  recordingCtx.clearRect(
    0, 0,
    recordingCanvas.width,
    recordingCanvas.height
  );

  recordingCtx.drawImage(
    video,
    0, 0,
    recordingCanvas.width,
    recordingCanvas.height
  );

  recordingCtx.globalCompositeOperation = "lighter";

  recordingCtx.drawImage(
    trailCanvas,
    0, 0
  );

  recordingCtx.globalCompositeOperation = "source-over";
}

// =========================================
// BUCLE PRINCIPAL
// =========================================

function processFrames(timestamp) {

  if (!cameraStream) return;

  if (video.readyState >= 2) {

    resizeCanvases();

    // SOLO detectamos luz mientras estamos grabando.

    if (isRecording && timestamp - lastFrameTime > 50) {

      detectLights();

      lastFrameTime = timestamp;
    }

    // Mostramos las estelas acumuladas.

    ctx.clearRect(
      0, 0,
      canvas.width,
      canvas.height
    );

    ctx.drawImage(
      trailCanvas,
      0, 0
    );

    // Composición para el vídeo.

    if (isRecording) {
      drawRecordingFrame();
    }
  }

  animationId = requestAnimationFrame(processFrames);
}

// =========================================
// TEMPORIZADOR
// =========================================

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

// =========================================
// FORMATO DE VIDEO
// =========================================

function getVideoFormat() {

  if (!window.MediaRecorder) {
    return "";
  }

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

// =========================================
// INICIAR GRABACION
// =========================================

async function startRecording() {

  if (!cameraStream) {
    showMessage("Primero activa la cámara");
    return;
  }

  if (isRecording) return;

  if (!window.MediaRecorder ||
      !recordingCanvas.captureStream) {
    showMessage("La grabación no está disponible en este navegador");
    return;
  }

  const seconds = Number(timerControl.value);

  recordButton.disabled = true;

  await waitForTimer(seconds);

  clearTrails();

  captureFirstFrame();

  // Reiniciamos el reloj de detección.

  lastFrameTime = 0;

  recordedChunks = [];

  const format = getVideoFormat();

  try {

    recordingCanvasStream = recordingCanvas.captureStream(20);

    const options = format ? { mimeType: format } : {};

    recorder = new MediaRecorder(
      recordingCanvasStream,
      options
    );

    recorder.ondataavailable = event => {

      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    recorder.onstop = saveRecording;

    recorder.start(1000);

    isRecording = true;

    recordButton.disabled = true;
    stopButton.disabled = false;

    recordingStatus.textContent = "GRABANDO";

    showMessage("Grabación iniciada");

  } catch (error) {

    console.error(error);

    isRecording = false;
    recordButton.disabled = false;
    stopButton.disabled = true;

    showMessage("No se pudo iniciar la grabación");
  }
}

// =========================================
// DETENER GRABACION
// =========================================

function stopRecording() {

  if (!isRecording || !recorder) return;

  isRecording = false;

  if (recorder.state !== "inactive") {
    recorder.stop();
  }

  if (recordingCanvasStream) {

    recordingCanvasStream.getTracks().forEach(track => {
      track.stop();
    });
  }

  recordButton.disabled = false;
  stopButton.disabled = true;

  recordingStatus.textContent = "FINALIZANDO";

  showMessage("Preparando fotografía y vídeo");
}

// =========================================
// GUARDAR VIDEO Y FOTOGRAFIA
// =========================================

function saveRecording() {

  const mimeType = recorder.mimeType || "video/webm";

  const videoBlob = new Blob(recordedChunks, {
    type: mimeType
  });

  const extension = mimeType.includes("mp4") ? "mp4" : "webm";

  downloadFile(
    videoBlob,
    "ivan-capi-lightpainting." + extension
  );

  saveFinalPhoto();

  recordingStatus.textContent = "CAMARA ACTIVA";

  showMessage("Vídeo y fotografía guardados");
}

// =========================================
// FOTOGRAFIA FINAL
// =========================================

function saveFinalPhoto() {

  if (!firstFrame) return;

  const finalCanvas = document.createElement("canvas");

  finalCanvas.width = firstFrame.width;
  finalCanvas.height = firstFrame.height;

  const finalCtx = finalCanvas.getContext("2d");

  // Fondo: exclusivamente el primer fotograma.

  finalCtx.drawImage(
    firstFrame,
    0, 0
  );

  // Encima: todas las estelas acumuladas.

  finalCtx.globalCompositeOperation = "lighter";

  finalCtx.drawImage(
    trailCanvas,
    0, 0
  );

  finalCtx.globalCompositeOperation = "source-over";

  finalCanvas.toBlob(blob => {

    if (blob) {
      downloadFile(
        blob,
        "ivan-capi-lightpainting.jpg"
      );
    }

  }, "image/jpeg", 0.95);
}

// =========================================
// DESCARGAR ARCHIVOS
// =========================================

function downloadFile(blob, filename) {

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);

  link.click();

  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10000);
}

// =========================================
// BOTONES PRINCIPALES
// =========================================

cameraButton.addEventListener("click", () => {

  if (cameraStream) {
    stopCamera();
  } else {
    startCamera();
  }
});

recordButton.addEventListener("click", startRecording);

stopButton.addEventListener("click", stopRecording);

// =========================================
// PANEL FN
// =========================================

settingsButton.addEventListener("click", () => {

  settingsPanel.classList.remove("hidden");
});

closeSettings.addEventListener("click", () => {

  settingsPanel.classList.add("hidden");
});

// =========================================
// GALERIA
// =========================================

galleryButton.addEventListener("click", () => {

  galleryInput.click();
});

galleryInput.addEventListener("change", event => {

  const files = event.target.files;

  if (!files.length) return;

  showMessage(
    files.length + " archivo(s) seleccionado(s)"
  );

  // La galería propia se desarrollará en otra versión.
});

// =========================================
// CAMBIO DE ORIENTACION
// =========================================

window.addEventListener("resize", () => {

  if (cameraStream && !isRecording) {
    resizeCanvases();
  }
});

// =========================================
// LIMPIEZA AL CERRAR
// =========================================

window.addEventListener("pagehide", () => {

  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
  }
});

console.log("Iván Capi lighpainting preparado");