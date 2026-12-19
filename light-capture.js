(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.LightCapture = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function applyThreshold(imageData, sensitivity) {
    if (!imageData || !imageData.data || imageData.data.length % 4 !== 0) {
      throw new TypeError("Se necesita un ImageData válido");
    }

    const threshold = Math.max(0, Math.min(254, Number(sensitivity) || 0));
    const pixels = imageData.data;
    const range = 255 - threshold;
    let eligiblePixels = 0;

    for (let i = 0; i < pixels.length; i += 4) {
      const brightness = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);

      if (brightness <= threshold) {
        pixels[i + 3] = 0;
      } else {
        // La transparencia conserva gradaciones de intensidad en lugar de
        // convertir cada muestra que supera el umbral en un bloque opaco.
        // RGB permanece intacto: no se colorea, suaviza ni inventa la traza.
        pixels[i + 3] = Math.round(((brightness - threshold) / range) * 255);
        eligiblePixels++;
      }
    }

    return { imageData, eligiblePixels };
  }

  return { applyThreshold };
});
