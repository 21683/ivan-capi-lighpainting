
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
let trailImageData = null;
let trailAccumulator = null;

let workCanvas = document.createElement("canvas");
let workCtx = workCanvas.getContext("2d", {
  willReadFrequently: true
});


let recordingCanvas = document.createElement("canvas");
let recordingCtx = recordingCanvas.getContext("2d");

let firstFrame = null;
let baselineImageData = null;
let previousFrameImageData = null;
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

  // Conservamos una copia antes de cambiar las dimensiones: asignar width/height
  // limpia el bitmap del canvas. La conversión cover mantiene las trazas y el
  // encuadre base al girar el móvil, sin capturar a Iván como nuevo fondo.
  const previousTrail = trailCanvas.width && trailCanvas.height
    ? (() => {
        const copy = document.createElement("canvas");
        copy.width = trailCanvas.width;
        copy.height = trailCanvas.height;
        copy.getContext("2d").drawImage(trailCanvas, 0, 0);
        return copy;
      })()
    : null;
  const previousFirstFrame = firstFrame;
  let previousBaseline = null;
  if (baselineImageData) {
    previousBaseline = document.createElement("canvas");
    previousBaseline.width = baselineImageData.width;
    previousBaseline.height = baselineImageData.height;
    previousBaseline.getContext("2d").putImageData(baselineImageData, 0, 0);
  }

  canvas.width = width;
  canvas.height = height;
  previousFrameImageData = null;
  trailCanvas.width = width;
  trailCanvas.height = height;
  recordingCanvas.width = width;
  recordingCanvas.height = height;

  clearTrails();

  if (previousTrail) {
    drawVideoCover(trailCtx, previousTrail, width, height);
    trailImageData = trailCtx.getImageData(0, 0, width, height);
    if (trailAccumulator) {
      LightCapture.addLightSamples(trailAccumulator, trailImageData);
    }
  }
  if (previousFirstFrame) {
    firstFrame = document.createElement("canvas");
    firstFrame.width = width;
    firstFrame.height = height;
    const baseContext = firstFrame.getContext("2d");
    drawVideoCover(baseContext, previousFirstFrame, width, height);
    baselineImageData = baseContext.getImageData(0, 0, width, height);
  } else if (previousBaseline) {
    const resizedBaseline = document.createElement("canvas");
    resizedBaseline.width = width;
    resizedBaseline.height = height;
    const baselineContext = resizedBaseline.getContext("2d");
    drawVideoCover(baselineContext, previousBaseline, width, height);
    baselineImageData = baselineContext.getImageData(0, 0, width, height);
  } else {
    firstFrame = null;
    baselineImageData = null;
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
  trailImageData = trailCanvas.width && trailCanvas.height
    ? trailCtx.createImageData(trailCanvas.width, trailCanvas.height)
    : null;
  trailAccumulator = trailCanvas.width && trailCanvas.height
    ? LightCapture.createLightAccumulator(trailCanvas.width, trailCanvas.height)
    : null;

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

    await setupZoom();
    await stabilizeCameraCapture();
    await new Promise(resolve => setTimeout(resolve, 250));
    captureFirstFrame();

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
  cancelRecordingPreparation();
  const wasRecording = isRecording;

  if (wasRecording) {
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

  // Si acabamos de cerrar durante una grabación, conservamos el fondo y
  // la capa hasta que MediaRecorder emita su evento stop y se exporte la foto.
  if (!wasRecording) {
    clearTrails();
    firstFrame = null;
    baselineImageData = null;
  }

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
  // El detector temporal toma este fotograma como referencia de movimiento,
  // no como máscara de fondo: los objetos que pasan sin luz no se acumulan.
  previousFrameImageData = null;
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

// =========================================
// ESTABILIZACIÓN DE CAPTURA
// =========================================
// Dejamos que la exposición automática se asiente y, si el dispositivo
// permite control manual, congelamos los valores actuales. En móviles que
// no exponen estos controles seguimos con el comportamiento nativo.
async function waitForCameraExposureToSettle() {
  if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return false;

  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = 32;
  sampleCanvas.height = 32;
  const sampleContext = sampleCanvas.getContext("2d", { willReadFrequently: true });
  let previousAverage = null;
  let stableSamples = 0;
  const startedAt = performance.now();

  while (performance.now() - startedAt < 1800) {
    drawVideoCover(sampleContext, video, sampleCanvas.width, sampleCanvas.height);
    const pixels = sampleContext.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
    const average = [0, 0, 0];

    for (let i = 0; i < pixels.length; i += 4) {
      average[0] += pixels[i];
      average[1] += pixels[i + 1];
      average[2] += pixels[i + 2];
    }
    average[0] /= pixels.length / 4;
    average[1] /= pixels.length / 4;
    average[2] /= pixels.length / 4;

    if (previousAverage && Math.max(
      Math.abs(average[0] - previousAverage[0]),
      Math.abs(average[1] - previousAverage[1]),
      Math.abs(average[2] - previousAverage[2])
    ) <= 1.5) {
      stableSamples++;
      if (stableSamples >= 3) return true;
    } else {
      stableSamples = 0;
    }

    previousAverage = average;
    await new Promise(resolve => setTimeout(resolve, 120));
  }

  console.info("La exposición no llegó a estabilizarse del todo; se captura la mejor muestra disponible");
  return false;
}

async function stabilizeCameraCapture() {
  const track = cameraStream?.getVideoTracks()[0];
  if (!track) return;

  // Espera a que la media RGB del encuadre deje de variar durante varias
  // muestras; hay un límite para no bloquear el inicio indefinidamente.
  await waitForCameraExposureToSettle();

  if (typeof track.getCapabilities !== "function" ||
      typeof track.getSettings !== "function" ||
      typeof track.applyConstraints !== "function") {
    console.info("La cámara no expone controles manuales de captura");
    return;
  }

  try {
    const capabilities = track.getCapabilities();
    const initialSettings = track.getSettings();
    const requests = LightCapture.getCameraStabilizationConstraints(
      capabilities,
      initialSettings
    );

    for (const constraint of requests) {
      try {
        await track.applyConstraints({ advanced: [constraint] });
      } catch (error) {
        // Un control puede estar anunciado y aun así no ser aplicable en
        // una combinación concreta de navegador, sistema y cámara.
        console.info("No se pudo fijar un ajuste de cámara:", error);
      }
    }

    const actual = track.getSettings();
    console.info("Ajustes efectivos de captura:", {
      exposureMode: actual.exposureMode || "no expuesto por el navegador",
      exposureTime: actual.exposureTime,
      iso: actual.iso,
      whiteBalanceMode: actual.whiteBalanceMode || "no expuesto por el navegador",
      colorTemperature: actual.colorTemperature
    });
  } catch (error) {
    console.info("Se mantiene el control automático de cámara:", error);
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

  if (workCanvas.width !== canvas.width || workCanvas.height !== canvas.height) {
    workCanvas.width = canvas.width;
    workCanvas.height = canvas.height;
  }

  drawVideoCover(workCtx, video, workCanvas.width, workCanvas.height);
  const image = workCtx.getImageData(0, 0, workCanvas.width, workCanvas.height);

  // El primer frame solo establece la referencia temporal. Comparar contra
  // el fondo inicial confundía cualquier cuerpo/objeto que entrara en escena
  // con una nueva fuente de luz.
  if (!previousFrameImageData ||
      previousFrameImageData.width !== image.width ||
      previousFrameImageData.height !== image.height) {
    previousFrameImageData = {
      width: image.width,
      height: image.height,
      data: new Uint8ClampedArray(image.data)
    };
    return;
  }

  const nextPreviousFrame = {
    width: image.width,
    height: image.height,
    data: new Uint8ClampedArray(image.data)
  };

  LightCapture.extractLightContributionFromPreviousFrame(
    image,
    previousFrameImageData,
    Number(sensitivityControl.value)
  );

  previousFrameImageData = nextPreviousFrame;

  if (!trailImageData ||
      trailImageData.width !== image.width ||
      trailImageData.height !== image.height) {
    trailImageData = trailCtx.createImageData(image.width, image.height);
  }
  if (!trailAccumulator ||
      trailAccumulator.width !== image.width ||
      trailAccumulator.height !== image.height) {
    trailAccumulator = LightCapture.createLightAccumulator(image.width, image.height);
  }
  LightCapture.addLightSamples(trailAccumulator, image);
  const renderedTrail = LightCapture.renderLightAccumulator(trailAccumulator);
  // putImageData exige un ImageData nativo; copiamos el buffer renderizado
  // en el lienzo ImageData ya creado para mantener compatibilidad de Canvas.
  trailImageData.data.set(renderedTrail.data);
  trailCtx.putImageData(trailImageData, 0, 0);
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

  // La traza se suma a la imagen viva: source-over taparía la textura
  // de Iván y del escenario en cada píxel iluminado.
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

let recordingPreparationId = 0;
let recordingPreparationTimer = null;
let recordingPreparationResolve = null;
let isPreparingRecording = false;

function cancelRecordingPreparation() {
  recordingPreparationId++;
  if (recordingPreparationTimer !== null) {
    clearInterval(recordingPreparationTimer);
    recordingPreparationTimer = null;
  }
  if (recordingPreparationResolve) {
    const resolve = recordingPreparationResolve;
    recordingPreparationResolve = null;
    resolve(false);
  }
  if (isPreparingRecording) {
    isPreparingRecording = false;
    recordButton.disabled = false;
    recordingStatus.textContent = cameraStream ? "CAMARA ACTIVA" : "PREPARADO";
  }
}

function waitForTimer(seconds, preparationId) {
  return new Promise(resolve => {
    if (seconds <= 0) {
      resolve(preparationId === recordingPreparationId && !!cameraStream);
      return;
    }
    let settled = false;
    const finish = result => {
      if (settled) return;
      settled = true;
      recordingPreparationResolve = null;
      if (recordingPreparationTimer !== null) {
        clearInterval(recordingPreparationTimer);
        recordingPreparationTimer = null;
      }
      resolve(result);
    };
    recordingPreparationResolve = finish;
    let remaining = seconds;
    showMessage("Comenzamos en " + remaining);
    recordingPreparationTimer = setInterval(() => {
      if (preparationId !== recordingPreparationId || !cameraStream) {
        finish(false);
        return;
      }
      remaining--;
      if (remaining > 0) {
        showMessage("Comenzamos en " + remaining);
      } else {
        finish(true);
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
  if (isRecording || isPreparingRecording) return;

  isPreparingRecording = true;
  recordButton.disabled = true;
  const preparationId = ++recordingPreparationId;
  const seconds = Number(timerControl.value);
  const timerCompleted = await waitForTimer(seconds, preparationId);

  if (!timerCompleted || preparationId !== recordingPreparationId || !cameraStream) {
    isPreparingRecording = false;
    recordButton.disabled = false;
    return;
  }

  isPreparingRecording = false;
  clearTrails();
  captureFirstFrame();
  recordedChunks = [];

  try {
    const format = getVideoFormat();
    recordingCanvasStream = recordingCanvas.captureStream(20);
    const options = format ? { mimeType: format } : {};
    recorder = new MediaRecorder(recordingCanvasStream, options);

    recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) recordedChunks.push(event.data);
    };
    recorder.onstop = saveRecording;
    recorder.start(1000);
    isRecording = true;
    stopButton.disabled = false;
    recordingStatus.textContent = "GRABANDO";
    showMessage("Grabación iniciada");
  } catch (error) {
    console.error(error);
    if (recordingCanvasStream) {
      recordingCanvasStream.getTracks().forEach(track => track.stop());
      recordingCanvasStream = null;
    }
    recorder = null;
    isRecording = false;
    recordButton.disabled = false;
    stopButton.disabled = true;
    recordingStatus.textContent = cameraStream ? "CAMARA ACTIVA" : "PREPARADO";
    showMessage("No se pudo iniciar la grabación");
  }
}

// =========================================
// DETENER GRABACION
// =========================================

function stopRecording() {
  if (isPreparingRecording) {
    cancelRecordingPreparation();
    showMessage("Temporizador cancelado");
    return;
  }
  if (!isRecording || !recorder) return;

  isRecording = false;
  recordButton.disabled = true;
  stopButton.disabled = true;
  recordingStatus.textContent = "FINALIZANDO";

  // MediaRecorder emite dataavailable final antes de stop. Sus tracks se
  // liberan en saveRecording, después de haber recibido ese último bloque.
  if (recorder.state !== "inactive") {
    try {
      recorder.stop();
    } catch (error) {
      console.error("No se pudo finalizar MediaRecorder:", error);
      if (recordingCanvasStream) recordingCanvasStream.getTracks().forEach(track => track.stop());
      recordingCanvasStream = null;
      recorder = null;
      recordButton.disabled = false;
      recordingStatus.textContent = cameraStream ? "CAMARA ACTIVA" : "PREPARADO";
    }
  } else {
    saveRecording();
  }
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

  if (recordingCanvasStream) {
    recordingCanvasStream.getTracks().forEach(track => track.stop());
    recordingCanvasStream = null;
  }
  recorder = null;
  recordButton.disabled = false;
  stopButton.disabled = true;
  recordingStatus.textContent = cameraStream ? "CAMARA ACTIVA" : "PREPARADO";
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

  // La luz se añade al fondo inicial sin sustituir sus detalles.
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


// Al abandonar la página o ponerla en segundo plano de forma definitiva,
// no dejamos temporizadores ni cámaras capturando sin control.
window.addEventListener("pagehide", () => {
  cancelRecordingPreparation();
  if (isRecording) stopRecording();
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  if (recordingCanvasStream) {
    recordingCanvasStream.getTracks().forEach(track => track.stop());
    recordingCanvasStream = null;
  }
});
