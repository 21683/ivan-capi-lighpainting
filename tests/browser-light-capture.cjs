"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require("playwright");

(async () => {
  for (const [engineName, engine] of [["Chromium", chromium], ["WebKit", webkit]]) {
    const browser = await engine.launch({ headless: true });
    try {
      const page = await browser.newPage();
      await page.setContent("<canvas id='trace'></canvas>");
      await page.addScriptTag({
        path: path.resolve(__dirname, "../light-capture.js")
      });

      const result = await page.evaluate(() => {
        const makeImage = (values, width) =>
          new ImageData(new Uint8ClampedArray(values), width);

        const baseline = makeImage([
          220, 210, 200, 255,
          40, 50, 60, 255,
          10, 10, 10, 255
        ], 3);
        const frame = makeImage([
          220, 210, 200, 255,
          180, 90, 70, 255,
          250, 20, 12, 255
        ], 3);

        const detected = LightCapture.extractNewLight(frame, baseline, 50);
        const accumulated = makeImage(new Array(12).fill(0), 3);
        LightCapture.accumulateLight(accumulated, frame);

        const canvas = document.getElementById("trace");
        canvas.width = 3;
        canvas.height = 1;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.putImageData(accumulated, 0, 0);
        const roundTrip = context.getImageData(0, 0, 3, 1);

        return {
          eligible: detected.eligiblePixels,
          pixels: Array.from(roundTrip.data),
          crop: LightCapture.getCoverCrop(1920, 1080, 750, 1382)
        };
      });

      assert.equal(result.eligible, 2, engineName + ": número de muestras nuevas");
      assert.deepEqual(result.pixels, [
        0, 0, 0, 0,
        140, 40, 10, 255,
        240, 10, 2, 255
      ], engineName + ": RGB exacto tras Canvas");
      assert.ok(result.crop.sx > 660 && result.crop.sx < 675,
        engineName + ": recorte cover vertical");
      console.log(engineName + ": captura RGB, acumulación y Canvas OK");
    } finally {
      await browser.close();
    }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
