"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { applyThreshold } = require("../light-capture.js");

function image(pixels) {
  return { data: new Uint8ClampedArray(pixels.flat()) };
}

test("conserva exactamente el RGB de cada muestra luminosa", () => {
  const frame = image([[241, 93, 18, 255], [24, 180, 230, 255]]);
  const before = Array.from(frame.data);
  const result = applyThreshold(frame, 90);
  assert.deepEqual(Array.from(frame.data.slice(0, 3)), before.slice(0, 3));
  assert.deepEqual(Array.from(frame.data.slice(4, 7)), before.slice(4, 7));
  assert.ok(frame.data[3] > 0);
  assert.ok(frame.data[7] > 0);
  assert.equal(result.eligiblePixels, 2);
});

test("conserva las gradaciones originales en RGB sin atenuarlas con alfa", () => {
  const frame = image([
    [112, 71, 33, 255],
    [180, 90, 40, 255],
    [250, 245, 240, 255]
  ]);
  applyThreshold(frame, 90);
  assert.deepEqual(Array.from(frame.data.filter((_, i) => i % 4 !== 3)), [
    112, 71, 33, 180, 90, 40, 250, 245, 240
  ]);
  assert.deepEqual([frame.data[3], frame.data[7], frame.data[11]], [255, 255, 255]);
  assert.deepEqual(
    [Math.max(frame.data[0], frame.data[1], frame.data[2]),
      Math.max(frame.data[4], frame.data[5], frame.data[6]),
      Math.max(frame.data[8], frame.data[9], frame.data[10])],
    [112, 180, 250]
  );
});

test("rechaza muestras por debajo o iguales al umbral sin fabricar píxeles", () => {
  const frame = image([[89, 20, 10, 255], [0, 0, 0, 255], [90, 2, 1, 255]]);
  const result = applyThreshold(frame, 90);
  assert.deepEqual(
    [frame.data[3], frame.data[7], frame.data[11]],
    [0, 0, 0]
  );
  assert.equal(result.eligiblePixels, 0);
});

test("conserva color de trazas finas y de varios colores", () => {
  const frame = image([
    [255, 255, 255, 255],
    [255, 34, 8, 255],
    [14, 86, 255, 255],
    [201, 88, 16, 255]
  ]);
  applyThreshold(frame, 90);
  assert.deepEqual(
    Array.from(frame.data).filter((_, i) => i % 4 !== 3),
    [255, 255, 255, 255, 34, 8, 14, 86, 255, 201, 88, 16]
  );
  assert.ok([3, 7, 11, 15].every(i => frame.data[i] > 0));
});

test("sensibilidad extrema y entrada inválida", () => {
  const frame = image([[0, 0, 0, 255], [255, 0, 0, 255]]);
  assert.equal(applyThreshold(frame, 0).eligiblePixels, 1);
  assert.equal(frame.data[7], 255);
  assert.throws(() => applyThreshold(null, 90), TypeError);
});


test("la máscara de reemplazo marca solo las muestras luminosas", () => {
  const frame = image([
    [89, 20, 10, 255],
    [180, 90, 40, 255],
    [250, 245, 240, 255]
  ]);
  const mask = image([
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ]);
  applyThreshold(frame, 90, mask);
  assert.deepEqual(
    [mask.data[3], mask.data[7], mask.data[11]],
    [0, 255, 255]
  );
  assert.deepEqual(
    Array.from(frame.data.slice(4, 7)),
    [180, 90, 40]
  );
});

test("rechaza máscaras con dimensiones distintas", () => {
  const frame = image([[180, 90, 40, 255]]);
  const mask = image([[0, 0, 0, 0], [0, 0, 0, 0]]);
  assert.throws(() => applyThreshold(frame, 90, mask), TypeError);
});


test("conserva la geometría, los colores y las gradaciones de una traza curva", () => {
  const width = 7;
  const height = 7;
  const pixels = Array(width * height).fill(null).map(() => [0, 0, 0, 255]);
  const samples = [
    [1, 5, [255, 24, 12, 255]],
    [2, 4, [240, 40, 18, 255]],
    [3, 3, [190, 55, 80, 255]],
    [4, 2, [80, 90, 245, 255]],
    [5, 2, [35, 75, 220, 255]]
  ];
  for (const [x, y, rgba] of samples) pixels[y * width + x] = rgba;
  const baseline = image(Array(width * height).fill(null).map(() => [0, 0, 0, 255]));
  const frame = image(pixels);
  require("../light-capture.js").extractNewLight(frame, baseline, 90);
  const accepted = [];
  for (let i = 0; i < frame.data.length; i += 4) {
    if (frame.data[i + 3] > 0) accepted.push(i / 4);
  }
  assert.deepEqual(accepted, samples.map(([x, y]) => y * width + x).sort((a, b) => a - b));
  for (const [x, y, rgba] of samples) {
    const offset = (y * width + x) * 4;
    assert.deepEqual(Array.from(frame.data.slice(offset, offset + 3)), rgba.slice(0, 3));
    assert.ok(frame.data[offset + 3] > 0);
  }
  assert.equal(frame.data[(3 * width + 3) * 4 + 3], 255);
  assert.equal(frame.data[(5 * width + 1) * 4 + 3], 255);
});


test("el recorte de cámara coincide con object-fit cover en formato vertical", () => {
  const { getCoverCrop } = require("../light-capture.js");
  const crop = getCoverCrop(1920, 1080, 750, 1382);
  assert.equal(crop.sh, 1080);
  assert.ok(crop.sw < 600 && crop.sw > 580);
  assert.ok(crop.sx > 650 && crop.sx < 670);
});

test("el recorte de cámara coincide con object-fit cover en formato horizontal", () => {
  const { getCoverCrop } = require("../light-capture.js");
  const crop = getCoverCrop(1080, 1920, 1280, 720);
  assert.equal(crop.sw, 1080);
  assert.ok(crop.sh < 620 && crop.sh > 600);
  assert.ok(crop.sy > 650 && crop.sy < 660);
});

test("rechaza dimensiones inválidas para el recorte de cámara", () => {
  const { getCoverCrop } = require("../light-capture.js");
  assert.throws(() => getCoverCrop(0, 1080, 750, 1382), TypeError);
});


test("la sensibilidad convierte el control heredado en un umbral de aportación útil", () => {
  const { getContributionThreshold } = require("../light-capture.js");
  assert.equal(getContributionThreshold(10), 18);
  assert.equal(getContributionThreshold(90), 13);
  assert.equal(getContributionThreshold(250), 2);
});

test("captura gradaciones suaves por encima del umbral sin alterar sus RGB", () => {
  const { extractNewLight } = require("../light-capture.js");
  const baseline = image([[30, 30, 30, 255], [30, 30, 30, 255], [30, 30, 30, 255]]);
  const frame = image([[42, 34, 31, 255], [46, 36, 32, 255], [60, 42, 35, 255]]);
  const result = extractNewLight(frame, baseline, 90);
  assert.equal(result.eligiblePixels, 2);
  assert.deepEqual(Array.from(frame.data), [
    0, 0, 0, 0,
    16, 6, 2, 255,
    30, 12, 5, 255
  ]);
});
test("no registra como luz nueva los píxeles brillantes que ya estaban en el fondo", () => {
  const baseline = image([[220, 210, 200, 255], [30, 30, 30, 255]]);
  const frame = image([[220, 210, 200, 255], [30, 30, 30, 255]]);
  const result = require("../light-capture.js").extractNewLight(frame, baseline, 10);
  assert.equal(result.eligiblePixels, 0);
  assert.deepEqual(Array.from(frame.data), [0, 0, 0, 0, 0, 0, 0, 0]);
});

test("registra únicamente la aportación RGB nueva sobre el fondo", () => {
  const baseline = image([[40, 50, 60, 255], [100, 80, 60, 255]]);
  const frame = image([[180, 90, 70, 255], [90, 170, 80, 255]]);
  const result = require("../light-capture.js").extractNewLight(frame, baseline, 50);
  assert.equal(result.eligiblePixels, 2);
  assert.deepEqual(Array.from(frame.data), [140, 40, 10, 255, 0, 90, 20, 255]);
});

test("no convierte una disminución de un canal en luz de color inventada", () => {
  const baseline = image([[100, 100, 100, 255]]);
  const frame = image([[150, 80, 120, 255]]);
  require("../light-capture.js").extractNewLight(frame, baseline, 20);
  assert.deepEqual(Array.from(frame.data), [50, 0, 20, 255]);
});

test("ignora cambios por debajo del umbral de contribución y valida dimensiones", () => {
  const baseline = image([[10, 10, 10, 255]]);
  const frame = image([[27, 25, 20, 255]]);
  const result = require("../light-capture.js").extractNewLight(frame, baseline, 20);
  assert.equal(result.eligiblePixels, 0);
  assert.deepEqual(Array.from(frame.data), [0, 0, 0, 0]);
  assert.throws(() =>
    require("../light-capture.js").extractNewLight(frame, image([[0, 0, 0, 255], [0, 0, 0, 255]]), 10),
    TypeError
  );
});


test("acumula la muestra RGB exacta sin mezclarla ni aumentar su intensidad al repetirla", () => {
  const { accumulateLight } = require("../light-capture.js");
  const accumulated = image([[0, 0, 0, 0], [0, 0, 0, 0]]);
  const sample = image([[180, 30, 12, 255], [0, 0, 0, 0]]);
  accumulateLight(accumulated, sample);
  const once = Array.from(accumulated.data);
  accumulateLight(accumulated, sample);
  assert.deepEqual(Array.from(accumulated.data), once);
  assert.deepEqual(once, [180, 30, 12, 255, 0, 0, 0, 0]);
});

test("mantiene la traza anterior cuando la fuente se desplaza y añade la nueva", () => {
  const { accumulateLight } = require("../light-capture.js");
  const accumulated = image([[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  accumulateLight(accumulated, image([[240, 20, 10, 255], [0, 0, 0, 0], [0, 0, 0, 0]]));
  accumulateLight(accumulated, image([[0, 0, 0, 0], [20, 80, 240, 255], [0, 0, 0, 0]]));
  assert.deepEqual(Array.from(accumulated.data), [
    240, 20, 10, 255,
    20, 80, 240, 255,
    0, 0, 0, 0
  ]);
});

test("rechaza capas de acumulación con dimensiones distintas", () => {
  const { accumulateLight } = require("../light-capture.js");
  assert.throws(() => accumulateLight(image([[0, 0, 0, 0]]), image([[0, 0, 0, 0], [0, 0, 0, 0]])), TypeError);
});


test("un elemento brillante fijo no borra una traza ya acumulada", () => {
  const { extractNewLight, accumulateLight } = require("../light-capture.js");
  const baseline = image([[230, 220, 210, 255], [0, 0, 0, 255]]);
  const accumulated = image([[180, 30, 10, 255], [0, 0, 0, 0]]);
  const current = image([[230, 220, 210, 255], [0, 0, 0, 255]]);
  extractNewLight(current, baseline, 10);
  accumulateLight(accumulated, current);
  assert.deepEqual(Array.from(accumulated.data), [
    180, 30, 10, 255,
    0, 0, 0, 0
  ]);
});


function sizedImage(width, height, pixels) {
  const result = image(pixels);
  result.width = width;
  result.height = height;
  return result;
}

test("el detector temporal ignora un objeto oscuro que cruza delante de la cámara", () => {
  const { extractNewLightFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(3, 1, [
    [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255]
  ]);
  const current = sizedImage(3, 1, [
    [0, 0, 0, 255], [92, 68, 51, 255], [92, 68, 51, 255]
  ]);
  const result = extractNewLightFromPreviousFrame(current, previous, 90);
  assert.equal(result.eligiblePixels, 0);
  assert.deepEqual(Array.from(current.data), Array(12).fill(0));
});

test("ignora un elemento brillante que permanece fijo entre fotogramas", () => {
  const { extractNewLightFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(2, 1, [
    [240, 20, 10, 255], [0, 0, 0, 255]
  ]);
  const current = sizedImage(2, 1, [
    [240, 20, 10, 255], [0, 0, 0, 255]
  ]);
  const result = extractNewLightFromPreviousFrame(current, previous, 90);
  assert.equal(result.eligiblePixels, 0);
  assert.deepEqual(Array.from(current.data), Array(8).fill(0));
});

test("conserva RGB real de una traza coloreada fina que cambia entre fotogramas", () => {
  const { extractNewLightFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(3, 2, Array(6).fill(null).map(() => [10, 10, 10, 255]));
  const currentPixels = Array(6).fill(null).map(() => [10, 10, 10, 255]);
  currentPixels[1] = [255, 34, 8, 255];
  currentPixels[2] = [230, 48, 20, 255];
  const current = sizedImage(3, 2, currentPixels);
  const result = extractNewLightFromPreviousFrame(current, previous, 90);
  assert.equal(result.eligiblePixels, 2);
  assert.deepEqual(Array.from(current.data.slice(4, 8)), [255, 34, 8, 255]);
  assert.deepEqual(Array.from(current.data.slice(8, 12)), [230, 48, 20, 255]);
});

test("conserva destellos blancos muy intensos aunque sean píxeles aislados", () => {
  const { extractNewLightFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(3, 3, Array(9).fill(null).map(() => [0, 0, 0, 255]));
  const currentPixels = Array(9).fill(null).map(() => [0, 0, 0, 255]);
  currentPixels[4] = [250, 248, 245, 255];
  const current = sizedImage(3, 3, currentPixels);
  const result = extractNewLightFromPreviousFrame(current, previous, 90);
  assert.equal(result.eligiblePixels, 1);
  assert.deepEqual(Array.from(current.data.slice(16, 20)), [250, 248, 245, 255]);
});

test("el detector temporal rechaza cambios RGB que no superan el umbral de brillo", () => {
  const { extractNewLightFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(2, 1, [
    [10, 10, 10, 255], [10, 10, 10, 255]
  ]);
  const current = sizedImage(2, 1, [
    [80, 35, 20, 255], [100, 50, 20, 255]
  ]);
  const result = extractNewLightFromPreviousFrame(current, previous, 90);
  assert.equal(result.eligiblePixels, 0);
});


test("conserva una muestra cromática aislada de un solo píxel sin engrosarla ni descartarla", () => {
  const { extractNewLightFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(3, 3, Array(9).fill(null).map(() => [12, 12, 12, 255]));
  const currentPixels = Array(9).fill(null).map(() => [12, 12, 12, 255]);
  currentPixels[4] = [176, 38, 214, 255];
  const current = sizedImage(3, 3, currentPixels);
  const result = extractNewLightFromPreviousFrame(current, previous, 250);
  assert.equal(result.eligiblePixels, 1);
  assert.deepEqual(Array.from(current.data.slice(16, 20)), [176, 38, 214, 255]);
  assert.equal(current.data[0 + 3], 0);
});

test("conserva gradaciones RGB contiguas con sus valores individuales exactos", () => {
  const { extractNewLightFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(4, 1, Array(4).fill(null).map(() => [8, 8, 8, 255]));
  const current = sizedImage(4, 1, [
    [150, 28, 12, 255],
    [172, 42, 24, 255],
    [198, 66, 48, 255],
    [224, 92, 76, 255]
  ]);
  const result = extractNewLightFromPreviousFrame(current, previous, 250);
  assert.equal(result.eligiblePixels, 4);
  assert.deepEqual(Array.from(current.data), [
    150, 28, 12, 255,
    172, 42, 24, 255,
    198, 66, 48, 255,
    224, 92, 76, 255
  ]);
});


test("el acumulador lineal conserva muestras coincidentes de canales distintos", () => {
  const { createLightAccumulator, addLightSamples, renderLightAccumulator } = require("../light-capture.js");
  const accumulator = createLightAccumulator(1, 1);
  addLightSamples(accumulator, image([[200, 0, 0, 255]]));
  addLightSamples(accumulator, image([[0, 0, 200, 255]]));
  const rendered = renderLightAccumulator(accumulator);
  assert.ok(accumulator.red[0] > 0);
  assert.ok(accumulator.blue[0] > 0);
  assert.deepEqual(Array.from(rendered.data), [200, 0, 200, 255]);
});

test("el acumulador conserva energía superpuesta por encima del rango visible de 8 bits", () => {
  const { createLightAccumulator, addLightSamples, renderLightAccumulator } = require("../light-capture.js");
  const accumulator = createLightAccumulator(1, 1);
  const sample = image([[200, 40, 20, 255]]);
  addLightSamples(accumulator, sample);
  const once = renderLightAccumulator(accumulator);
  addLightSamples(accumulator, sample);
  const twice = renderLightAccumulator(accumulator);
  assert.deepEqual(Array.from(once.data), [200, 40, 20, 255]);
  assert.ok(accumulator.red[0] > 1, "la energía roja no debe perderse al saturar la salida");
  assert.ok(twice.data[0] > once.data[0]);
  assert.deepEqual(Array.from(sample.data), [200, 40, 20, 255],
    "la muestra original no debe modificarse");
});

test("el acumulador rechaza muestras con dimensiones incompatibles", () => {
  const { createLightAccumulator, addLightSamples } = require("../light-capture.js");
  const accumulator = createLightAccumulator(2, 1);
  assert.throws(() => addLightSamples(accumulator, image([[255, 0, 0, 255]])), TypeError);
  assert.throws(() => createLightAccumulator(0, 1), TypeError);
});


test("el detector nuevo acumula solo la aportación positiva en RGB lineal", () => {
  const { extractLightContributionFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(3, 1, [
    [80, 70, 60, 255],
    [100, 100, 100, 255],
    [10, 10, 10, 255]
  ]);
  const current = sizedImage(3, 1, [
    [180, 90, 70, 255],
    [100, 100, 100, 255],
    [250, 248, 245, 255]
  ]);
  const result = extractLightContributionFromPreviousFrame(current, previous, 90);
  assert.equal(result.eligiblePixels, 2);
  assert.ok(current.data[0] > 0 && current.data[1] > 0 && current.data[2] > 0);
  assert.deepEqual(Array.from(current.data.slice(4, 8)), [0, 0, 0, 0]);
  assert.deepEqual(Array.from(current.data.slice(8, 12)), [250, 248, 245, 255]);
});

test("una bajada de canal no crea color negativo ni se suma como luz", () => {
  const { extractLightContributionFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(1, 1, [[100, 100, 100, 255]]);
  const current = sizedImage(1, 1, [[150, 80, 120, 255]]);
  const result = extractLightContributionFromPreviousFrame(current, previous, 90);
  assert.equal(result.eligiblePixels, 1);
  assert.ok(current.data[0] > 0);
  assert.equal(current.data[1], 0);
  assert.ok(current.data[2] > 0);
  assert.equal(current.data[3], 255);
});

test("el estimador de aportación no modifica el fotograma de referencia", () => {
  const { extractLightContributionFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(1, 1, [[30, 40, 50, 255]]);
  const original = Array.from(previous.data);
  const current = sizedImage(1, 1, [[180, 90, 70, 255]]);
  extractLightContributionFromPreviousFrame(current, previous, 90);
  assert.deepEqual(Array.from(previous.data), original);
});

test("el estimador rechaza fotogramas con dimensiones declaradas incompatibles", () => {
  const { extractLightContributionFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(2, 1, [[0, 0, 0, 255], [0, 0, 0, 255]]);
  const current = sizedImage(1, 2, [[255, 0, 0, 255], [0, 0, 0, 255]]);
  assert.throws(() => extractLightContributionFromPreviousFrame(current, previous, 90), TypeError);
});


test("el estimador conserva una aportación cromática tenue por debajo del antiguo umbral", () => {
  const { extractLightContributionFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(1, 1, [[20, 20, 20, 255]]);
  const current = sizedImage(1, 1, [[120, 82, 68, 255]]);
  const result = extractLightContributionFromPreviousFrame(current, previous, 90);
  assert.equal(result.brightnessThreshold, 105);
  assert.equal(result.eligiblePixels, 1);
  assert.ok(current.data[0] > 0 && current.data[1] > 0 && current.data[2] > 0);
});

test("el estimador lineal sigue ignorando objetos oscuros en movimiento", () => {
  const { extractLightContributionFromPreviousFrame } = require("../light-capture.js");
  const previous = sizedImage(1, 1, [[10, 10, 10, 255]]);
  const current = sizedImage(1, 1, [[92, 68, 51, 255]]);
  const result = extractLightContributionFromPreviousFrame(current, previous, 90);
  assert.equal(result.eligiblePixels, 0);
  assert.deepEqual(Array.from(current.data), [0, 0, 0, 0]);
});
