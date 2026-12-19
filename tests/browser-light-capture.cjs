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
        const softBaseline = makeImage([30, 30, 30, 255, 30, 30, 30, 255], 2);
        const softFrame = makeImage([42, 34, 31, 255, 46, 36, 32, 255], 2);
        const softDetected = LightCapture.extractNewLight(softFrame, softBaseline, 90);
        const accumulated = makeImage(new Array(12).fill(0), 3);
        LightCapture.accumulateLight(accumulated, frame);

        const previousTemporal = new ImageData(new Uint8ClampedArray([
          10, 10, 10, 255, 10, 10, 10, 255, 10, 10, 10, 255,
          10, 10, 10, 255, 10, 10, 10, 255, 10, 10, 10, 255
        ]), 3);
        const currentTemporal = new ImageData(new Uint8ClampedArray([
          10, 10, 10, 255, 255, 34, 8, 255, 230, 48, 20, 255,
          10, 10, 10, 255, 92, 68, 51, 255, 10, 10, 10, 255
        ]), 3);
        const temporalDetected = LightCapture.extractNewLightFromPreviousFrame(
          currentTemporal, previousTemporal, 90
        );
        const previousContribution = new ImageData(new Uint8ClampedArray([
          80, 70, 60, 255, 100, 100, 100, 255, 10, 10, 10, 255
        ]), 3);
        const currentContribution = new ImageData(new Uint8ClampedArray([
          180, 90, 70, 255, 100, 100, 100, 255, 250, 248, 245, 255
        ]), 3);
        const contributionDetected = LightCapture.extractLightContributionFromPreviousFrame(
          currentContribution, previousContribution, 90
        );
        const previousSingle = new ImageData(new Uint8ClampedArray([
          8, 8, 8, 255, 8, 8, 8, 255, 8, 8, 8, 255,
          8, 8, 8, 255, 8, 8, 8, 255, 8, 8, 8, 255,
          8, 8, 8, 255, 8, 8, 8, 255, 8, 8, 8, 255
        ]), 3);
        const currentSingle = new ImageData(new Uint8ClampedArray([
          8, 8, 8, 255, 8, 8, 8, 255, 8, 8, 8, 255,
          8, 8, 8, 255, 176, 38, 214, 255, 8, 8, 8, 255,
          8, 8, 8, 255, 8, 8, 8, 255, 8, 8, 8, 255
        ]), 3);
        const singleDetected = LightCapture.extractNewLightFromPreviousFrame(
          currentSingle, previousSingle, 250
        );

        const compositeCanvas = document.createElement("canvas");
        compositeCanvas.width = 1;
        compositeCanvas.height = 1;
        const compositeContext = compositeCanvas.getContext("2d", { willReadFrequently: true });
        compositeContext.fillStyle = "rgb(24, 24, 24)";
        compositeContext.fillRect(0, 0, 1, 1);
        const sampleCanvas = document.createElement("canvas");
        sampleCanvas.width = 1;
        sampleCanvas.height = 1;
        const sampleContext = sampleCanvas.getContext("2d");
        sampleContext.putImageData(new ImageData(new Uint8ClampedArray([176, 38, 214, 255]), 1), 0, 0);
        compositeContext.globalCompositeOperation = "source-over";
        compositeContext.drawImage(sampleCanvas, 0, 0);
        const composedRGB = Array.from(compositeContext.getImageData(0, 0, 1, 1).data);

        const overlapAccumulator = LightCapture.createLightAccumulator(1, 1);
        LightCapture.addLightSamples(overlapAccumulator,
          new ImageData(new Uint8ClampedArray([200, 0, 0, 255]), 1));
        LightCapture.addLightSamples(overlapAccumulator,
          new ImageData(new Uint8ClampedArray([0, 0, 200, 255]), 1));
        const overlapRendered = LightCapture.renderLightAccumulator(overlapAccumulator);
        const repeatedAccumulator = LightCapture.createLightAccumulator(1, 1);
        const repeatedSample = new ImageData(new Uint8ClampedArray([200, 40, 20, 255]), 1);
        LightCapture.addLightSamples(repeatedAccumulator, repeatedSample);
        const repeatedOnce = Array.from(LightCapture.renderLightAccumulator(repeatedAccumulator).data);
        LightCapture.addLightSamples(repeatedAccumulator, repeatedSample);
        const repeatedTwice = Array.from(LightCapture.renderLightAccumulator(repeatedAccumulator).data);
        const nativeCanvas = document.createElement("canvas");
        nativeCanvas.width = 1;
        nativeCanvas.height = 1;
        const nativeContext = nativeCanvas.getContext("2d", { willReadFrequently: true });
        const nativeImage = nativeContext.createImageData(1, 1);
        nativeImage.data.set(LightCapture.renderLightAccumulator(repeatedAccumulator).data);
        nativeContext.putImageData(nativeImage, 0, 0);
        const nativeRoundTrip = Array.from(nativeContext.getImageData(0, 0, 1, 1).data);

        const canvas = document.getElementById("trace");
        canvas.width = 3;
        canvas.height = 1;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.putImageData(accumulated, 0, 0);
        const roundTrip = context.getImageData(0, 0, 3, 1);

        return {
          eligible: detected.eligiblePixels,
          softEligible: softDetected.eligiblePixels,
          softPixels: Array.from(softFrame.data),
          pixels: Array.from(roundTrip.data),
          temporalEligible: temporalDetected.eligiblePixels,
          temporalPixels: Array.from(currentTemporal.data),
          contributionEligible: contributionDetected.eligiblePixels,
          contributionPixels: Array.from(currentContribution.data),
          singleEligible: singleDetected.eligiblePixels,
          singlePixel: Array.from(currentSingle.data.slice(16, 20)),
          composedRGB,
          overlapRGB: Array.from(overlapRendered.data),
          overlapEnergy: [overlapAccumulator.red[0], overlapAccumulator.blue[0]],
          repeatedOnce,
          repeatedTwice,
          nativeRoundTrip,
          repeatedEnergy: repeatedAccumulator.red[0],
          crop: LightCapture.getCoverCrop(1920, 1080, 750, 1382)
        };
      });

      assert.equal(result.eligible, 2, engineName + ": número de muestras nuevas");
      assert.equal(result.softEligible, 1, engineName + ": debe conservar el borde débil por encima del umbral");
      assert.deepEqual(result.softPixels, [0, 0, 0, 0, 16, 6, 2, 255],
        engineName + ": RGB exacto de una gradación suave");
      assert.deepEqual(result.pixels, [
        0, 0, 0, 0,
        140, 40, 10, 255,
        240, 10, 2, 255
      ], engineName + ": RGB exacto tras Canvas");
      assert.equal(result.temporalEligible, 2,
        engineName + ": detector temporal conserva la traza coloreada y filtra el objeto oscuro");
      assert.deepEqual(result.temporalPixels.slice(16, 20), [0, 0, 0, 0],
        engineName + ": objeto oscuro en movimiento no se acumula");
      assert.equal(result.contributionEligible, 2,
        engineName + ": detector lineal cuenta solo dos aportaciones reales");
      assert.deepEqual(result.contributionPixels.slice(4, 8), [0, 0, 0, 0],
        engineName + ": no acumula un píxel sin cambio");
      assert.deepEqual(result.contributionPixels.slice(8, 12), [250, 248, 245, 255],
        engineName + ": conserva el destello blanco aislado");
      assert.equal(result.singleEligible, 1,
        engineName + ": conserva una muestra luminosa cromática de un solo píxel");
      assert.deepEqual(result.singlePixel, [176, 38, 214, 255],
        engineName + ": no altera el RGB de la muestra aislada");
      assert.deepEqual(result.composedRGB, [176, 38, 214, 255],
        engineName + ": source-over conserva el color de la muestra sin sumarle el fondo");
      assert.deepEqual(result.overlapRGB, [200, 0, 200, 255],
        engineName + ": suma lineal conserva contribuciones roja y azul coincidentes");
      assert.ok(result.overlapEnergy.every(value => value > 0),
        engineName + ": mantiene las dos contribuciones en memoria");
      assert.deepEqual(result.repeatedOnce, [200, 40, 20, 255],
        engineName + ": una sola muestra conserva RGB de origen");
      assert.ok(result.repeatedTwice[0] > result.repeatedOnce[0] && result.repeatedEnergy > 1,
        engineName + ": la energía superpuesta no se sobrescribe ni se descarta");
      assert.deepEqual(result.nativeRoundTrip, result.repeatedTwice,
        engineName + ": el buffer renderizado se escribe en Canvas mediante ImageData nativo");
      assert.ok(result.crop.sx > 660 && result.crop.sx < 675,
        engineName + ": recorte cover vertical");

      const appPage = await browser.newPage();
      const pageErrors = [];
      appPage.on("pageerror", error => pageErrors.push(error.message));
      await appPage.goto("file://" + path.resolve(__dirname, "../index.html"));
      const ui = await appPage.evaluate(() => ({
        brandIntro: document.querySelectorAll("#brandIntro").length,
        welcome: document.querySelectorAll("#welcomeScreen").length,
        camera: document.querySelectorAll("#camera").length,
        lightCanvas: document.querySelectorAll("#lightCanvas").length,
        recordButton: document.querySelectorAll("#recordButton").length
      }));
      assert.deepEqual(ui, {
        brandIntro: 1,
        welcome: 1,
        camera: 1,
        lightCanvas: 1,
        recordButton: 1
      }, engineName + ": DOM de la aplicación");
      assert.deepEqual(pageErrors, [], engineName + ": errores JavaScript al cargar la app");

      for (const viewport of [
        { width: 320, height: 640 },
        { width: 360, height: 800 },
        { width: 390, height: 844 },
        { width: 844, height: 390 }
      ]) {
        await appPage.setViewportSize(viewport);
        const layout = await appPage.evaluate(() => {
          const bounds = selector => {
            const rect = document.querySelector(selector).getBoundingClientRect();
            return { left: rect.left, right: rect.right, width: rect.width };
          };
          const controls = bounds(".controls");
          const topBar = bounds(".top-bar");
          const buttons = [...document.querySelectorAll(".main-buttons button")]
            .map(button => {
              const rect = button.getBoundingClientRect();
              return { left: rect.left, right: rect.right, width: rect.width };
            });
          return { viewportWidth: innerWidth, controls, topBar, buttons };
        });
        assert.ok(layout.controls.left >= 0 && layout.controls.right <= viewport.width + 1,
          engineName + ": controles no deben desbordar en " + viewport.width + "px");
        assert.ok(layout.topBar.left >= 0 && layout.topBar.right <= viewport.width + 1,
          engineName + ": cabecera no debe desbordar en " + viewport.width + "px");
        assert.ok(layout.buttons.every(button =>
          button.width > 0 && button.left >= layout.controls.left &&
          button.right <= layout.controls.right + 1
        ), engineName + ": botones contenidos en controles en " + viewport.width + "px");
      }

      await appPage.close();
      console.log(engineName + ": captura RGB, Canvas e inicio de aplicación OK");
    } finally {
      await browser.close();
    }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
