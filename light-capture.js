(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.LightCapture = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function applyThreshold(imageData, sensitivity, replacementMask) {
    if (!imageData || !imageData.data || imageData.data.length % 4 !== 0) {
      throw new TypeError("Se necesita un ImageData válido");
    }
    if (replacementMask && (!replacementMask.data || replacementMask.data.length !== imageData.data.length)) {
      throw new TypeError("La máscara debe tener las mismas dimensiones que ImageData");
    }

    const threshold = Math.max(0, Math.min(254, Number(sensitivity) || 0));
    const pixels = imageData.data;
    let eligiblePixels = 0;

    for (let i = 0; i < pixels.length; i += 4) {
      const brightness = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);

      if (brightness <= threshold) {
        pixels[i + 3] = 0;
        if (replacementMask) {
          replacementMask.data[i] = 0;
          replacementMask.data[i + 1] = 0;
          replacementMask.data[i + 2] = 0;
          replacementMask.data[i + 3] = 0;
        }
      } else {
        // La cámara ya codifica la intensidad en RGB. No la multiplicamos
        // otra vez por alfa: eso oscurecería dos veces cada muestra y haría
        // desaparecer trazos débiles. El umbral solo decide inclusión.
        pixels[i + 3] = 255;
        if (replacementMask) {
          replacementMask.data[i] = 255;
          replacementMask.data[i + 1] = 255;
          replacementMask.data[i + 2] = 255;
          replacementMask.data[i + 3] = 255;
        }
        eligiblePixels++;
      }
    }

    return { imageData, eligiblePixels };
  }

  function getContributionThreshold(sensitivity) {
    const value = Math.max(10, Math.min(250, Number(sensitivity) || 10));
    // Higher sensitivity lowers the minimum positive RGB contribution.
    return Math.max(2, Math.round(18 - ((value - 10) / 240) * 16));
  }

  // Congela la exposición y el balance de blancos en los valores actuales
  // solo cuando el navegador y la cámara exponen esos controles. No inventa
  // valores ni fuerza ajustes no compatibles con el dispositivo.
  function getCameraStabilizationConstraints(capabilities, settings) {
    const advanced = [];
    const exposureModes = capabilities && capabilities.exposureMode;
    const whiteBalanceModes = capabilities && capabilities.whiteBalanceMode;

    if (Array.isArray(exposureModes) && exposureModes.includes("manual") &&
        Number.isFinite(settings && settings.exposureTime)) {
      const exposure = {
        exposureMode: "manual",
        exposureTime: settings.exposureTime
      };
      if (Number.isFinite(settings.iso) && capabilities.iso) {
        exposure.iso = settings.iso;
      }
      advanced.push(exposure);
    }

    if (Array.isArray(whiteBalanceModes) && whiteBalanceModes.includes("manual") &&
        Number.isFinite(settings && settings.colorTemperature) && capabilities.colorTemperature) {
      advanced.push({
        whiteBalanceMode: "manual",
        colorTemperature: settings.colorTemperature
      });
    }

    return advanced;
  }

  function extractNewLight(imageData, baselineImageData, sensitivity) {
    if (!imageData || !imageData.data || imageData.data.length % 4 !== 0 ||
        !baselineImageData || !baselineImageData.data ||
        baselineImageData.data.length !== imageData.data.length) {
      throw new TypeError("Se necesitan dos fotogramas válidos de las mismas dimensiones");
    }
    const threshold = getContributionThreshold(sensitivity);
    const pixels = imageData.data;
    const baseline = baselineImageData.data;
    let eligiblePixels = 0;

    for (let i = 0; i < pixels.length; i += 4) {
      const red = Math.max(0, pixels[i] - baseline[i]);
      const green = Math.max(0, pixels[i + 1] - baseline[i + 1]);
      const blue = Math.max(0, pixels[i + 2] - baseline[i + 2]);
      const contribution = Math.max(red, green, blue);
      const accepted = contribution > threshold;

      pixels[i] = accepted ? red : 0;
      pixels[i + 1] = accepted ? green : 0;
      pixels[i + 2] = accepted ? blue : 0;
      pixels[i + 3] = accepted ? 255 : 0;

      if (accepted) eligiblePixels++;
    }

    return { imageData, eligiblePixels };
  }

  // Detector temporal heredado de la app inicial: solo considera muestras
  // brillantes que cambian entre fotogramas. No resta el fondo inicial, porque
  // esa resta convierte cualquier objeto que entra en escena en una falsa luz.
  // El RGB guardado es el del fotograma real, sin interpolación ni atenuación.
  function extractNewLightFromPreviousFrame(imageData, previousImageData, sensitivity) {
    if (!imageData || !imageData.data || imageData.data.length % 4 !== 0 ||
        !previousImageData || !previousImageData.data ||
        previousImageData.data.length !== imageData.data.length) {
      throw new TypeError("Se necesitan dos fotogramas válidos de las mismas dimensiones");
    }

    const value = Math.max(10, Math.min(250, Number(sensitivity) || 90));
    const brightnessThreshold = Math.max(105, Math.min(225, 190 - (value - 10) * 0.58));
    const deltaThreshold = 7.5;
    const pixels = imageData.data;
    const previous = previousImageData.data;
    const total = pixels.length / 4;
    const active = new Uint8Array(total);
    let eligiblePixels = 0;

    for (let p = 0, i = 0; p < total; p++, i += 4) {
      const red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2];
      const oldRed = previous[i], oldGreen = previous[i + 1], oldBlue = previous[i + 2];
      const brightness = Math.max(red, green, blue);
      const oldBrightness = Math.max(oldRed, oldGreen, oldBlue);
      const maxDelta = Math.max(
        Math.abs(red - oldRed),
        Math.abs(green - oldGreen),
        Math.abs(blue - oldBlue)
      );
      const brightnessDelta = brightness - oldBrightness;
      const maxChannel = brightness;
      const minChannel = Math.min(red, green, blue);
      const saturation = maxChannel === 0 ? 0 : (maxChannel - minChannel) / maxChannel;
      const brightEnough = brightness >= brightnessThreshold;
      const changedEnough = maxDelta >= deltaThreshold || brightnessDelta >= deltaThreshold;
      const colored = saturation >= 0.16;
      const whiteOrNeutral = brightness >= Math.max(205, brightnessThreshold + 18);

      if (brightEnough && changedEnough && (colored || whiteOrNeutral)) active[p] = 1;
    }

    const width = Number(imageData.width);
    const height = Number(imageData.height);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width * height !== total) {
      throw new TypeError("El fotograma debe incluir dimensiones válidas");
    }

    // No se aplica limpieza espacial por vecindad: un único píxel puede
    // ser una muestra real de una traza fina o un destello. El umbral temporal
    // de brillo y cambio RGB ya filtra variaciones pequeñas. No se engrosan,
    // rellenan ni descartan muestras por su tamaño o aislamiento.
    const output = new Uint8ClampedArray(pixels.length);
    for (let p = 0; p < total; p++) {
      if (!active[p]) continue;
      const i = p * 4;
      output[i] = pixels[i];
      output[i + 1] = pixels[i + 1];
      output[i + 2] = pixels[i + 2];
      output[i + 3] = 255;
      eligiblePixels++;
    }

    pixels.set(output);
    return { imageData, eligiblePixels, brightnessThreshold, deltaThreshold };
  }

  // Estima únicamente la energía luminosa positiva añadida entre dos
  // fotogramas. La resta se hace en RGB lineal (no en sRGB), para no confundir
  // la codificación de pantalla con una diferencia física de intensidad.
  // Los canales que disminuyen no generan valores negativos ni colores falsos.
  function extractLightContributionFromPreviousFrame(imageData, previousImageData, sensitivity) {
    if (!imageData || !imageData.data || imageData.data.length % 4 !== 0 ||
        !previousImageData || !previousImageData.data ||
        previousImageData.data.length !== imageData.data.length) {
      throw new TypeError("Se necesitan dos fotogramas válidos de las mismas dimensiones");
    }

    const width = Number(imageData.width);
    const height = Number(imageData.height);
    const total = imageData.data.length / 4;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 ||
        height <= 0 || width * height !== total ||
        previousImageData.width !== width || previousImageData.height !== height) {
      throw new TypeError("Los fotogramas deben incluir dimensiones válidas e idénticas");
    }

    const value = Math.max(10, Math.min(250, Number(sensitivity) || 90));
    const threshold = getContributionThreshold(value);
    // Las trazas reflejadas pueden ser más tenues que la fuente directa.
    // A sensibilidad normal (90) admitimos desde 105; por debajo de ese nivel
    // seguimos rechazando cambios oscuros que suelen corresponder a objetos en paso.
    // La sensibilidad baja eleva el umbral y la alta lo mantiene en el mínimo seguro.
    const brightnessThreshold = Math.max(105, Math.min(145, 145 - (value - 10) * 0.5));
    const pixels = imageData.data;
    const previous = previousImageData.data;
    const output = new Uint8ClampedArray(pixels.length);
    let eligiblePixels = 0;

    for (let i = 0; i < pixels.length; i += 4) {
      const red = Math.max(0, srgbToLinear(pixels[i]) - srgbToLinear(previous[i]));
      const green = Math.max(0, srgbToLinear(pixels[i + 1]) - srgbToLinear(previous[i + 1]));
      const blue = Math.max(0, srgbToLinear(pixels[i + 2]) - srgbToLinear(previous[i + 2]));
      const contributionRed = linearToSrgb(red);
      const contributionGreen = linearToSrgb(green);
      const contributionBlue = linearToSrgb(blue);
      const peak = Math.max(contributionRed, contributionGreen, contributionBlue);
      const floor = Math.min(contributionRed, contributionGreen, contributionBlue);
      const currentBrightness = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
      const saturation = peak === 0 ? 0 : (peak - floor) / peak;
      const isColored = saturation >= 0.16;
      const isStrongNeutral = peak >= Math.max(20, threshold + 6);

      // Mantiene el filtro de brillo del detector anterior para no convertir
      // cualquier objeto oscuro en movimiento en una traza luminosa.
      if (currentBrightness < brightnessThreshold || peak < threshold ||
          (!isColored && !isStrongNeutral)) continue;

      output[i] = contributionRed;
      output[i + 1] = contributionGreen;
      output[i + 2] = contributionBlue;
      output[i + 3] = 255;
      eligiblePixels++;
    }

    pixels.set(output);
    return { imageData, eligiblePixels, contributionThreshold: threshold, brightnessThreshold };
  }

  function accumulateLight(accumulatedData, sampleData) {
    if (!accumulatedData || !accumulatedData.data ||
        !sampleData || !sampleData.data ||
        accumulatedData.data.length !== sampleData.data.length ||
        accumulatedData.data.length % 4 !== 0) {
      throw new TypeError("La capa acumulada y la muestra deben tener el mismo tamaño");
    }

    const accumulated = accumulatedData.data;
    const sample = sampleData.data;
    let replacedPixels = 0;

    for (let i = 0; i < sample.length; i += 4) {
      if (sample[i + 3] === 0) continue;
      accumulated[i] = sample[i];
      accumulated[i + 1] = sample[i + 1];
      accumulated[i + 2] = sample[i + 2];
      accumulated[i + 3] = 255;
      replacedPixels++;
    }

    return { accumulatedData, replacedPixels };
  }

  // Acumulador de exposición lineal. Conserva energía RGB por canal en
  // coma flotante; no sobrescribe la muestra anterior cuando dos trazas
  // coinciden en el mismo píxel. La representación final se limita a 8 bits,
  // pero el acumulador mantiene los valores superiores a 1 para no perderlos.
  function createLightAccumulator(width, height) {
    if (!Number.isInteger(width) || !Number.isInteger(height) ||
        width <= 0 || height <= 0) {
      throw new TypeError("El acumulador necesita dimensiones positivas");
    }
    const length = width * height;
    return {
      width,
      height,
      red: new Float32Array(length),
      green: new Float32Array(length),
      blue: new Float32Array(length)
    };
  }

  function srgbToLinear(value) {
    const channel = value / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(value) {
    const channel = Math.max(0, Math.min(1, value));
    const encoded = channel <= 0.0031308
      ? channel * 12.92
      : 1.055 * Math.pow(channel, 1 / 2.4) - 0.055;
    return Math.round(encoded * 255);
  }

  function addLightSamples(accumulator, sampleData) {
    if (!accumulator || !accumulator.red ||
        !sampleData || !sampleData.data ||
        sampleData.data.length !== accumulator.red.length * 4) {
      throw new TypeError("La muestra no coincide con el acumulador");
    }

    const pixels = sampleData.data;
    let addedPixels = 0;
    for (let p = 0, i = 0; p < accumulator.red.length; p++, i += 4) {
      if (pixels[i + 3] === 0) continue;
      accumulator.red[p] += srgbToLinear(pixels[i]);
      accumulator.green[p] += srgbToLinear(pixels[i + 1]);
      accumulator.blue[p] += srgbToLinear(pixels[i + 2]);
      addedPixels++;
    }
    return { accumulator, addedPixels };
  }

  function renderLightAccumulator(accumulator) {
    if (!accumulator || !accumulator.red ||
        accumulator.green.length !== accumulator.red.length ||
        accumulator.blue.length !== accumulator.red.length) {
      throw new TypeError("Acumulador de luz inválido");
    }

    const data = new Uint8ClampedArray(accumulator.red.length * 4);
    for (let p = 0, i = 0; p < accumulator.red.length; p++, i += 4) {
      const red = accumulator.red[p];
      const green = accumulator.green[p];
      const blue = accumulator.blue[p];
      if (red === 0 && green === 0 && blue === 0) continue;
      data[i] = linearToSrgb(red);
      data[i + 1] = linearToSrgb(green);
      data[i + 2] = linearToSrgb(blue);
      data[i + 3] = 255;
    }
    return {
      width: accumulator.width,
      height: accumulator.height,
      data
    };
  }

  function getCoverCrop(sourceWidth, sourceHeight, targetWidth, targetHeight) {
    if (![sourceWidth, sourceHeight, targetWidth, targetHeight].every(value =>
      Number.isFinite(value) && value > 0
    )) {
      throw new TypeError("Las dimensiones de recorte deben ser positivas");
    }
    const sourceRatio = sourceWidth / sourceHeight;
    const targetRatio = targetWidth / targetHeight;
    let sx = 0;
    let sy = 0;
    let sw = sourceWidth;
    let sh = sourceHeight;

    if (sourceRatio > targetRatio) {
      sw = sourceHeight * targetRatio;
      sx = (sourceWidth - sw) / 2;
    } else if (sourceRatio < targetRatio) {
      sh = sourceWidth / targetRatio;
      sy = (sourceHeight - sh) / 2;
    }

    return { sx, sy, sw, sh };
  }

  return { applyThreshold, extractNewLight, extractNewLightFromPreviousFrame, extractLightContributionFromPreviousFrame, accumulateLight, createLightAccumulator, addLightSamples, renderLightAccumulator, getCoverCrop, getContributionThreshold, getCameraStabilizationConstraints };
});
