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
    const range = 255 - threshold;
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
        // La transparencia conserva gradaciones de intensidad. RGB no se
        // modifica; la máscara separada marca la posición para reemplazar
        // la muestra anterior sin acumular opacidad entre fotogramas.
        pixels[i + 3] = Math.round(((brightness - threshold) / range) * 255);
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

  return { applyThreshold };
});
