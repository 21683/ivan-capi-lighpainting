"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { getCameraStabilizationConstraints } = require("../light-capture.js");

test("freezes exposure at the camera's current values when manual mode is supported", () => {
  const result = getCameraStabilizationConstraints({
    exposureMode: ["continuous", "manual"],
    iso: { min: 50, max: 1600 },
    whiteBalanceMode: ["continuous"]
  }, { exposureTime: 8000, iso: 400 });
  assert.deepEqual(result, [{ exposureMode: "manual", exposureTime: 8000, iso: 400 }]);
});

test("freezes white balance at the current temperature only when supported", () => {
  const result = getCameraStabilizationConstraints({
    exposureMode: ["continuous"],
    whiteBalanceMode: ["continuous", "manual"],
    colorTemperature: { min: 2800, max: 7000 }
  }, { colorTemperature: 4600 });
  assert.deepEqual(result, [{ whiteBalanceMode: "manual", colorTemperature: 4600 }]);
});

test("does not invent manual camera settings when capabilities or current values are missing", () => {
  assert.deepEqual(getCameraStabilizationConstraints({}, {}), []);
  assert.deepEqual(getCameraStabilizationConstraints({
    exposureMode: ["manual"],
    whiteBalanceMode: ["manual"]
  }, {}), []);
});
