import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const app = readFileSync("app.js", "utf8");
const html = readFileSync("index.html", "utf8");
const css = readFileSync("styles.css", "utf8");
const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const sw = readFileSync("service-worker.js", "utf8");
const e2e = readFileSync("tests/e2e/app.spec.js", "utf8");

const requiredIds = ["camera", "lightCanvas", "cameraButton", "settingsPanel"];
for (const id of requiredIds) {
  assert.ok(html.includes('id="' + id + '"'), "Falta el elemento #" + id + " en index.html");
}
assert.ok(html.includes('rel="manifest"'), "La página no enlaza el manifiesto PWA");
assert.ok(html.includes("apple-touch-icon"), "Falta la referencia al icono de iOS");
assert.ok(existsSync("styles.css"), "Falta styles.css");
assert.ok(existsSync("service-worker.js"), "Falta service-worker.js");
assert.ok(manifest.name && manifest.start_url && manifest.display, "El manifiesto PWA carece de campos esenciales");
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, "El manifiesto no declara iconos");
assert.ok(app.includes("navigator.mediaDevices?.getUserMedia"), "No se detecta la disponibilidad de cámara");
assert.ok(app.includes('typeof MediaRecorder.isTypeSupported !== "function"'), "Falta la protección de compatibilidad MIME");
assert.ok(app.includes("function isAppleMobilePlatform()"), "Falta la detección de iOS/iPadOS");
assert.ok(app.includes('if (!window.MediaRecorder || typeof MediaRecorder.isTypeSupported !== "function") return "";'), "Si no se puede consultar el MIME, debe usarse el formato predeterminado del navegador");
assert.ok(app.includes('const formats = requiresMp4\n    ? ["video/mp4"]\n    : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];'), "iOS solicita MP4 y Android prioriza WebM");
assert.ok(app.includes("const chunkMimeType = recordedChunks.find(chunk => chunk?.type)?.type;"), "Falta el fallback MIME de fragmentos");
assert.ok(app.includes("if (isAppleMobilePlatform() && !actualMimeType.toLowerCase().startsWith(\"video/mp4\"))"), "iOS debe rechazar fragmentos que no sean MP4");
assert.ok(app.includes("expectedMimeType.split(\";\")[0].toLowerCase() !== chunkMimeType.split(\";\")[0].toLowerCase()"), "Debe rechazarse la discrepancia de contenedor entre recorder y fragmentos");
assert.ok(app.includes("const baselineCanvas = document.createElement(\"canvas\");"), "Falta la referencia inmutable de la primera escena");
assert.ok(app.includes("baselineCtx.drawImage(firstFrame, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);"), "La referencia de análisis debe derivarse de la primera fotografía");
assert.ok(app.includes("const baseline = baselineCtx.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);"), "El detector no consulta la referencia inicial");
assert.ok(app.includes("changedFromInitial"), "El detector no exige un cambio respecto a la escena inicial");
assert.ok(app.includes("|| changedFromInitial;"), "La luz nueva debe seguir activa aunque permanezca quieta y no cambie respecto al fotograma anterior");
assert.ok(app.includes("function isEligibleLightPixel("), "Falta el clasificador real por píxel");
assert.ok(app.includes("if (isEligibleLightPixel(r, g, b, pr, pg, pb, br, bg, bb, brightnessThreshold, deltaThreshold)) active[p] = 1;"), "El detector no usa el clasificador cubierto por pruebas");
assert.ok(app.includes("function shouldReplaceAccumulatedPixel("), "Falta la regla pura de sustitución RGB");
assert.ok(app.includes("return Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b);"), "La acumulación debe conservar muestras RGB reales y finitas");
assert.ok(app.includes("if (shouldReplaceAccumulatedPixel(dst[i], dst[i + 1], dst[i + 2])) {"), "La acumulación real no usa la regla RGB cubierta por pruebas");



const drawFrame = app.match(/function drawRecordingFrame\(currentFrame = video\) \{[\s\S]*?\n\}/)?.[0];
assert.ok(drawFrame, "No se encuentra drawRecordingFrame(currentFrame)");
assert.ok(drawFrame.includes("drawVideoCover(recordingCtx, recordingCanvas.width, recordingCanvas.height, currentFrame)"), "El vídeo del proceso debe mostrar el fotograma actual de cámara");
assert.ok(drawFrame.includes("trailCanvas"), "El vídeo del proceso debe incluir la capa persistente de luz");
assert.ok(drawFrame.includes("currentFrame"), "El vídeo del proceso debe usar el fotograma actual, sin acumular posiciones anteriores del artista");
assert.ok(app.includes("function createFinalPhoto()"), "Falta la composición independiente de la fotografía final");
const finalPhoto = app.slice(app.indexOf("function createFinalPhoto()"), app.indexOf("function createFinalPhoto()") + 1800);
assert.ok(finalPhoto.includes("firstFrame"), "La fotografía final debe conservar el fondo inicial fijo");
assert.ok(finalPhoto.includes("trailCanvas"), "La fotografía final debe incorporar la capa de luz acumulada");
assert.ok(e2e.includes("el vídeo muestra a Iván en el fotograma actual"), "Falta la prueba de Iván visible en el vídeo de proceso");
assert.ok(e2e.includes("el movimiento de Iván no deja fantasmas"), "Falta la prueba de ausencia de fantasmas del artista");
assert.ok(/const CACHE_NAME\s*=/.test(sw), "No se encuentra la versión de caché del service worker");

console.log("Smoke checks completados: estructura PWA, manifiesto, referencias, cámara/grabación y composición del vídeo.");

assert.ok(app.includes("async function finishRecording() {"), "Falta el cierre asíncrono de la grabación");
assert.ok(app.includes("} finally {\n    isFinalizing = false;"), "El estado FINALIZANDO debe liberarse incluso si falla la exportación de la foto");
assert.ok(app.includes("No se pudo detener MediaRecorder:"), "Falta la recuperación si MediaRecorder falla al detenerse");
assert.ok(app.includes("function handleRecorderError(event)"), "Falta el manejador de errores de MediaRecorder");
assert.ok(e2e.includes("un error de MediaRecorder solicita cierre ordenado"), "Falta la prueba de recuperación ante error de MediaRecorder");

assert.ok(app.includes('else finishRecording();'), "MediaRecorder inactivo debe finalizar sin esperar otro evento stop");

assert.ok(app.includes("function getAnalysisInterval()"), "Falta el muestreo adaptativo de las trazas");
assert.ok(app.includes("timestamp - lastAnalysisTime >= getAnalysisInterval()"), "El detector no usa el intervalo adaptativo");
assert.ok(e2e.includes("la velocidad de traza ajusta el muestreo"), "Falta la prueba de frecuencia adaptativa");
assert.ok(app.includes("function detectAndPaintAllLight(timestamp)"), "Falta el detector Canvas");
assert.ok(app.includes("isEligibleLightPixel(r, g, b, pr, pg, pb, br, bg, bb, brightnessThreshold, deltaThreshold)"), "El detector debe usar el clasificador probado");
assert.ok(app.includes("if (neighbours >= 1 || brightness >= 238)"), "La regla espacial de exclusión de píxeles aislados ha cambiado inesperadamente");
assert.ok(e2e.includes("el detector Canvas real acumula una luz que aparece, se mueve, se detiene y se apaga"), "Falta la secuencia completa del detector Canvas");
assert.ok(e2e.includes("el detector Canvas real rechaza ruido aislado débil y conserva un punto intenso"), "Falta la prueba de ruido aislado");
assert.ok(e2e.includes("desplazamiento rápido sin inventar el trayecto intermedio"), "Falta la prueba de movimiento rápido muestreado");
assert.ok(e2e.includes("conserva el gradiente RGB y el grosor"), "Falta la prueba de conservación del gradiente RGB y el grosor de traza");

assert.ok(html.includes('id="galleryButton"'), "Falta el acceso directo a la galería");
assert.ok(app.includes("function createGalleryDialog()"), "Falta la interfaz de la galería interna");
assert.ok(app.includes("function openGallery()"), "Falta la apertura de la galería");
assert.ok(app.includes("function openGalleryDatabase()"), "Falta el almacenamiento IndexedDB de la galería");
assert.ok(app.includes("function blobToArrayBuffer(blob)"), "Falta la serialización interoperable para IndexedDB/WebKit");
assert.ok(app.includes("async function saveGalleryItems(items)"), "Falta el guardado persistente de los archivos");
assert.ok(app.includes("async function readGalleryItems()"), "Falta la recuperación de archivos guardados");
assert.ok(app.includes("function updateSaveDialogOptions()"), "El diálogo debe mostrar solo las opciones de archivos disponibles");
const saveHandler = app.match(/async function handleSaveChoice\(choice\) \{[\s\S]*?\n\}/)?.[0] || "";
assert.ok(saveHandler.indexOf("items.forEach(item => downloadFile(item.blob, item.name));") >= 0, "Falta iniciar las descargas al elegir guardar");
assert.ok(saveHandler.indexOf("items.forEach(item => downloadFile(item.blob, item.name));") < saveHandler.indexOf("await saveGalleryItems(items)"), "Las descargas deben iniciarse dentro del gesto del usuario, antes de esperar IndexedDB");
assert.ok(sw.includes("ivan-capi-lightpainting-v14"), "La caché PWA no incluye la versión actual de la apertura animada");
assert.ok(e2e.includes("la galería interna conserva foto y vídeo"), "Falta la prueba de persistencia de la galería");
assert.ok(e2e.includes("inicia las descargas durante el gesto de guardar"), "Falta la prueba de activación del usuario para descargas");
assert.ok(e2e.includes("si el vídeo no es compatible con iOS"), "Falta la prueba de recuperación de fotografía si falla el vídeo iOS");
assert.ok(e2e.includes("si falla IndexedDB, mantiene la descarga"), "Falta la prueba de fallback de almacenamiento");

assert.ok(app.includes("if (galleryButton) galleryButton.disabled = recording || isFinalizing;"), "La galería debe quedar desactivada durante la captura y la finalización");
assert.ok(e2e.includes("la galería no tapa la captura"), "Falta la prueba de que el acceso a galería no interfiere con la captura");

assert.ok(app.includes('document.createElement(item.kind === "photo" ? "img" : "video")'), "La galería debe mostrar vista previa de fotos y vídeos");
assert.ok(e2e.includes("galleryItems img.gallery-thumbnail"), "Falta la prueba de vista previa de fotografía");
assert.ok(e2e.includes("galleryItems video.gallery-thumbnail"), "Falta la prueba de vista previa de vídeo");

assert.ok(app.includes("if (!items.length) {"), "No debe confirmarse un guardado sin archivos disponibles");
assert.ok(e2e.includes("no confirma un guardado si no existe ningún archivo disponible"), "Falta la prueba del estado sin archivos para guardar");

assert.ok(!css.includes("\\n\n/* Apertura de marca"), "La hoja de estilos no debe contener escapes literales antes de la apertura de marca");
