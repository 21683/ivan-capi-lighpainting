/* =====================================================
   IVAN CAPI LIGHTPAINTING
   Acumulacion de trazas por diferencia entre fotogramas
===================================================== */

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
const captureMode = document.getElementById("captureMode");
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
let lastFrameTime = 0;

// Canvas donde se acumulan las trazas.
const trailCanvas = document.createElement("canvas");
const trailCtx = trailCanvas.getContext("2d");

// Canvas de análisis a baja resolución para que funcione en móviles.
const workCanvas = document.createElement("canvas");
const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
const previousCanvas = document.createElement("canvas");
const previousCtx = previousCanvas.getContext("2d", { willReadFrequently: true });

// Canvas compuesto que se graba: vídeo en directo + trazas.
const recordingCanvas = document.createElement("canvas");
const recordingCtx = recordingCanvas.getContext("2d");

const WORK_WIDTH = 480;
const WORK_HEIGHT = 270;

// Diferencia mínima de brillo entre un fotograma y el anterior.
const CHANGE_THRESHOLD = 38;

function showMessage(text) {
  if (!message) return;

  message.textContent = text;
  message.style.display = "block";

  clearTimeout(showMessage.timeout);

  showMessage.timeout = setTimeout(() => {
    message.style.display = "none";
  }, 3500);
}

function setMainButton(recording) {
  if (!cameraButton) return;

  cameraButton.disabled = false;

  cameraButton.innerHTML = recording
    ? '<span>■</span><small>Parar</small>'
    : '<span>●</span><small>Grabar</small>';

  cameraButton.setAttribute(
    "aria-label",
    recording ? "Parar grabación" : "Grabar"
  );

  cameraButton.classList.toggle("recording", recording);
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

  if (canvas.width === width && canvas.height === height) return;

  // No cambiar dimensiones a mitad de una toma.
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

  const baseCtx = base.getContext("2d");

  baseCtx.drawImage(
    video,
    0,
    0,
    base.width,
    base.height
  );

  firstFrame = base;
}

async function startCamera() {
  if (cameraStream) return true;

  if (
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    showMessage(
      "La cámara necesita una conexión segura HTTPS y un navegador compatible."
    );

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

    // Espera a que el vídeo tenga dimensiones reales.
    if (!video.videoWidth) {
      await new Promise(resolve => {
        video.addEventListener(
          "loadedmetadata",
          resolve,
          { once: true }
        );
      });
    }

    resizeCanvases();
    captureFirstFrame();

    await setupZoom();

    recordingStatus.textContent = "CAMARA ACTIVA";

    setMainButton(false);

    showMessage(
      "Cámara preparada. Pulsa el botón rojo para grabar."
    );

    if (!animationId) {
      animationId = requestAnimationFrame(processFrames);
    }

    return true;

  } catch (error) {
    console.error("Error al activar cámara:", error);

    cameraStream = null;

    recordingStatus.textContent = "SIN CAMARA";

    showMessage(
      "No se pudo activar la cámara. Revisa el permiso del navegador."
    );

    return false;
  }
}

function stopCamera() {
  if (isRecording) {
    stopRecording();
  }

  if (animationId) {
    cancelAnimationFrame(animationId);
  }

  animationId = null;

  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
  }

  cameraStream = null;
  video.srcObject = null;

  clearTrails();

  firstFrame = null;

  recordingStatus.textContent = "SIN CAMARA";

  setMainButton(false);
}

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

    console.log(
      "Control de zoom no disponible",
      error
    );
  }
}

zoomControl?.addEventListener("input", async () => {
  if (!cameraStream) return;

  const track = cameraStream.getVideoTracks()[0];

  try {
    if (zoomCapability) {
      await track.applyConstraints({
        advanced: [
          { zoom: Number(zoomControl.value) }
        ]
      });

    } else {
      // Zoom digital de respaldo.
      const value = Number(zoomControl.value);

      video.style.transform = `scale(${value})`;
      video.style.transformOrigin = "center center";

      if (canvas) {
        canvas.style.transform = `scale(${value})`;
        canvas.style.transformOrigin = "center center";
      }

      showMessage("Zoom digital");
    }

  } catch (error) {
    console.log(
      "No se pudo aplicar el zoom",
      error
    );
  }
});

// Copia el fotograma actual al lienzo de análisis.
function drawAnalysisFrame() {
  workCtx.drawImage(
    video,
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );
}

// Compara los fotogramas y acumula solamente
// los píxeles luminosos que han cambiado.
function detectNewLight() {
  if (
    !isRecording ||
    video.readyState < 2 ||
    !video.videoWidth
  ) {
    return;
  }

  drawAnalysisFrame();

  // Primero leemos la imagen actual.
  const current = workCtx.getImageData(
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  const currentPixels = current.data;

  // Leemos la imagen ANTERIOR antes de actualizarla.
  const previous = previousCtx.getImageData(
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  const previousPixels = previous.data;

  const sensitivity = Number(
    sensitivityControl?.value || 110
  );

  const changeThreshold = CHANGE_THRESHOLD;

  let found = false;

  for (
    let i = 0;
    i < currentPixels.length;
    i += 4
  ) {
    const r = currentPixels[i];
    const g = currentPixels[i + 1];
    const b = currentPixels[i + 2];

    const oldR = previousPixels[i];
    const oldG = previousPixels[i + 1];
    const oldB = previousPixels[i + 2];

    const brightness = Math.max(r, g, b);
    const oldBrightness = Math.max(
      oldR,
      oldG,
      oldB
    );

    const increase = brightness - oldBrightness;

    // El punto debe ser luminoso y haber cambiado.
    if (
      brightness >= sensitivity &&
      increase >= changeThreshold
    ) {
      const strength = Math.min(
        1,
        (increase - changeThreshold + 45) / 150
      );

      currentPixels[i + 3] = Math.round(
        255 * strength
      );

      found = true;

    } else {
      currentPixels[i + 3] = 0;
    }
  }

  if (found) {
    workCtx.putImageData(current, 0, 0);

    const natural = trailMode?.value === "natural";

    trailCtx.save();

    trailCtx.globalCompositeOperation = "lighter";

    // Halo discreto.
    trailCtx.globalAlpha = natural ? 0.18 : 0.10;
    trailCtx.filter = "blur(5px)";

    trailCtx.drawImage(
      workCanvas,
      0,
      0,
      trailCanvas.width,
      trailCanvas.height
    );

    // Núcleo de la luz.
    trailCtx.globalAlpha = natural ? 0.82 : 1;
    trailCtx.filter = "none";

    trailCtx.drawImage(
      workCanvas,
      0,
      0,
      trailCanvas.width,
      trailCanvas.height
    );

    trailCtx.restore();
  }

  // Actualizamos la referencia con el fotograma original,
  // para compararlo con el siguiente.
  previousCtx.clearRect(
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  previousCtx.drawImage(workCanvas, 0, 0);
}

function resetPreviousFrame() {
  workCanvas.width = WORK_WIDTH;
  workCanvas.height = WORK_HEIGHT;

  previousCanvas.width = WORK_WIDTH;
  previousCanvas.height = WORK_HEIGHT;

  previousCtx.clearRect(
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  drawAnalysisFrame();

  previousCtx.drawImage(workCanvas, 0, 0);
}

function drawRecordingFrame() {
  if (
    !recordingCanvas.width ||
    !recordingCanvas.height
  ) {
    return;
  }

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

  // Trazas acumuladas encima.
  recordingCtx.globalCompositeOperation = "lighter";

  recordingCtx.drawImage(trailCanvas, 0, 0);

  recordingCtx.globalCompositeOperation = "source-over";
}

function processFrames(timestamp) {
  if (!cameraStream) return;

  if (video.readyState >= 2) {
    resizeCanvases();

    if (
      isRecording &&
      timestamp - lastFrameTime >= 50
    ) {
      detectNewLight();
      lastFrameTime = timestamp;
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

function waitForTimer(seconds) {
  return new Promise(resolve => {
    if (seconds <= 0) {
      return resolve();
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
    showMessage(
      "Este navegador no permite grabar el vídeo compuesto."
    );

    return;
  }

  isStarting = true;

  cameraButton.disabled = true;

  try {
    const seconds = Number(
      timerControl?.value || 0
    );

    await waitForTimer(seconds);

    clearTrails();

    captureFirstFrame();

    if (!firstFrame) {
      throw new Error(
        "No se pudo capturar la imagen inicial."
      );
    }

    resetPreviousFrame();

    lastFrameTime = 0;

    recordedChunks = [];

    const format = getVideoFormat();

    recordingCanvasStream = recordingCanvas.captureStream(20);

    recorder = new MediaRecorder(
      recordingCanvasStream,
      format ? { mimeType: format } : {}
    );

    recorder.ondataavailable = event => {
      if (
        event.data &&
        event.data.size > 0
      ) {
        recordedChunks.push(event.data);
      }
    };

    recorder.onerror = event => {
      console.error("Error de grabación:", event);

      showMessage(
        "Se ha producido un error durante la grabación."
      );
    };

    recorder.onstop = saveRecording;

    recorder.start(1000);

    isRecording = true;
    isStarting = false;

    cameraButton.disabled = false;

    setMainButton(true);

    if (stopButton) {
      stopButton.style.display = "none";
    }

    recordingStatus.textContent = "GRABANDO";

    showMessage(
      "Grabando escena y acumulando solo luz nueva"
    );

  } catch (error) {
    console.error(error);

    isRecording = false;
    isStarting = false;

    cameraButton.disabled = false;

    setMainButton(false);

    showMessage(
      "No se pudo iniciar la grabación."
    );
  }
}

function stopRecording() {
  if (!isRecording || !recorder) return;

  isRecording = false;

  setMainButton(false);

  recordingStatus.textContent = "FINALIZANDO";

  if (recorder.state !== "inactive") {
    recorder.stop();
  }

  if (recordingCanvasStream) {
    recordingCanvasStream
      .getTracks()
      .forEach(track => track.stop());

    recordingCanvasStream = null;
  }

  showMessage(
    "Preparando vídeo y fotografía..."
  );
}

function saveRecording() {
  const mimeType = recorder?.mimeType || "video/webm";

  const videoBlob = new Blob(
    recordedChunks,
    { type: mimeType }
  );

  const extension = mimeType.includes("mp4")
    ? "mp4"
    : "webm";

  if (videoBlob.size) {
    downloadFile(
      videoBlob,
      "ivan-capi-lightpainting." + extension
    );
  }

  saveFinalPhoto();

  recordingStatus.textContent = "CAMARA ACTIVA";

  showMessage(
    "Vídeo y fotografía preparados"
  );
}

function saveFinalPhoto() {
  if (!firstFrame) return;

  const finalCanvas = document.createElement("canvas");

  finalCanvas.width = firstFrame.width;
  finalCanvas.height = firstFrame.height;

  const finalCtx = finalCanvas.getContext("2d");

  // Fondo fijo: el primer fotograma de la toma.
  finalCtx.drawImage(firstFrame, 0, 0);

  // Encima, las trazas detectadas durante la grabación.
  finalCtx.globalCompositeOperation = "lighter";

  finalCtx.drawImage(trailCanvas, 0, 0);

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

// Botón rojo: inicia y detiene la grabación.
cameraButton?.addEventListener("click", () => {
  if (isRecording) {
    stopRecording();
  } else {
    startRecording();
  }
});

// Ocultamos los botones antiguos de grabar y parar.
if (oldRecordButton) {
  oldRecordButton.style.display = "none";
}

if (stopButton) {
  stopButton.style.display = "none";
}

stopButton?.addEventListener(
  "click",
  stopRecording
);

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
    showMessage(
      files.length + " archivo(s) seleccionado(s)"
    );
  }

  // La galería interna todavía no está implementada.
});

window.addEventListener("resize", () => {
  if (cameraStream && !isRecording) {
    resizeCanvases();
    captureFirstFrame();
  }
});

window.addEventListener("pagehide", () => {
  if (cameraStream) {
    cameraStream
      .getTracks()
      .forEach(track => track.stop());
  }
});

// Intento de apertura automática de cámara al cargar.
// El navegador puede exigir que el usuario acepte el permiso.
window.addEventListener("load", () => {
  startCamera();
});

console.log(
  "Iván Capi lighpainting preparado"
);