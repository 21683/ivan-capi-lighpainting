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
  assert.equal(frame.data[3], 255);
  assert.equal(frame.data[7], 255);
  assert.equal(result.eligiblePixels, 2);
});

test("no altera la intensidad RGB al decidir la transparencia", () => {
  const frame = image([[112, 71, 33, 255], [250, 245, 240, 255]]);
  applyThreshold(frame, 90);
  assert.deepEqual(Array.from(frame.data), [112, 71, 33, 255, 250, 245, 240, 255]);
});

test("rechaza muestras por debajo del umbral sin fabricar píxeles", () => {
  const frame = image([[89, 20, 10, 255], [0, 0, 0, 255], [90, 2, 1, 255]]);
  const result = applyThreshold(frame, 90);
  assert.deepEqual(
    [frame.data[3], frame.data[7], frame.data[11]],
    [0, 0, 255]
  );
  assert.equal(result.eligiblePixels, 1);
});

test("conserva el color de trazas finas y de varios colores en la misma muestra", () => {
  const frame = image([
    [255, 255, 255, 255],
    [255, 34, 8, 255],
    [14, 86, 255, 255],
    [201, 88, 16, 255]
  ]);
  applyThreshold(frame, 90);
  assert.deepEqual(
    Array.from(frame.data),
    [255, 255, 255, 255, 255, 34, 8, 255, 14, 86, 255, 255, 201, 88, 16, 255]
  );
});

test("acepta límites de sensibilidad y valida la entrada", () => {
  const frame = image([[0, 0, 0, 255], [255, 0, 0, 255]]);
  assert.equal(applyThreshold(frame, 0).eligiblePixels, 2);
  assert.throws(() => applyThreshold(null, 90), TypeError);
});
