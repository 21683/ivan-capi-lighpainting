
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
let videoFrameCallbackId = null;

let trailCanvas = document.createElement("canvas");
let trailCtx = trailCanvas.getContext("2d");

let workCanvas = document.createElement("canvas");
let workCtx = workCanvas.getContext("2d", {
  willReadFrequently: true
});

let replacementMaskCanvas = document.createElement("canvas");
let replacementMaskCtx = replacementMaskCanvas.getContext("2d");

let recordingCanvas = document.createElement("canvas");
let recordingCtx = recordingCanvas.getContext("2d");

let firstFrame = null;
let baselineImageData = null;
let recordingCanvasStream = null;
let zoomCapability = null;

let lastProcessedVideoTime = -1;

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
  const cssWidth = Math.max(1, Math.floor(video.clientWidth));
  const cssHeight = Math.max(1, Math.floor(video.clientHeight));
  const pixelRatio = Math.min(2, 1280 / Math.max(cssWidth, cssHeight), window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(cssWidth * pixelRatio));
  const height = Math.max(1, Math.round(cssHeight * pixelRatio));

  if (!width || !height) return;

  if (canvas.width === width && canvas.height === height) {
    return;
  }

  canvas.width = width;
  canvas.height = height;

  trailCanvas.width = width;
  trailCanvas.height = height;

  replacementMaskCanvas.width = width;
  replacementMaskCanvas.height = height;

  recordingCanvas.width = width;
  recordingCanvas.height = height;

  clearTrails();

  firstFrame = null;
  baselineImageData = null;

  if (video.readyState >= 2) {
    captureFirstFrame();
  }
}

function drawVideoCover(targetContext, source, targetWidth, targetHeight) {
  const crop = LightCapture.getCoverCrop(
    source.videoWidth || source.width,
    source.videoHeight || source.height,
    targetWidth,
    targetHeight
  );
  targetContext.drawImage(
    source,
    crop.sx, crop.sy, crop.sw, crop.sh,
    0, 0, targetWidth, targetHeight
  );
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

  lastProcessedVideoTime = -1;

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

    if (typeof video.requestVideoFrameCallback === "function") {
      scheduleVideoFrameProcessing();
    }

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

  if (videoFrameCallbackId !== null && typeof video.cancelVideoFrameCallback === "function") {
    video.cancelVideoFrameCallback(videoFrameCallbackId);
    videoFrameCallbackId = null;
  }

  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }

  video.srcObject = null;

  clearTrails();

  firstFrame = null;
  baselineImageData = null;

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

  drawVideoCover(baseCtx, video, baseCanvas.width, baseCanvas.height);

  firstFrame = baseCanvas;
  baselineImageData = baseCtx.getImageData(0, 0, baseCanvas.width, baseCanvas.height);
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

      showMessage("Zoom óptico no disponible");
    }

  } catch (error) {

    console.log("No se pudo aplicar el zoom", error);
  }
});

// =========================================
// PROCESAMIENTO DE LUZ
// =========================================

function detectLights() {

  if (!video.videoWidth || !video.videoHeight) return;

  // Muestreamos al tamaño de los lienzos de salida: no reducimos
  // a 480x270 ni cambiamos la geometría de las trazas.
  if (workCanvas.width !== canvas.width || workCanvas.height !== canvas.height) {
    workCanvas.width = canvas.width;
    workCanvas.height = canvas.height;
  }

  drawVideoCover(workCtx, video, workCanvas.width, workCanvas.height);

  const image = workCtx.getImageData(
    0, 0,
    workCanvas.width,
    workCanvas.height
  );
  const replacementMask = workCtx.createImageData(
    workCanvas.width,
    workCanvas.height
  );

  // RGB conserva la muestra real. La máscara binaria solo señala qué
  // posiciones reciben una muestra luminosa nueva en este fotograma.
  if (!baselineImageData ||
      baselineImageData.width !== image.width ||
      baselineImageData.height !== image.height) {
    captureFirstFrame();
  }
  if (!baselineImageData) return;

  LightCapture.extractNewLight(
    image,
    baselineImageData,
    Number(sensitivityControl.value),
    replacementMask
  );

  workCtx.putImageData(image, 0, 0);
  replacementMaskCtx.putImageData(replacementMask, 0, 0);

  // Se reemplaza únicamente el píxel que vuelve a recibir luz. Así la
  // traza persiste cuando la fuente se mueve, pero la mezcla repetida de
  // fotogramas no aumenta artificialmente su opacidad o intensidad.
  trailCtx.globalAlpha = 1;
  trailCtx.globalCompositeOperation = "destination-out";
  trailCtx.filter = "none";
  trailCtx.drawImage(
    replacementMaskCanvas,
    0, 0,
    trailCanvas.width,
    trailCanvas.height
  );

  trailCtx.globalCompositeOperation = "source-over";
  trailCtx.drawImage(
    workCanvas,
    0, 0,
    trailCanvas.width,
    trailCanvas.height
  );
}
// =========================================
// La captura sigue los fotogramas que entrega realmente el vídeo.
// requestVideoFrameCallback evita depender de la frecuencia del repintado
// de pantalla; el bucle visual sigue funcionando con requestAnimationFrame.
function scheduleVideoFrameProcessing() {
  if (typeof video.requestVideoFrameCallback !== "function" || !cameraStream) return;

  videoFrameCallbackId = video.requestVideoFrameCallback(() => {
    if (!cameraStream) {
      videoFrameCallbackId = null;
      return;
    }

    if (video.readyState >= 2 && video.currentTime !== lastProcessedVideoTime) {
      detectLights();
      lastProcessedVideoTime = video.currentTime;
    }

    scheduleVideoFrameProcessing();
  });
}

// COMPOSICION DE VIDEO
// =========================================

function drawRecordingFrame() {

  recordingCtx.clearRect(
    0, 0,
    recordingCanvas.width,
    recordingCanvas.height
  );

  drawVideoCover(recordingCtx, video, recordingCanvas.width, recordingCanvas.height);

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

    // Procesamos cada fotograma nuevo entregado por la cámara.
    // El límite anterior de 20 fps podía saltarse posiciones de la llama.
    // En navegadores sin requestVideoFrameCallback usamos el bucle visual
    // como respaldo; en los demás la captura la gobierna el callback de vídeo.
    if (typeof video.requestVideoFrameCallback !== "function" &&
        video.currentTime !== lastProcessedVideoTime) {
      detectLights();
      lastProcessedVideoTime = video.currentTime;
    }

    // Mostramos las estelas en pantalla

    ctx.clearRect(
      0, 0,
      canvas.width,
      canvas.height
    );

    ctx.drawImage(
      trailCanvas,
      0, 0
    );

    // Composición para grabación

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

  const seconds = Number(timerControl.value);

  await waitForTimer(seconds);

  clearTrails();

  captureFirstFrame();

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

  recordingStatus.textContent = "PREPARADO";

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

  // Fondo: exclusivamente el primer fotograma

  finalCtx.drawImage(
    firstFrame,
    0, 0
  );

  // Encima: todas las estelas acumuladas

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

  if (cameraStream) {
    resizeCanvases();
  }
});

// =========================================
// LIMPIEZA AL CERRAR
// =========================================

window.addEventListener("pagehide", () => {

  if (videoFrameCallbackId !== null && typeof video.cancelVideoFrameCallback === "function") {
    video.cancelVideoFrameCallback(videoFrameCallbackId);
    videoFrameCallbackId = null;
  }

  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
  }
});

console.log("Iván Capi lighpainting preparado");
