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

  return { applyThreshold, extractNewLight, accumulateLight, getCoverCrop, getContributionThreshold, getCameraStabilizationConstraints };
});
