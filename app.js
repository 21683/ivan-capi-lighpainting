
/* =====================================================
   IVAN CAPI LIGHTPAINTING
   Medicion inicial + acumulacion de luz + boton borrar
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
let lastAnalysisTime = 0;

// Canvas de acumulacion de trazas.
const trailCanvas = document.createElement("canvas");
const trailCtx = trailCanvas.getContext("2d");

// Canvas de analisis.
const workCanvas = document.createElement("canvas");
const workCtx = workCanvas.getContext("2d", {
  willReadFrequently: true
});

const previousCanvas = document.createElement("canvas");
const previousCtx = previousCanvas.getContext("2d", {
  willReadFrequently: true
});

// Canvas del video final.
const recordingCanvas = document.createElement("canvas");
const recordingCtx = recordingCanvas.getContext("2d");

const WORK_WIDTH = 480;
const WORK_HEIGHT = 270;

// Sensibilidad de deteccion.
const CHANGE_THRESHOLD = 48;
const MEASUREMENT_TIME = 2500;

/* =====================================================
   MENSAJES
===================================================== */

function showMessage(text) {
  if (!message) return;

  message.textContent = text;
  message.style.display = "block";

  clearTimeout(showMessage.timeout);

  showMessage.timeout = setTimeout(() => {
    message.style.display = "none";
  }, 3500);
}

/* =====================================================
   BOTONES
===================================================== */

function setMainButton(recording) {
  if (!cameraButton) return;

  cameraButton.disabled = false;

  cameraButton.innerHTML = recording
    ? '<span>■</span><small>Parar</small>'
    : '<span>●</span><small>Grabar</small>';

  cameraButton.classList.toggle("recording", recording);
}

// Creamos el boton Borrar automaticamente.
const mainButtons = document.querySelector(".main-buttons");

const clearButton = document.createElement("button");

clearButton.id = "clearButton";
clearButton.className = "control-button";
clearButton.innerHTML = '<span>⌫</span><small>Borrar</small>';

if (mainButtons && settingsButton) {
  mainButtons.insertBefore(clearButton, settingsButton);
}

// Borrar trazas sin detener la grabacion.
clearButton.addEventListener("click", () => {
  clearTrails();

  if (cameraStream && video.readyState >= 2) {
    resetPreviousFrame();
  }

  showMessage("Trazas borradas");
});

/* =====================================================
   TAMAÑO Y LIENZOS
===================================================== */

function resizeCanvases() {
  const width = Math.max(
    1,
    Math.floor(video.clientWidth || window.innerWidth)
  );

  const height = Math.max(
    1,
    Math.floor(video.clientHeight || window.innerHeight)
  );

  if (
    canvas.width === width &&
    canvas.height === height
  ) {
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

/* =====================================================
   FOTOGRAMA INICIAL
===================================================== */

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

/* =====================================================
   CAMARA
===================================================== */

async function startCamera() {
  if (cameraStream) return true;

  if (
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    showMessage(
      "La camara necesita HTTPS y un navegador compatible."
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
      "Camara preparada. Pulsa Grabar."
    );

    if (!animationId) {
      animationId = requestAnimationFrame(processFrames);
    }

    return true;

  } catch (error) {
    console.error("Error de camara:", error);

    cameraStream = null;

    recordingStatus.textContent = "SIN CAMARA";

    showMessage(
      "No se pudo activar la camara. Revisa los permisos."
    );

    return false;
  }
}

/* =====================================================
   ZOOM
===================================================== */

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
    console.log("Zoom no disponible:", error);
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
      const value = Number(zoomControl.value);

      video.style.transform = `scale(${value})`;
      video.style.transformOrigin = "center center";

      canvas.style.transform = `scale(${value})`;
      canvas.style.transformOrigin = "center center";

      showMessage("Zoom digital");
    }

  } catch (error) {
    console.log("Error de zoom:", error);
  }
});

/* =====================================================
   MEDICION INICIAL
===================================================== */

// Espera a que la camara estabilice la imagen.
// La referencia se toma al final de esta espera.
function waitForStableScene() {
  return new Promise(resolve => {
    showMessage("Midiendo luz ambiente...");

    setTimeout(() => {
      resolve();
    }, MEASUREMENT_TIME);
  });
}

// Guarda la imagen de referencia SIN modificarla.
function resetPreviousFrame() {
  workCanvas.width = WORK_WIDTH;
  workCanvas.height = WORK_HEIGHT;

  previousCanvas.width = WORK_WIDTH;
  previousCanvas.height = WORK_HEIGHT;

  workCtx.drawImage(
    video,
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  previousCtx.clearRect(
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  previousCtx.drawImage(workCanvas, 0, 0);
}

/* =====================================================
   DETECCION DE LUZ NUEVA
===================================================== */

function detectNewLight() {
  if (
    !isRecording ||
    video.readyState < 2 ||
    !video.videoWidth
  ) {
    return;
  }

  // Capturamos la imagen actual.
  workCtx.drawImage(
    video,
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  const current = workCtx.getImageData(
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  const previous = previousCtx.getImageData(
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  const currentPixels = current.data;
  const previousPixels = previous.data;

  const sensitivity = Number(
    sensitivityControl?.value || 110
  );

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

    // Solo acepta un aumento importante de luminosidad.
    if (
      brightness >= sensitivity &&
      increase >= CHANGE_THRESHOLD
    ) {
      const strength = Math.min(
        1,
        (increase - CHANGE_THRESHOLD + 45) / 150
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

    // Halo exterior.
    trailCtx.globalAlpha = natural ? 0.18 : 0.10;
    trailCtx.filter = "blur(5px)";

    trailCtx.drawImage(
      workCanvas,
      0,
      0,
      trailCanvas.width,
      trailCanvas.height
    );

    // Luz principal.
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

  // Guardamos la imagen ORIGINAL actual como referencia
  // para la siguiente comparacion.
  // Importante: se vuelve a dibujar desde el video,
  // porque workCanvas puede contener los pixeles modificados.
  previousCtx.clearRect(
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );

  previousCtx.drawImage(
    video,
    0,
    0,
    WORK_WIDTH,
    WORK_HEIGHT
  );
}

/* =====================================================
   VIDEO COMPUESTO
===================================================== */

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

  // Escena en directo.
  recordingCtx.drawImage(
    video,
    0,
    0,
    recordingCanvas.width,
    recordingCanvas.height
  );

  // Trazas acumuladas.
  recordingCtx.globalCompositeOperation = "lighter";

  recordingCtx.drawImage(trailCanvas, 0, 0);

  recordingCtx.globalCompositeOperation = "source-over";
}

/* =====================================================
   BUCLE PRINCIPAL
===================================================== */

function processFrames(timestamp) {
  if (!cameraStream) return;

  if (video.readyState >= 2) {
    resizeCanvases();

    if (
      isRecording &&
      timestamp - lastAnalysisTime >= 50
    ) {
      detectNewLight();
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

/* =====================================================
   TEMPORIZADOR
===================================================== */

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

/* =====================================================
   GRABACION
===================================================== */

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
      "Este navegador no permite grabar el video compuesto."
    );
    return;
  }

  isStarting = true;
  cameraButton.disabled = true;

  try {
    const seconds = Number(timerControl?.value || 0);

    await waitForTimer(seconds);

    // BORRAMOS cualquier traza anterior.
    clearTrails();

    // MEDICION: esperamos antes de tomar la referencia.
    await waitForStableScene();

    // FOTOGRAFIA FIJA inicial.
    captureFirstFrame();

    if (!firstFrame) {
      throw new Error("No se pudo capturar el fondo.");
    }

    // REFERENCIA de la escena.
    resetPreviousFrame();

    // Dejamos estabilizar la referencia.
    await new Promise(resolve => setTimeout(resolve, 500));

    // Tomamos una segunda referencia limpia.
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
      console.error("Error de grabacion:", event);
      showMessage("Error durante la grabacion.");
    };

    recorder.onstop = saveRecording;

    // Primero activamos el estado de grabacion.
    isRecording = true;
    lastAnalysisTime = 0;

    // Iniciamos el video compuesto.
    recorder.start(1000);

    isStarting = false;

    cameraButton.disabled = false;
    setMainButton(true);

    if (stopButton) {
      stopButton.style.display = "none";
    }

    recordingStatus.textContent = "GRABANDO";

    showMessage(
      "Grabando. Mueve ahora tu fuente de luz."
    );

  } catch (error) {
    console.error(error);

    isRecording = false;
    isStarting = false;

    cameraButton.disabled = false;
    setMainButton(false);

    showMessage("No se pudo iniciar la grabacion.");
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

  showMessage("Preparando video y fotografia...");
}

/* =====================================================
   GUARDAR VIDEO Y FOTOGRAFIA
===================================================== */

function saveRecording() {
  const mimeType = recorder?.mimeType || "video/webm";

  const videoBlob = new Blob(
    recordedChunks,
    { type: mimeType }
  );

  const extension = mimeType.includes("mp4")
    ? "mp4"
    : "webm";

  if (videoBlob.size > 0) {
    downloadFile(
      videoBlob,
      "ivan-capi-lightpainting." + extension
    );
  }

  saveFinalPhoto();

  recordingStatus.textContent = "CAMARA ACTIVA";

  showMessage("Video y fotografia preparados");
}

function saveFinalPhoto() {
  if (!firstFrame) return;

  const finalCanvas = document.createElement("canvas");

  finalCanvas.width = firstFrame.width;
  finalCanvas.height = firstFrame.height;

  const finalCtx = finalCanvas.getContext("2d");

  // Solo el primer fotograma como fondo.
  finalCtx.drawImage(firstFrame, 0, 0);

  // Encima se añaden las trazas.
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

/* =====================================================
   CONTROLES
===================================================== */

// Boton rojo: grabar / parar.
cameraButton?.addEventListener("click", () => {
  if (isRecording) {
    stopRecording();
  } else {
    startRecording();
  }
});

// Ocultamos los botones antiguos.
if (oldRecordButton) {
  oldRecordButton.style.display = "none";
}

if (stopButton) {
  stopButton.style.display = "none";
}

stopButton?.addEventListener("click", stopRecording);

// Panel FN.
settingsButton?.addEventListener("click", () => {
  settingsPanel?.classList.remove("hidden");
});

closeSettings?.addEventListener("click", () => {
  settingsPanel?.classList.add("hidden");
});

// Galeria: por ahora abre el selector de archivos del dispositivo.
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
});

// Ajuste al cambiar la orientacion.
window.addEventListener("resize", () => {
  if (cameraStream && !isRecording) {
    resizeCanvases();
    captureFirstFrame();
  }
});

// Liberar la camara al abandonar la pagina.
window.addEventListener("pagehide", () => {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
  }
});

/* =====================================================
   INICIO
===================================================== */

window.addEventListener("load", () => {
  startCamera();
});

console.log("Ivan Capi Lightpainting preparado");
