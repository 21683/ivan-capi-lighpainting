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

    const threshold = Math.max(0, Math.min(255, Number(sensitivity) || 0));
    const pixels = imageData.data;
    let eligiblePixels = 0;

    for (let i = 0; i < pixels.length; i += 4) {
      const brightness = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
      if (brightness >= threshold) {
        pixels[i + 3] = 255;
        eligiblePixels++;
      } else {
        pixels[i + 3] = 0;
      }
    }

    return { imageData, eligiblePixels };
  }

  return { applyThreshold };
});
