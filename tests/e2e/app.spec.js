import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // El resto de pruebas omite la bienvenida; su comportamiento tiene un test dedicado.
  await page.addInitScript(() => localStorage.setItem("ivanCapiWelcomeSeen", "yes"));
  // Cámara simulada como denegada: los tests verifican la degradación
  // sin depender de hardware ni dejar prompts de permisos bloqueados.
  await page.addInitScript(() => {
    try {
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => {
            throw new DOMException("Permission denied by test", "NotAllowedError");
          }
        }
      });
    } catch {}
  });
});

test("muestra la dedicatoria en el primer inicio y la recuerda al continuar", async ({ page }) => {
  await page.addInitScript(() => {
    // Inicializa el primer inicio solo una vez: addInitScript también se
    // ejecuta tras page.reload(), donde debemos conservar la bienvenida vista.
    if (sessionStorage.getItem("ivanCapiWelcomeTestInitialized") !== "yes") {
      localStorage.removeItem("ivanCapiWelcomeSeen");
      sessionStorage.setItem("ivanCapiWelcomeTestInitialized", "yes");
    }
  });
  await page.goto("/");
  const welcome = page.locator("#welcomeScreen");
  await expect(welcome).toBeVisible();
  await expect(page.locator("#welcomeTitle")).toHaveText("IVÁN CAPI");
  await expect(page.locator("#welcomeMessage")).toContainText("haciendo magia con la luz");
  await expect(welcome).toContainText("Del colega y José Ramón");
  await expect(welcome).toContainText("con todo nuestro cariño");
  await page.locator("#welcomeStart").click();
  await expect(welcome).toBeHidden();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("ivanCapiWelcomeSeen"))).toBe("yes");
  await page.reload();
  await expect(welcome).toBeHidden();
});

test("los controles visibles tienen nombres claros, acciones únicas y espacio táctil", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(page.locator("#cameraButton")).toContainText("Grabar");
  await expect(page.locator("#clearButton")).toContainText("Borrar");
  await expect(page.locator("#settingsButton")).toContainText("Ajustes");
  await expect(page.locator("#galleryButton")).toBeVisible();
  await expect(page.locator("#galleryButton")).toContainText("Galería");
  await expect(page.locator("#galleryInput")).toHaveCount(0);
  await expect(page.locator("#settingsPanel")).toContainText("Ajustes de captura");
  await expect(page.locator("#captureMode")).toHaveCount(0);
  await expect(page.locator("#recordButton")).toHaveCount(0);
  await expect(page.locator("#stopButton")).toHaveCount(0);

  const layout = await page.locator(".main-buttons button:visible").evaluateAll(buttons =>
    buttons.map(button => {
      const rect = button.getBoundingClientRect();
      return { label: button.innerText, x: rect.x, right: rect.right, y: rect.y, bottom: rect.bottom, width: rect.width, height: rect.height };
    })
  );
  expect(layout.length).toBe(3);
  const topbar = await page.locator(".top-bar").evaluate(element => {
    const bar = element.getBoundingClientRect();
    const brand = element.querySelector(".app-name").getBoundingClientRect();
    const actions = element.querySelector(".top-actions").getBoundingClientRect();
    return {
      bar: { left: bar.left, right: bar.right },
      brand: { left: brand.left, right: brand.right },
      actions: { left: actions.left, right: actions.right },
      overlap: Math.min(brand.right, actions.right) - Math.max(brand.left, actions.left)
    };
  });
  expect(topbar.brand.left).toBeGreaterThanOrEqual(topbar.bar.left);
  expect(topbar.actions.right).toBeLessThanOrEqual(topbar.bar.right);
  expect(topbar.overlap).toBeLessThanOrEqual(0);
  for (const button of layout) {
    expect(button.width).toBeGreaterThanOrEqual(44);
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.x).toBeGreaterThanOrEqual(0);
    expect(button.right).toBeLessThanOrEqual(320);
  }
  for (let i = 0; i < layout.length; i++) {
    for (let j = i + 1; j < layout.length; j++) {
      const overlapX = Math.min(layout[i].right, layout[j].right) - Math.max(layout[i].x, layout[j].x);
      const overlapY = Math.min(layout[i].bottom, layout[j].bottom) - Math.max(layout[i].y, layout[j].y);
      expect(overlapX > 0 && overlapY > 0).toBe(false);
    }
  }
});

test("carga la interfaz y degrada correctamente si se deniega la cámara", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.locator("#app")).toBeVisible();
  await expect(page.locator("#cameraButton")).toBeVisible();
  await expect(page.locator("#settingsButton")).toBeVisible();
  await expect(page.locator("#recordingStatus")).toHaveText("SIN CAMARA", { timeout: 5000 });
  await expect(page.locator("#message")).toContainText("permisos");
  expect(pageErrors).toEqual([]);
});

test("el panel de configuración abre y cierra sin errores", async ({ page }) => {
  await page.goto("/");
  const panel = page.locator("#settingsPanel");
  await expect(panel).toBeHidden();
  await page.locator("#settingsButton").click();
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("aria-hidden", "false");
  await page.locator("#closeSettings").click();
  await expect(panel).toBeHidden();
  await expect(panel).toHaveAttribute("aria-hidden", "true");
});

test("manifiesto PWA y recursos principales están disponibles", async ({ page, request }) => {
  await page.goto("/");
  const manifestResponse = await request.get("/manifest.json");
  expect(manifestResponse.ok()).toBeTruthy();
  const manifest = await manifestResponse.json();
  expect(manifest.name).toContain("Iván Capi");
  expect(manifest.start_url).toBeTruthy();
  expect(manifest.icons.length).toBeGreaterThan(0);
  expect((await request.get("/styles.css")).ok()).toBeTruthy();
  expect((await request.get("/service-worker.js")).ok()).toBeTruthy();
});

test("la interfaz se adapta al pasar de vertical a horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#cameraButton")).toBeVisible();
  const portrait = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth
  }));
  expect(portrait.width).toBeLessThanOrEqual(portrait.viewport + 1);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator("#cameraButton")).toBeVisible();
  const landscape = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth
  }));
  expect(landscape.width).toBeLessThanOrEqual(landscape.viewport + 1);
});


test("selecciona el primer formato de vídeo que el navegador declara compatible", async ({ page }) => {
  await page.goto("/");
  const selected = await page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(window, "MediaRecorder");
    try {
      Object.defineProperty(window, "MediaRecorder", {
        configurable: true,
        value: { isTypeSupported: type => type === "video/webm;codecs=vp8" }
      });
      return window.getVideoFormat();
    } finally {
      if (original) Object.defineProperty(window, "MediaRecorder", original);
      else delete window.MediaRecorder;
    }
  });
  expect(selected).toBe("video/webm;codecs=vp8");
});

test("en iOS prioriza MP4 y nunca selecciona WebM", async ({ page }) => {
  await page.goto("/");
  const selected = await page.evaluate(() => {
    const originalRecorder = Object.getOwnPropertyDescriptor(window, "MediaRecorder");
    const originalUA = Object.getOwnPropertyDescriptor(navigator, "userAgent");
    const originalPlatform = Object.getOwnPropertyDescriptor(navigator, "platform");
    try {
      Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" });
      Object.defineProperty(navigator, "platform", { configurable: true, value: "iPhone" });
      Object.defineProperty(window, "MediaRecorder", {
        configurable: true,
        value: { isTypeSupported: type => type === "video/mp4" || type.startsWith("video/webm") }
      });
      return window.getVideoFormat();
    } finally {
      if (originalRecorder) Object.defineProperty(window, "MediaRecorder", originalRecorder);
      else delete window.MediaRecorder;
      if (originalUA) Object.defineProperty(navigator, "userAgent", originalUA);
      else delete navigator.userAgent;
      if (originalPlatform) Object.defineProperty(navigator, "platform", originalPlatform);
      else delete navigator.platform;
    }
  });
  expect(selected).toBe("video/mp4");
});

test("en iOS no solicita WebM si MP4 no está disponible y deja el formato predeterminado", async ({ page }) => {
  await page.goto("/");
  const selected = await page.evaluate(() => {
    const originalRecorder = Object.getOwnPropertyDescriptor(window, "MediaRecorder");
    const originalUA = Object.getOwnPropertyDescriptor(navigator, "userAgent");
    const originalPlatform = Object.getOwnPropertyDescriptor(navigator, "platform");
    try {
      Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" });
      Object.defineProperty(navigator, "platform", { configurable: true, value: "iPhone" });
      Object.defineProperty(window, "MediaRecorder", {
        configurable: true,
        value: { isTypeSupported: type => type.startsWith("video/webm") }
      });
      return window.getVideoFormat();
    } finally {
      if (originalRecorder) Object.defineProperty(window, "MediaRecorder", originalRecorder);
      else delete window.MediaRecorder;
      if (originalUA) Object.defineProperty(navigator, "userAgent", originalUA);
      else delete navigator.userAgent;
      if (originalPlatform) Object.defineProperty(navigator, "platform", originalPlatform);
      else delete navigator.platform;
    }
  });
  expect(selected).toBe("");
});

test("en Android prioriza WebM y conserva MP4 como alternativa", async ({ page }) => {
  await page.goto("/");
  const selected = await page.evaluate(() => {
    const originalRecorder = Object.getOwnPropertyDescriptor(window, "MediaRecorder");
    const originalUA = Object.getOwnPropertyDescriptor(navigator, "userAgent");
    const originalPlatform = Object.getOwnPropertyDescriptor(navigator, "platform");
    try {
      Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile" });
      Object.defineProperty(navigator, "platform", { configurable: true, value: "Linux armv8l" });
      Object.defineProperty(window, "MediaRecorder", {
        configurable: true,
        value: { isTypeSupported: type => type === "video/webm;codecs=vp8" || type === "video/mp4" }
      });
      return window.getVideoFormat();
    } finally {
      if (originalRecorder) Object.defineProperty(window, "MediaRecorder", originalRecorder);
      else delete window.MediaRecorder;
      if (originalUA) Object.defineProperty(navigator, "userAgent", originalUA);
      else delete navigator.userAgent;
      if (originalPlatform) Object.defineProperty(navigator, "platform", originalPlatform);
      else delete navigator.platform;
    }
  });
  expect(selected).toBe("video/webm;codecs=vp8");
});

test("al guardar un vídeo MP4 conserva la extensión .mp4", async ({ page }) => {
  await page.goto("/");
  const filename = await page.evaluate(() => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalClick = HTMLAnchorElement.prototype.click;
    let savedName = "";
    URL.createObjectURL = () => "blob:test-mp4";
    HTMLAnchorElement.prototype.click = function () {
      savedName = this.download;
    };
    try {
      pendingVideoBlob = new Blob(["synthetic-mp4"], { type: "video/mp4" });
      pendingPhotoBlob = null;
      createSaveDialog();
      document.querySelector('#saveDialog [data-save="video"]').click();
      return savedName;
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      HTMLAnchorElement.prototype.click = originalClick;
      pendingVideoBlob = null;
      pendingPhotoBlob = null;
    }
  });
  expect(filename).toMatch(/^Ivan-Capi-\d{3}\.mp4$/);
});

test("deja el formato predeterminado al navegador si la consulta MIME falla", async ({ page }) => {
  await page.goto("/");
  const selected = await page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(window, "MediaRecorder");
    try {
      Object.defineProperty(window, "MediaRecorder", {
        configurable: true,
        value: { isTypeSupported: () => { throw new Error("MIME query unavailable"); } }
      });
      return window.getVideoFormat();
    } finally {
      if (original) Object.defineProperty(window, "MediaRecorder", original);
      else delete window.MediaRecorder;
    }
  });
  expect(selected).toBe("");
});

test("el vídeo muestra a Iván en el fotograma actual y la foto final conserva solo fondo y luz", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    firstFrame = document.createElement("canvas");
    firstFrame.width = 32;
    firstFrame.height = 32;
    const background = firstFrame.getContext("2d");
    background.fillStyle = "rgb(0, 0, 200)";
    background.fillRect(0, 0, 32, 32);

    // Fotograma sintético de trabajo: fondo gris e Iván representado por
    // un bloque amarillo. No se usa ni se simula una cámara física.
    const liveFrame = document.createElement("canvas");
    liveFrame.width = 32;
    liveFrame.height = 32;
    const live = liveFrame.getContext("2d");
    live.fillStyle = "rgb(30, 30, 30)";
    live.fillRect(0, 0, 32, 32);
    live.fillStyle = "rgb(220, 200, 20)";
    live.fillRect(2, 2, 6, 12);

    trailCanvas.width = 32;
    trailCanvas.height = 32;
    trailCtx.clearRect(0, 0, 32, 32);
    trailCtx.fillStyle = "rgb(220, 0, 0)";
    trailCtx.fillRect(12, 12, 8, 8);

    recordingCanvas.width = 32;
    recordingCanvas.height = 32;
    drawRecordingFrame(liveFrame);
    const videoPixels = recordingCtx.getImageData(0, 0, 32, 32).data;
    const pixel = (data, x, y) => Array.from(data.slice((y * 32 + x) * 4, (y * 32 + x) * 4 + 4));
    const videoArtist = pixel(videoPixels, 3, 3);
    const videoBackground = pixel(videoPixels, 28, 28);
    const videoLight = pixel(videoPixels, 16, 16);

    const photoBlob = await createFinalPhoto();
    const photoBitmap = await createImageBitmap(photoBlob);
    const photoCanvas = document.createElement("canvas");
    photoCanvas.width = photoBitmap.width;
    photoCanvas.height = photoBitmap.height;
    const photoContext = photoCanvas.getContext("2d");
    photoContext.drawImage(photoBitmap, 0, 0);
    const photoPixels = photoContext.getImageData(0, 0, 32, 32).data;
    const photoArtistArea = pixel(photoPixels, 3, 3);
    const photoBackground = pixel(photoPixels, 28, 28);
    const photoLight = pixel(photoPixels, 16, 16);

    recorder = { mimeType: "" };
    recordedChunks = [new Blob(["fake-video-data"], { type: "video/webm" })];
    await finishRecording();

    return {
      videoArtist, videoBackground, videoLight,
      photoArtistArea, photoBackground, photoLight,
      photoType: photoBlob?.type || "",
      photoSize: photoBlob?.size || 0,
      packagedVideoType: pendingVideoBlob?.type || "",
      packagedVideoSize: pendingVideoBlob?.size || 0,
      packagedPhotoType: pendingPhotoBlob?.type || ""
    };
  });

  expect(result.videoArtist.slice(0, 3)).toEqual([220, 200, 20]);
  expect(result.videoBackground.slice(0, 3)).toEqual([30, 30, 30]);
  expect(result.videoLight.slice(0, 3)).toEqual([220, 0, 0]);
  expect(result.photoArtistArea.slice(0, 3)).toEqual([0, 0, 200]);
  expect(result.photoBackground.slice(0, 3)).toEqual([0, 0, 200]);
  expect(result.photoLight.slice(0, 3)).toEqual([220, 0, 0]);
  expect(result.photoType).toBe("image/png");
  expect(result.photoSize).toBeGreaterThan(0);
  expect(result.packagedVideoType).toBe("video/webm");
  expect(result.packagedVideoSize).toBeGreaterThan(0);
  expect(result.packagedPhotoType).toBe("image/png");
});

test("espera al evento stop de MediaRecorder antes de cerrar el stream del canvas", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    firstFrame = document.createElement("canvas");
    firstFrame.width = 2;
    firstFrame.height = 2;
    firstFrame.getContext("2d").fillRect(0, 0, 2, 2);

    let stoppedTracks = 0;
    let stopEventFired = false;
    recordingCanvasStream = {
      getTracks: () => [{ stop: () => { stoppedTracks++; } }]
    };
    recordedChunks = [new Blob(["final-chunk"], { type: "video/webm" })];
    recorder = {
      state: "recording",
      mimeType: "video/webm",
      stop() {
        this.state = "inactive";
        setTimeout(() => { stopEventFired = true; this.onstop(); }, 25);
      }
    };
    recorder.onstop = finishRecording;

    isRecording = true;
    stopRecording();
    const immediatelyAfterStopCall = stoppedTracks;
    await new Promise(resolve => setTimeout(resolve, 60));
    return {
      immediatelyAfterStopCall,
      stopEventFired,
      afterStopEvent: stoppedTracks,
      streamReleased: recordingCanvasStream === null,
      videoBlobSize: pendingVideoBlob?.size || 0
    };
  });

  expect(result.immediatelyAfterStopCall).toBe(0);
  expect(result.stopEventFired).toBe(true);
  expect(result.afterStopEvent).toBe(1);
  expect(result.streamReleased).toBe(true);
  expect(result.videoBlobSize).toBeGreaterThan(0);
});

test("libera las pistas si la cámara se obtiene pero falla video.play()", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#recordingStatus")).toHaveText("SIN CAMARA", { timeout: 5000 });

  const result = await page.evaluate(async () => {
    const stream = new MediaStream();
    let stoppedTracks = 0;
    const fakeTrack = { stop: () => { stoppedTracks++; } };
    Object.defineProperty(stream, "getTracks", { configurable: true, value: () => [fakeTrack] });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: async () => stream }
    });

    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = async () => {
      throw new Error("Simulated playback startup failure");
    };
    try {
      const started = await startCamera();
      return {
        started,
        stoppedTracks,
        sourceCleared: document.getElementById("camera").srcObject === null,
        status: document.getElementById("recordingStatus").textContent
      };
    } finally {
      HTMLMediaElement.prototype.play = originalPlay;
    }
  });

  expect(result.started).toBe(false);
  expect(result.stoppedTracks).toBe(1);
  expect(result.sourceCleared).toBe(true);
  expect(result.status).toBe("SIN CAMARA");
});

test("detiene la toma si cambia la orientación para proteger el encuadre fijo", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  await page.evaluate(() => {
    let stopCalls = 0;
    recorder = {
      state: "recording",
      stop() { stopCalls++; this.state = "inactive"; }
    };
    window.__orientationStopCalls = () => stopCalls;
    recordingOrientation = "landscape";
    isRecording = true;
    window.__canvasSizeBefore = [canvas.width, canvas.height, trailCanvas.width, trailCanvas.height];
  });

  // Un cambio de tamaño dentro de la misma orientación no debe interrumpir.
  await page.setViewportSize({ width: 800, height: 390 });
  expect(await page.evaluate(() => isRecording)).toBe(true);

  // El paso real a vertical sí debe cerrar la toma antes de mezclar encuadres.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => isRecording)).toBe(false);
  const result = await page.evaluate(() => ({
    stopCalls: window.__orientationStopCalls(),
    orientationCleared: recordingOrientation === null,
    status: recordingStatus.textContent,
    finalizing: isFinalizing,
    canvasSizeAfter: [canvas.width, canvas.height, trailCanvas.width, trailCanvas.height],
    canvasSizeBefore: window.__canvasSizeBefore
  }));
  expect(result.stopCalls).toBe(1);
  expect(result.orientationCleared).toBe(true);
  expect(result.status).toBe("FINALIZANDO");
  expect(result.finalizing).toBe(true);
  expect(result.canvasSizeAfter).toEqual(result.canvasSizeBefore);
});

test("libera la cámara al ocultar la página y limpia el estado del stream", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const stream = new MediaStream();
    let stoppedTracks = 0;
    const fakeTrack = { stop: () => { stoppedTracks++; } };
    Object.defineProperty(stream, "getTracks", { configurable: true, value: () => [fakeTrack] });
    cameraStream = stream;
    video.srcObject = stream;
    animationId = 12345;
    window.dispatchEvent(new Event("pagehide"));
    return {
      stoppedTracks,
      streamCleared: cameraStream === null,
      videoSourceCleared: video.srcObject === null,
      animationReset: animationId === 0
    };
  });
  expect(result.stoppedTracks).toBe(1);
  expect(result.streamCleared).toBe(true);
  expect(result.videoSourceCleared).toBe(true);
  expect(result.animationReset).toBe(true);
});


test("cancela el arranque de cámara si getUserMedia termina después de pagehide", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    let resolveCamera;
    const pendingCamera = new Promise(resolve => { resolveCamera = resolve; });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: () => pendingCamera }
    });

    const startup = startCamera();
    window.dispatchEvent(new Event("pagehide"));

    const stream = new MediaStream();
    let stoppedTracks = 0;
    const fakeTrack = { stop: () => { stoppedTracks++; } };
    Object.defineProperty(stream, "getTracks", { configurable: true, value: () => [fakeTrack] });
    resolveCamera(stream);
    const started = await startup;

    return {
      started,
      stoppedTracks,
      cameraCleared: cameraStream === null,
      videoSourceCleared: video.srcObject === null
    };
  });

  expect(result.started).toBe(false);
  expect(result.stoppedTracks).toBe(1);
  expect(result.cameraCleared).toBe(true);
  expect(result.videoSourceCleared).toBe(true);
});

test("solicita finalizar la grabación antes de liberar la cámara en pagehide", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const stream = new MediaStream();
    let cameraTracksStopped = 0;
    const cameraTrack = { stop: () => { cameraTracksStopped++; } };
    Object.defineProperty(stream, "getTracks", { configurable: true, value: () => [cameraTrack] });
    Object.defineProperty(stream, "getVideoTracks", { configurable: true, value: () => [{ }] });
    cameraStream = stream;
    video.srcObject = stream;

    let recorderStopCalls = 0;
    recorder = {
      state: "recording",
      stop() {
        recorderStopCalls++;
        this.state = "inactive";
      }
    };
    isRecording = true;
    recordingCanvasStream = { getTracks: () => [{ stop() {} }] };

    window.dispatchEvent(new Event("pagehide"));
    return {
      recorderStopCalls,
      recordingFlagCleared: isRecording === false,
      cameraTracksStopped,
      cameraStreamCleared: cameraStream === null,
      videoSourceCleared: video.srcObject === null,
      canvasStreamKeptUntilRecorderStopEvent: recordingCanvasStream !== null
    };
  });

  expect(result.recorderStopCalls).toBe(1);
  expect(result.recordingFlagCleared).toBe(true);
  expect(result.cameraTracksStopped).toBe(1);
  expect(result.cameraStreamCleared).toBe(true);
  expect(result.videoSourceCleared).toBe(true);
  expect(result.canvasStreamKeptUntilRecorderStopEvent).toBe(true);
});


test("el movimiento de Iván no deja fantasmas y las trazas de luz sí permanecen", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    firstFrame = document.createElement("canvas");
    firstFrame.width = 24;
    firstFrame.height = 24;
    firstFrame.getContext("2d").fillStyle = "rgb(12, 34, 210)";
    firstFrame.getContext("2d").fillRect(0, 0, 24, 24);

    trailCanvas.width = 24;
    trailCanvas.height = 24;
    trailCtx.clearRect(0, 0, 24, 24);
    trailCtx.fillStyle = "rgb(240, 20, 120)";
    trailCtx.fillRect(3, 3, 3, 3);

    const makeFrame = (x) => {
      const frame = document.createElement("canvas");
      frame.width = 24; frame.height = 24;
      const c = frame.getContext("2d");
      c.fillStyle = "rgb(12, 34, 210)";
      c.fillRect(0, 0, 24, 24);
      c.fillStyle = "rgb(230, 190, 30)";
      c.fillRect(x, 12, 3, 6);
      return frame;
    };

    recordingCanvas.width = 24;
    recordingCanvas.height = 24;
    drawRecordingFrame(makeFrame(2));
    const first = recordingCtx.getImageData(0, 0, 24, 24).data;

    // Iván se desplaza: el siguiente fotograma contiene su nueva posición,
    // no la anterior. La capa de luz acumulada, en cambio, sigue presente.
    trailCtx.fillStyle = "rgb(20, 230, 80)";
    trailCtx.fillRect(15, 3, 3, 3);
    drawRecordingFrame(makeFrame(18));
    const second = recordingCtx.getImageData(0, 0, 24, 24).data;
    const pixel = (data, x, y) => Array.from(data.slice((y * 24 + x) * 4, (y * 24 + x) * 4 + 4));
    return {
      oldArtistPosition: pixel(second, 3, 13),
      newArtistPosition: pixel(second, 19, 13),
      retainedFirstTrace: pixel(second, 4, 4),
      newTrace: pixel(second, 16, 4)
    };
  });

  expect(result.oldArtistPosition.slice(0, 3)).toEqual([12, 34, 210]);
  expect(result.newArtistPosition.slice(0, 3)).toEqual([230, 190, 30]);
  expect(result.retainedFirstTrace.slice(0, 3)).toEqual([240, 20, 120]);
  expect(result.newTrace.slice(0, 3)).toEqual([20, 230, 80]);
});

test("la exportación rechaza fragmentos WebM en iOS aunque el recorder declare MP4", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const originalUA = Object.getOwnPropertyDescriptor(navigator, "userAgent");
    const originalPlatform = Object.getOwnPropertyDescriptor(navigator, "platform");
    try {
      Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" });
      Object.defineProperty(navigator, "platform", { configurable: true, value: "iPhone" });
      recorder = { mimeType: "video/mp4" };
      recordedChunks = [new Blob(["fragmento-webm"], { type: "video/webm" })];
      recordingCanvasStream = null;
      cameraStream = null;
      isFinalizing = true;
      createFinalPhoto = async () => new Blob(["foto"], { type: "image/jpeg" });
      await finishRecording();
      return {
        video: pendingVideoBlob,
        photoAvailable: pendingPhotoBlob instanceof Blob,
        status: recordingStatus.textContent,
        finalizing: isFinalizing,
        dialogVisible: document.getElementById("saveDialog").classList.contains("visible")
      };
    } finally {
      if (originalUA) Object.defineProperty(navigator, "userAgent", originalUA);
      else delete navigator.userAgent;
      if (originalPlatform) Object.defineProperty(navigator, "platform", originalPlatform);
      else delete navigator.platform;
    }
  });
  expect(result.video).toBeNull();
  expect(result.photoAvailable).toBe(true);
  expect(result.status).toBe("FOTO LISTA · VÍDEO NO DISPONIBLE");
  expect(result.finalizing).toBe(false);
  expect(result.dialogVisible).toBe(true);
});

test("la exportación rechaza discrepancias de contenedor entre recorder y fragmentos", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    recorder = { mimeType: "video/webm;codecs=vp8" };
    recordedChunks = [new Blob(["fragmento"], { type: "video/mp4" })];
    recordingCanvasStream = null;
    cameraStream = null;
    isFinalizing = true;
    createFinalPhoto = async () => new Blob(["foto"], { type: "image/jpeg" });
    await finishRecording();
    return {
      video: pendingVideoBlob,
      photoAvailable: pendingPhotoBlob instanceof Blob,
      finalizing: isFinalizing,
      dialogVisible: document.getElementById("saveDialog").classList.contains("visible"),
      status: recordingStatus.textContent
    };
  });
  expect(result.video).toBeNull();
  expect(result.photoAvailable).toBe(true);
  expect(result.finalizing).toBe(false);
  expect(result.dialogVisible).toBe(true);
  expect(result.status).toBe("FOTO LISTA · VÍDEO NO DISPONIBLE");
});

test("la exportación rechaza una discrepancia entre MIME declarado y fragmentos", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    recorder = { mimeType: "video/webm" };
    recordedChunks = [new Blob(["fragmento"], { type: "video/mp4" })];
    recordingCanvasStream = null;
    cameraStream = null;
    isFinalizing = true;
    createFinalPhoto = async () => new Blob(["foto"], { type: "image/jpeg" });
    await finishRecording();
    return {
      video: pendingVideoBlob,
      photoAvailable: pendingPhotoBlob instanceof Blob,
      finalizing: isFinalizing,
      dialogVisible: document.getElementById("saveDialog").classList.contains("visible"),
      status: recordingStatus.textContent
    };
  });
  expect(result.video).toBeNull();
  expect(result.photoAvailable).toBe(true);
  expect(result.finalizing).toBe(false);
  expect(result.dialogVisible).toBe(true);
  expect(result.status).toBe("FOTO LISTA · VÍDEO NO DISPONIBLE");
});

test("la referencia inicial permanece fija y solo admite cambios RGB nuevos", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    // La imagen base representa la escena antes de que empiece el artista.
    baselineCanvas.width = 2;
    baselineCanvas.height = 1;
    const baseImage = baselineCtx.createImageData(2, 1);
    baseImage.data.set([
      35, 45, 55, 255,   // iluminación original de la escena
      10, 20, 30, 255    // segundo píxel oscuro
    ]);
    baselineCtx.putImageData(baseImage, 0, 0);

    const before = Array.from(baselineCtx.getImageData(0, 0, 2, 1).data);
    // Simula un fotograma posterior distinto: la referencia no se actualiza.
    previousCanvas.width = 2;
    previousCanvas.height = 1;
    const laterFrame = previousCtx.createImageData(2, 1);
    laterFrame.data.set([
      35, 45, 55, 255,
      220, 25, 180, 255
    ]);
    previousCtx.putImageData(laterFrame, 0, 0);

    const after = Array.from(baselineCtx.getImageData(0, 0, 2, 1).data);
    return {
      unchangedScenePixel: isNewLightComparedWithBase(35, 45, 55, 35, 45, 55, 12),
      newColoredPixel: isNewLightComparedWithBase(220, 25, 180, 10, 20, 30, 12),
      unchangedBaseline: before.join(",") === after.join(","),
      baseRGB: before.slice(0, 3),
      newRGB: [220, 25, 180]
    };
  });

  expect(result.unchangedScenePixel).toBe(false);
  expect(result.newColoredPixel).toBe(true);
  expect(result.unchangedBaseline).toBe(true);
  expect(result.baseRGB).toEqual([35, 45, 55]);
  expect(result.newRGB).toEqual([220, 25, 180]);
});


test("una luz nueva que permanece quieta sigue siendo candidata frente a la primera foto", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const base = [12, 18, 24];
    const steadyLight = [235, 35, 170];
    const firstAppearanceDelta = Math.max(...steadyLight.map((v, i) => Math.abs(v - base[i])));
    // En el siguiente fotograma la luz no cambia respecto al anterior:
    // el delta temporal es cero, pero continúa siendo distinta del baseline.
    const nextFrameDelta = 0;
    const stillNewAgainstBaseline = isNewLightComparedWithBase(
      ...steadyLight, ...base, 7
    );
    return {
      firstAppearanceDelta,
      nextFrameDelta,
      stillNewAgainstBaseline,
      detectorKeepsBaselineDifferenceActive: /\|\|\s*changedFromInitial/.test(
        isEligibleLightPixel.toString()
      )
    };
  });

  expect(result.firstAppearanceDelta).toBeGreaterThan(7);
  expect(result.nextFrameDelta).toBe(0);
  expect(result.stillNewAgainstBaseline).toBe(true);
  expect(result.detectorKeepsBaselineDifferenceActive).toBe(true);
});


test("el clasificador real acepta luz RGB quieta y rechaza escena base, ruido oscuro y cambios neutros débiles", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const classify = (...args) => isEligibleLightPixel(...args, 180, 7);
    const baseline = [18, 24, 30];
    const unchangedScene = classify(...baseline, ...baseline, ...baseline);
    const steadyColoredLight = classify(238, 32, 176, 238, 32, 176, ...baseline);
    const dimChangedPixel = classify(70, 20, 50, 70, 20, 50, ...baseline);
    const weakNeutralChange = classify(190, 190, 190, 190, 190, 190, 184, 184, 184);
    const brightNeutralLight = classify(230, 230, 230, 230, 230, 230, ...baseline);
    return { unchangedScene, steadyColoredLight, dimChangedPixel, weakNeutralChange, brightNeutralLight };
  });

  expect(result.unchangedScene).toBe(false);
  expect(result.steadyColoredLight).toBe(true);
  expect(result.dimChangedPixel).toBe(false);
  expect(result.weakNeutralChange).toBe(false);
  expect(result.brightNeutralLight).toBe(true);
});


test("una secuencia controlada conserva la luz tras apagarse y no mezcla canales RGB", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const base = [16, 20, 28];
    const light = [230, 34, 168];
    const off = base;
    const threshold = 7;
    const brightnessThreshold = 180;
    const classify = (current, previous) => isEligibleLightPixel(
      ...current, ...previous, ...base, brightnessThreshold, threshold
    );

    const acceptedOnset = classify(light, base);
    const acceptedWhileSteady = classify(light, light);
    const acceptedAfterSwitchOff = classify(off, light);

    // Reproduce la regla usada en el buffer persistente, sin Canvas ni cámara.
    let stored = [0, 0, 0, 0];
    if (acceptedOnset && shouldReplaceAccumulatedPixel(...light)) {
      stored = [...light, 255];
    }
    if (acceptedWhileSteady && shouldReplaceAccumulatedPixel(...light, ...stored.slice(0, 3), stored[3])) {
      stored = [...light, 255];
    }
    if (acceptedAfterSwitchOff && shouldReplaceAccumulatedPixel(...off, ...stored.slice(0, 3), stored[3])) {
      stored = [...off, 255];
    }

    const dimmer = [90, 12, 65];
    const brighter = [245, 42, 190];
    const shouldUpdateToDarkerRGB = shouldReplaceAccumulatedPixel(...dimmer);
    const shouldUpdateToNewHue = shouldReplaceAccumulatedPixel(30, 210, 95);
    return {
      acceptedOnset, acceptedWhileSteady, acceptedAfterSwitchOff,
      stored, shouldUpdateToDarkerRGB, shouldUpdateToNewHue
    };
  });

  expect(result.acceptedOnset).toBe(true);
  expect(result.acceptedWhileSteady).toBe(true);
  expect(result.acceptedAfterSwitchOff).toBe(false);
  expect(result.stored).toEqual([230, 34, 168, 255]);
  expect(result.shouldUpdateToDarkerRGB).toBe(true);
  expect(result.shouldUpdateToNewHue).toBe(true);
});


test("un fallo al crear la foto libera FINALIZANDO y conserva el vídeo", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    isFinalizing = true;
    isRecording = false;
    recorder = { mimeType: "video/webm" };
    recordedChunks = [];
    recordingCanvasStream = { getTracks: () => [{ stop() {} }] };
    createFinalPhoto = async () => { throw new Error("fallo simulado de exportación"); };

    await finishRecording();
    return {
      finalizingReleased: isFinalizing === false,
      videoAvailable: pendingVideoBlob instanceof Blob,
      photoUnavailable: pendingPhotoBlob === null,
      saveDialogVisible: document.getElementById("saveDialog").classList.contains("visible"),
      status: recordingStatus.textContent
    };
  });

  expect(result.finalizingReleased).toBe(true);
  expect(result.videoAvailable).toBe(true);
  expect(result.photoUnavailable).toBe(true);
  expect(result.saveDialogVisible).toBe(true);
  expect(result.status).toContain("VÍDEO LISTO");
});

test("si MediaRecorder lanza al detenerse, se libera el estado de finalización", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    isRecording = true;
    isFinalizing = false;
    recordingCanvasStream = { getTracks: () => [{ stop() {} }] };
    recorder = { state: "recording", stop() { throw new Error("fallo simulado de stop"); } };

    stopRecording();
    return {
      recordingReleased: isRecording === false,
      finalizingReleased: isFinalizing === false,
      canvasStreamReleased: recordingCanvasStream === null,
      status: recordingStatus.textContent
    };
  });

  expect(result.recordingReleased).toBe(true);
  expect(result.finalizingReleased).toBe(true);
  expect(result.canvasStreamReleased).toBe(true);
  expect(result.status).toBe("ERROR AL FINALIZAR");
});


test("un error de MediaRecorder solicita cierre ordenado y conserva los fragmentos disponibles", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    isRecording = true;
    isFinalizing = false;
    recordedChunks = [new Blob(["fragmento recuperable"], { type: "video/webm" })];
    recordingCanvasStream = { getTracks: () => [{ stop() {} }] };
    recorder = { state: "inactive", mimeType: "video/webm" };
    createFinalPhoto = async () => new Blob(["foto"], { type: "image/jpeg" });

    handleRecorderError(new Event("error"));
    await new Promise(resolve => setTimeout(resolve, 0));
    return {
      recordingReleased: isRecording === false,
      finalizingReleased: isFinalizing === false,
      videoAvailable: pendingVideoBlob instanceof Blob && pendingVideoBlob.size > 0,
      streamReleased: recordingCanvasStream === null,
      saveDialogVisible: document.getElementById("saveDialog").classList.contains("visible")
    };
  });

  expect(result.recordingReleased).toBe(true);
  expect(result.finalizingReleased).toBe(true);
  expect(result.videoAvailable).toBe(true);
  expect(result.streamReleased).toBe(true);
  expect(result.saveDialogVisible).toBe(true);
});

test("finaliza sin esperar un evento stop si MediaRecorder ya está inactivo", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    isRecording = true;
    isFinalizing = false;
    recorder = { state: "inactive", mimeType: "video/webm" };
    recordedChunks = [];
    recordingCanvasStream = { getTracks: () => [{ stop() {} }] };
    createFinalPhoto = async () => new Blob(["foto"], { type: "image/jpeg" });

    stopRecording();
    await new Promise(resolve => setTimeout(resolve, 0));
    return {
      finalizingReleased: isFinalizing === false,
      status: recordingStatus.textContent,
      saveDialogVisible: document.getElementById("saveDialog").classList.contains("visible")
    };
  });

  expect(result.finalizingReleased).toBe(true);
  expect(result.status).toBe("TOMA FINALIZADA");
  expect(result.saveDialogVisible).toBe(true);
});


test("la velocidad de traza ajusta el muestreo sin superar el límite de análisis", async ({ page }) => {
  await page.goto("/");
  const intervals = await page.evaluate(() => {
    traceSpeed = 0;
    const slow = getAnalysisInterval();
    traceSpeed = 50;
    const medium = getAnalysisInterval();
    traceSpeed = 100;
    const fast = getAnalysisInterval();
    return { slow, medium, fast };
  });

  expect(intervals).toEqual({ slow: 33, medium: 29, fast: 24 });
});

async function installDetectorFrameHarness(page) {
  await page.evaluate(() => {
    const width = 640;
    const height = 160;
    ANALYSIS_HEIGHT = height;
    const fixture = document.createElement("canvas");
    fixture.width = width;
    fixture.height = height;
    const fixtureCtx = fixture.getContext("2d", { willReadFrequently: true });
    const originalDrawImage = workCtx.drawImage.bind(workCtx);

    Object.defineProperty(video, "videoWidth", { configurable: true, value: width });
    Object.defineProperty(video, "videoHeight", { configurable: true, value: height });
    Object.defineProperty(video, "readyState", { configurable: true, value: 4 });

    for (const target of [workCanvas, previousCanvas, lightMaskCanvas, accumulationCanvas, baselineCanvas]) {
      target.width = width;
      target.height = height;
    }
    trailCanvas.width = width;
    trailCanvas.height = height;
    workCtx.drawImage = (...args) => {
      if (args[0] === video) return originalDrawImage(fixture, ...args.slice(1));
      return originalDrawImage(...args);
    };

    window.__detectorFixture = { fixture, fixtureCtx, width, height };
    isRecording = true;
    digitalZoomFactor = 1;
    sensitivityControl.value = "90";
    traceSpeed = 100;
  });
}

test("el detector conserva un reflejo real pero no acumula una silueta neutra en movimiento", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    const base = [16, 20, 28];
    const paintBase = () => {
      fixtureCtx.fillStyle = `rgb(${base.join(",")})`;
      fixtureCtx.fillRect(0, 0, width, height);
    };
    const pixel = (x, y) => Array.from(accumulationCtx.getImageData(x, y, 1, 1).data);

    paintBase();
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    // Objeto/persona que atraviesa la escena sin recibir luz nueva:
    // se representa como una silueta neutra, no como una fuente luminosa.
    fixtureCtx.fillStyle = "rgb(170, 170, 170)";
    fixtureCtx.fillRect(100, 40, 12, 20);
    detectAndPaintAllLight(33);
    const unlitSilhouette = pixel(105, 48);

    // El mismo principio no elimina luz auténtica: un reflejo cálido
    // que aparece sobre una superficie se conserva con sus RGB reales.
    paintBase();
    fixtureCtx.fillStyle = "rgb(235, 160, 80)";
    fixtureCtx.fillRect(220, 60, 4, 4);
    detectAndPaintAllLight(66);
    const reflectedLight = pixel(221, 61);
    const untouched = pixel(400, 100);

    return { unlitSilhouette, reflectedLight, untouched };
  });

  expect(result.unlitSilhouette).toEqual([0, 0, 0, 0]);
  expect(result.reflectedLight).toEqual([235, 160, 80, 255]);
  expect(result.untouched).toEqual([0, 0, 0, 0]);
});

test("diagnóstico: el detector actual confunde una mano sin luz nueva con una muestra luminosa", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    fixtureCtx.fillStyle = "rgb(16, 20, 28)";
    fixtureCtx.fillRect(0, 0, width, height);
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    // Tono de piel representativo que atraviesa una escena oscura,
    // sin añadir iluminación nueva sobre la mano.
    fixtureCtx.fillStyle = "rgb(198, 145, 112)";
    fixtureCtx.fillRect(120, 45, 18, 24);
    detectAndPaintAllLight(33);

    return Array.from(accumulationCtx.getImageData(125, 50, 1, 1).data);
  });

  // Esta prueba documenta una limitación real del clasificador por píxel:
  // el color/brillo de piel puede ser indistinguible de luz nueva en RGB.
  // No es un resultado aceptable para dar el OK artístico.
  expect(result).toEqual([198, 145, 112, 255]);
});

test("el detector Canvas real acumula una luz que aparece, se mueve, se detiene y se apaga", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    const base = [16, 20, 28];
    const paintBase = () => {
      fixtureCtx.fillStyle = `rgb(${base.join(",")})`;
      fixtureCtx.fillRect(0, 0, width, height);
    };
    const paintLight = (x, y, color) => {
      fixtureCtx.fillStyle = `rgb(${color.join(",")})`;
      fixtureCtx.fillRect(x, y, 4, 4);
    };
    const pixel = (x, y) => Array.from(
      accumulationCtx.getImageData(x, y, 1, 1).data
    );

    paintBase();
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    const pink = [238, 34, 174];
    paintLight(40, 50, pink);
    detectAndPaintAllLight(33);
    const first = pixel(41, 51);

    // La fuente se desplaza: la nueva posición debe añadirse sin borrar la anterior.
    paintBase();
    paintLight(80, 50, pink);
    detectAndPaintAllLight(66);
    const moved = pixel(81, 51);
    const oldPositionAfterMove = pixel(41, 51);

    // La luz se queda quieta: changedFromInitial mantiene su elegibilidad.
    detectAndPaintAllLight(99);
    const stationary = pixel(81, 51);

    // La fuente cambia realmente a un tono menos luminoso: debe conservarse
    // el nuevo RGB observado, no quedarse anclada a la muestra más brillante.
    const green = [40, 210, 90];
    paintLight(80, 50, green);
    detectAndPaintAllLight(132);
    const recolored = pixel(81, 51);

    // Al apagarla, el detector no debe pintar el fondo encima de la última muestra.
    paintBase();
    detectAndPaintAllLight(165);
    const afterOff = pixel(81, 51);

    return { first, moved, oldPositionAfterMove, stationary, recolored, afterOff };
  });

  expect(result.first).toEqual([238, 34, 174, 255]);
  expect(result.moved).toEqual([238, 34, 174, 255]);
  expect(result.oldPositionAfterMove).toEqual([238, 34, 174, 255]);
  expect(result.stationary).toEqual([238, 34, 174, 255]);
  expect(result.recolored).toEqual([40, 210, 90, 255]);
  expect(result.afterOff).toEqual([40, 210, 90, 255]);
});

test("el detector Canvas real rechaza ruido aislado débil y conserva un punto intenso", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    fixtureCtx.fillStyle = "rgb(16,20,28)";
    fixtureCtx.fillRect(0, 0, width, height);
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    fixtureCtx.fillStyle = "rgb(180,34,130)";
    fixtureCtx.fillRect(120, 80, 1, 1);
    fixtureCtx.fillStyle = "rgb(238,34,174)";
    fixtureCtx.fillRect(200, 80, 1, 1);
    detectAndPaintAllLight(33);

    return {
      weak: Array.from(accumulationCtx.getImageData(120, 80, 1, 1).data),
      bright: Array.from(accumulationCtx.getImageData(200, 80, 1, 1).data)
    };
  });

  expect(result.weak).toEqual([0, 0, 0, 0]);
  expect(result.bright).toEqual([238, 34, 174, 255]);
});

test("los destellos puntuales se acumulan al apagarse y conservan el color de cada muestra", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    const paintBase = () => {
      fixtureCtx.fillStyle = "rgb(16,20,28)";
      fixtureCtx.fillRect(0, 0, width, height);
    };
    const pixel = (x, y) => Array.from(accumulationCtx.getImageData(x, y, 1, 1).data);

    paintBase();
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    // Primer destello: un único píxel de color intenso.
    fixtureCtx.fillStyle = "rgb(238,34,174)";
    fixtureCtx.fillRect(90, 55, 1, 1);
    detectAndPaintAllLight(33);

    // Se apaga el primero y aparece otro en una posición distinta.
    paintBase();
    fixtureCtx.fillStyle = "rgb(250,210,60)";
    fixtureCtx.fillRect(310, 95, 1, 1);
    detectAndPaintAllLight(66);

    // Ambos deben permanecer como muestras puntuales, sin halo añadido.
    return {
      firstFlash: pixel(90, 55),
      secondFlash: pixel(310, 95),
      nearby: pixel(91, 55),
      untouched: pixel(500, 120)
    };
  });

  expect(result).toEqual({
    firstFlash: [238, 34, 174, 255],
    secondFlash: [250, 210, 60, 255],
    nearby: [0, 0, 0, 0],
    untouched: [0, 0, 0, 0]
  });
});

test("el detector Canvas real conserva posiciones muestreadas en un desplazamiento rápido sin inventar el trayecto intermedio", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    const paintBase = () => {
      fixtureCtx.fillStyle = "rgb(16,20,28)";
      fixtureCtx.fillRect(0, 0, width, height);
    };
    const pixel = (x, y) => Array.from(accumulationCtx.getImageData(x, y, 1, 1).data);

    paintBase();
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    fixtureCtx.fillStyle = "rgb(238,34,174)";
    fixtureCtx.fillRect(20, 70, 3, 3);
    detectAndPaintAllLight(33);

    paintBase();
    fixtureCtx.fillStyle = "rgb(238,34,174)";
    fixtureCtx.fillRect(180, 70, 3, 3);
    detectAndPaintAllLight(66);

    return {
      start: pixel(21, 71),
      end: pixel(181, 71),
      unsampledMiddle: pixel(100, 71)
    };
  });

  expect(result.start).toEqual([238, 34, 174, 255]);
  expect(result.end).toEqual([238, 34, 174, 255]);
  expect(result.unsampledMiddle).toEqual([0, 0, 0, 0]);
});

test("el detector Canvas real conserva el gradiente RGB y el grosor de una traza muestreada", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    fixtureCtx.fillStyle = "rgb(16,20,28)";
    fixtureCtx.fillRect(0, 0, width, height);
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    // Banda de 6x4 píxeles: cada columna contiene un RGB distinto.
    const expected = [];
    for (let x = 0; x < 6; x++) {
      const color = [180 + x * 10, 30 + x * 3, 100 + x * 8];
      expected.push(color);
      fixtureCtx.fillStyle = `rgb(${color.join(",")})`;
      fixtureCtx.fillRect(300 + x, 90, 1, 4);
    }
    detectAndPaintAllLight(33);

    const samples = [0, 2, 5].map(offset =>
      Array.from(accumulationCtx.getImageData(300 + offset, 91, 1, 1).data)
    );
    const thickness = [90, 91, 92, 93].map(y =>
      Array.from(accumulationCtx.getImageData(302, y, 1, 1).data)
    );
    return { expected: [expected[0], expected[2], expected[5]], samples, thickness };
  });

  expect(result.samples).toEqual(result.expected.map(rgb => [...rgb, 255]));
  expect(result.thickness).toEqual(Array.from({ length: 4 }, () => [...result.expected[1], 255]));
});

test("el detector Canvas real conserva una traza fina de un píxel sin engordarla", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    fixtureCtx.fillStyle = "rgb(16,20,28)";
    fixtureCtx.fillRect(0, 0, width, height);
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    fixtureCtx.fillStyle = "rgb(235,190,70)";
    fixtureCtx.fillRect(260, 72, 100, 1);
    detectAndPaintAllLight(33);

    const image = accumulationCtx.getImageData(0, 0, width, height);
    let minX = width, minY = height, maxX = -1, maxY = -1, count = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        if (image.data[offset + 3] !== 255) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        count++;
      }
    }
    return { minX, minY, maxX, maxY, count, first: Array.from(image.data.slice((72 * width + 260) * 4, (72 * width + 260) * 4 + 4)) };
  });

  expect(result).toEqual({
    minX: 260, minY: 72, maxX: 359, maxY: 72,
    count: 100, first: [235, 190, 70, 255]
  });
});

test("el detector Canvas real conserva una barra de luz larga con su longitud y grosor capturados", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    fixtureCtx.fillStyle = "rgb(16,20,28)";
    fixtureCtx.fillRect(0, 0, width, height);
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    // Barra larga y uniforme: 120 px de longitud por 4 px de grosor.
    // Es una prueba geométrica en píxeles de cámara, no una calibración métrica.
    fixtureCtx.fillStyle = "rgb(240,210,80)";
    fixtureCtx.fillRect(220, 76, 120, 4);
    detectAndPaintAllLight(33);

    const image = accumulationCtx.getImageData(0, 0, width, height);
    let minX = width, minY = height, maxX = -1, maxY = -1, count = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const alpha = image.data[(y * width + x) * 4 + 3];
        if (!alpha) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        count++;
      }
    }
    const center = Array.from(accumulationCtx.getImageData(280, 77, 1, 1).data);
    return { minX, minY, maxX, maxY, count, center };
  });

  expect(result).toEqual({
    minX: 220, minY: 76, maxX: 339, maxY: 79,
    count: 120 * 4, center: [240, 210, 80, 255]
  });
});

test("la barra larga conserva sus proporciones al escalarse al vídeo de salida", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(() => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    const outputWidth = width * 2;
    const outputHeight = height * 2;
    trailCanvas.width = outputWidth;
    trailCanvas.height = outputHeight;
    recordingCanvas.width = outputWidth;
    recordingCanvas.height = outputHeight;
    trailMode.value = "continuous";

    fixtureCtx.fillStyle = "rgb(16,20,28)";
    fixtureCtx.fillRect(0, 0, width, height);
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    fixtureCtx.fillStyle = "rgb(240,210,80)";
    fixtureCtx.fillRect(220, 76, 120, 4);
    detectAndPaintAllLight(33);

    const countExact = (ctx, w, h) => {
      const data = ctx.getImageData(0, 0, w, h).data;
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === 240 && data[i + 1] === 210 && data[i + 2] === 80 && data[i + 3] === 255) count++;
      }
      return count;
    };
    const accumulationCount = countExact(accumulationCtx, width, height);

    firstFrame = document.createElement("canvas");
    firstFrame.width = outputWidth;
    firstFrame.height = outputHeight;
    const firstCtx = firstFrame.getContext("2d");
    firstCtx.fillStyle = "rgb(12,24,36)";
    firstCtx.fillRect(0, 0, outputWidth, outputHeight);
    // En esta prueba aislamos el escalado de la capa de luz usando el fondo
    // sintético como fotograma actual; la visibilidad del artista se valida aparte.
    drawRecordingFrame(firstFrame);

    const trailCount = countExact(trailCtx, outputWidth, outputHeight);
    const image = recordingCtx.getImageData(0, 0, outputWidth, outputHeight);
    let minX = outputWidth, minY = outputHeight, maxX = -1, maxY = -1, count = 0;
    for (let y = 0; y < outputHeight; y++) {
      for (let x = 0; x < outputWidth; x++) {
        const offset = (y * outputWidth + x) * 4;
        if (image.data[offset] !== 240 || image.data[offset + 1] !== 210 ||
            image.data[offset + 2] !== 80 || image.data[offset + 3] !== 255) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        count++;
      }
    }
    const background = Array.from(recordingCtx.getImageData(10, 10, 1, 1).data);
    return { accumulationCount, trailCount, minX, minY, maxX, maxY, count, background };
  });

  expect(result.accumulationCount).toBe(120 * 4);
  expect(result.trailCount).toBe(120 * 4 * 4);
  expect({
    minX: result.minX, minY: result.minY, maxX: result.maxX, maxY: result.maxY,
    count: result.count, background: result.background
  }).toEqual({
    minX: 440, minY: 152, maxX: 679, maxY: 159,
    count: 120 * 4 * 4, background: [12, 24, 36, 255]
  });
});

test("la exportación PNG real conserva los RGB al decodificar el archivo generado", async ({ page }) => {
  await page.goto("/");

  const result = await page.evaluate(async () => {
    const size = 64;
    firstFrame = document.createElement("canvas");
    firstFrame.width = size;
    firstFrame.height = size;
    const baseCtx = firstFrame.getContext("2d");
    baseCtx.fillStyle = "rgb(12,24,36)";
    baseCtx.fillRect(0, 0, size, size);

    trailCanvas.width = size;
    trailCanvas.height = size;
    const outputTrailCtx = trailCanvas.getContext("2d");
    outputTrailCtx.clearRect(0, 0, size, size);
    outputTrailCtx.fillStyle = "rgb(238,34,174)";
    outputTrailCtx.fillRect(10, 11, 1, 1);
    outputTrailCtx.fillStyle = "rgb(250,210,60)";
    outputTrailCtx.fillRect(40, 42, 1, 1);

    const blob = await createFinalPhoto();
    if (!blob) throw new Error("createFinalPhoto no devolvió un Blob");
    const bitmap = await createImageBitmap(blob);
    const decoded = document.createElement("canvas");
    decoded.width = bitmap.width;
    decoded.height = bitmap.height;
    const decodedCtx = decoded.getContext("2d", { willReadFrequently: true });
    decodedCtx.drawImage(bitmap, 0, 0);
    const pixel = (x, y) => Array.from(decodedCtx.getImageData(x, y, 1, 1).data);
    const result = {
      type: blob.type,
      size: blob.size,
      width: bitmap.width,
      height: bitmap.height,
      firstFlash: pixel(10, 11),
      secondFlash: pixel(40, 42),
      untouched: pixel(20, 20)
    };
    bitmap.close();
    return result;
  });

  expect(result.type).toBe("image/png");
  expect(result.size).toBeGreaterThan(0);
  expect(result.width).toBe(64);
  expect(result.height).toBe(64);
  expect(result.firstFlash).toEqual([238, 34, 174, 255]);
  expect(result.secondFlash).toEqual([250, 210, 60, 255]);
  expect(result.untouched).toEqual([12, 24, 36, 255]);
});

test("la fotografía final conserva destellos puntuales separados sin añadir halos", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(async () => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    trailCanvas.width = width * 2;
    trailCanvas.height = height * 2;

    const paintBase = () => {
      fixtureCtx.fillStyle = "rgb(16,20,28)";
      fixtureCtx.fillRect(0, 0, width, height);
    };
    paintBase();
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    fixtureCtx.fillStyle = "rgb(238,34,174)";
    fixtureCtx.fillRect(90, 55, 1, 1);
    detectAndPaintAllLight(33);

    paintBase();
    fixtureCtx.fillStyle = "rgb(250,210,60)";
    fixtureCtx.fillRect(310, 95, 1, 1);
    detectAndPaintAllLight(66);

    firstFrame = document.createElement("canvas");
    firstFrame.width = width * 2;
    firstFrame.height = height * 2;
    const baseCtx = firstFrame.getContext("2d");
    baseCtx.fillStyle = "rgb(12,24,36)";
    baseCtx.fillRect(0, 0, firstFrame.width, firstFrame.height);

    let captured = null;
    const originalToBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function(callback) {
      captured = this;
      callback(new Blob(["foto de prueba"], { type: "image/jpeg" }));
    };
    try {
      await createFinalPhoto();
    } finally {
      HTMLCanvasElement.prototype.toBlob = originalToBlob;
    }

    const ctx = captured.getContext("2d");
    const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
    return {
      firstFlash: pixel(180, 110),
      secondFlash: pixel(620, 190),
      firstFlashNeighbour: pixel(183, 110),
      untouched: pixel(1000, 240),
      fixedBackground: pixel(20, 20)
    };
  });

  expect(result).toEqual({
    firstFlash: [238, 34, 174, 255],
    secondFlash: [250, 210, 60, 255],
    firstFlashNeighbour: [12, 24, 36, 255],
    untouched: [12, 24, 36, 255],
    fixedBackground: [12, 24, 36, 255]
  });
});

test("la fotografía final conserva la barra larga al componer las trazas sobre el fondo", async ({ page }) => {
  await page.goto("/");
  await installDetectorFrameHarness(page);

  const result = await page.evaluate(async () => {
    const { fixture, fixtureCtx, width, height } = window.__detectorFixture;
    trailCanvas.width = width * 2;
    trailCanvas.height = height * 2;

    fixtureCtx.fillStyle = "rgb(16,20,28)";
    fixtureCtx.fillRect(0, 0, width, height);
    baselineCtx.drawImage(fixture, 0, 0);
    previousCtx.drawImage(fixture, 0, 0);
    accumulationCtx.clearRect(0, 0, width, height);

    fixtureCtx.fillStyle = "rgb(240,210,80)";
    fixtureCtx.fillRect(220, 76, 120, 4);
    detectAndPaintAllLight(33);

    firstFrame = document.createElement("canvas");
    firstFrame.width = width;
    firstFrame.height = height;
    const baseCtx = firstFrame.getContext("2d");
    baseCtx.fillStyle = "rgb(12,24,36)";
    baseCtx.fillRect(0, 0, width, height);

    let captured = null;
    const originalToBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function(callback) {
      captured = this;
      callback(new Blob(["foto de prueba"], { type: "image/jpeg" }));
    };
    try {
      await createFinalPhoto();
    } finally {
      HTMLCanvasElement.prototype.toBlob = originalToBlob;
    }

    const image = captured.getContext("2d").getImageData(0, 0, width, height);
    let minX = width, minY = height, maxX = -1, maxY = -1, count = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        if (image.data[offset] !== 240 || image.data[offset + 1] !== 210 ||
            image.data[offset + 2] !== 80 || image.data[offset + 3] !== 255) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        count++;
      }
    }
    const background = Array.from(captured.getContext("2d").getImageData(10, 10, 1, 1).data);
    return { minX, minY, maxX, maxY, count, background };
  });

  expect(result).toEqual({
    minX: 220, minY: 76, maxX: 339, maxY: 79,
    count: 120 * 4, background: [12, 24, 36, 255]
  });
});


test("la galería interna conserva foto y vídeo y permite volver a abrirlos", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    await saveGalleryItems([
      { name: "Ivan-Capi-901.png", kind: "photo", blob: new Blob(["photo"], { type: "image/png" }) },
      { name: "Ivan-Capi-901.webm", kind: "video", blob: new Blob(["video"], { type: "video/webm" }) }
    ]);
    const items = await readGalleryItems();
    return items.map(item => ({ name: item.name, kind: item.kind, type: item.blob.type }));
  });
  expect(result).toEqual(expect.arrayContaining([
    { name: "Ivan-Capi-901.png", kind: "photo", type: "image/png" },
    { name: "Ivan-Capi-901.webm", kind: "video", type: "video/webm" }
  ]));
  // La galería debe seguir disponible tras cerrar y volver a abrir la PWA.
  await page.reload();
  await page.locator("#galleryButton").click();
  await expect(page.locator("#galleryDialog")).toBeVisible();
  await expect(page.locator("#galleryItems")).toContainText("Ivan-Capi-901.png");
  await expect(page.locator("#galleryItems")).toContainText("Ivan-Capi-901.webm");
  await expect(page.locator("#galleryItems a")).toHaveCount(4);
  await expect(page.locator("#galleryItems img.gallery-thumbnail")).toHaveCount(1);
  await expect(page.locator("#galleryItems video.gallery-thumbnail")).toHaveCount(1);
  await page.locator("#closeGallery").click();
  await expect(page.locator("#galleryDialog")).toBeHidden();
});

test("al detener y elegir guardar ambos, conserva los dos archivos y exporta ambos", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    window.__exportedFiles = [];
    window.downloadFile = (blob, name) => window.__exportedFiles.push({ name, type: blob.type });
    pendingVideoBlob = new Blob(["video"], { type: "video/mp4" });
    pendingPhotoBlob = new Blob(["photo"], { type: "image/png" });
    createSaveDialog();
    updateSaveDialogOptions();
    document.getElementById("saveDialog").classList.add("visible");
  });
  await page.locator('#saveDialog [data-save="both"]').click();
  await expect(page.locator("#message")).toContainText("Guardado en Mi galería", { timeout: 5000 });
  const result = await page.evaluate(async () => ({
    exported: window.__exportedFiles,
    saved: (await readGalleryItems()).map(item => ({ name: item.name, kind: item.kind }))
  }));
  expect(result.exported).toHaveLength(2);
  expect(result.exported.some(file => file.name.endsWith(".mp4"))).toBeTruthy();
  expect(result.exported.some(file => file.name.endsWith(".png"))).toBeTruthy();
  expect(result.saved).toHaveLength(2);
  expect(result.saved.some(file => file.kind === "video")).toBeTruthy();
  expect(result.saved.some(file => file.kind === "photo")).toBeTruthy();
});


test("la galería abre vacía con una explicación útil cuando aún no hay tomas", async ({ page }) => {
  await page.goto("/");
  await page.locator("#galleryButton").click();
  await expect(page.locator("#galleryDialog")).toBeVisible();
  await expect(page.locator("#galleryItems")).toContainText("Todavía no hay tomas guardadas");
  await expect(page.locator("#galleryItems")).toContainText("foto, el vídeo o ambos");
});

test("el diálogo de fin de captura ofrece foto, vídeo, ambos y descarte", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => createSaveDialog());
  const dialog = page.locator("#saveDialog");
  await expect(dialog.locator('[data-save="photo"]')).toContainText("Guardar solo fotografía");
  await expect(dialog.locator('[data-save="video"]')).toContainText("Guardar solo vídeo");
  await expect(dialog.locator('[data-save="both"]')).toContainText("Guardar foto y vídeo");
  await expect(dialog.locator('[data-save="discard"]')).toContainText("Descartar toma");
});


test("oculta opciones de guardado para archivos que no se han podido generar", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    pendingVideoBlob = new Blob(["video"], { type: "video/webm" });
    pendingPhotoBlob = null;
    createSaveDialog();
    updateSaveDialogOptions();
    document.getElementById("saveDialog").classList.add("visible");
  });
  await expect(page.locator('#saveDialog [data-save="video"]')).toBeVisible();
  await expect(page.locator('#saveDialog [data-save="photo"]')).toBeHidden();
  await expect(page.locator('#saveDialog [data-save="both"]')).toBeHidden();
});


test("inicia las descargas durante el gesto de guardar, antes de esperar IndexedDB", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    window.__gestureDownloads = [];
    downloadFile = (blob, name) => window.__gestureDownloads.push(name);
    saveGalleryItems = () => new Promise(resolve => setTimeout(resolve, 300));
    pendingVideoBlob = new Blob(["video"], { type: "video/mp4" });
    pendingPhotoBlob = new Blob(["photo"], { type: "image/png" });
    createSaveDialog();
    updateSaveDialogOptions();
    document.getElementById("saveDialog").classList.add("visible");
  });
  await page.locator('#saveDialog [data-save="both"]').click();
  const immediate = await page.evaluate(() => window.__gestureDownloads.slice());
  expect(immediate).toHaveLength(2);
  expect(immediate.some(name => name.endsWith(".mp4"))).toBeTruthy();
  expect(immediate.some(name => name.endsWith(".png"))).toBeTruthy();
});


test("si el vídeo no es compatible con iOS, mantiene disponible la fotografía", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    isFinalizing = true;
    recorder = { mimeType: "video/webm" };
    recordedChunks = [new Blob(["video"], { type: "video/webm" })];
    recordingCanvasStream = { getTracks: () => [{ stop() {} }] };
    isAppleMobilePlatform = () => true;
    createFinalPhoto = async () => new Blob(["photo"], { type: "image/png" });
    await finishRecording();
    return {
      videoUnavailable: pendingVideoBlob === null,
      photoAvailable: pendingPhotoBlob instanceof Blob,
      photoOptionVisible: !document.querySelector('#saveDialog [data-save="photo"]').hidden,
      videoOptionHidden: document.querySelector('#saveDialog [data-save="video"]').hidden,
      bothOptionHidden: document.querySelector('#saveDialog [data-save="both"]').hidden,
      status: recordingStatus.textContent
    };
  });
  expect(result.videoUnavailable).toBe(true);
  expect(result.photoAvailable).toBe(true);
  expect(result.photoOptionVisible).toBe(true);
  expect(result.videoOptionHidden).toBe(true);
  expect(result.bothOptionHidden).toBe(true);
  expect(result.status).toContain("FOTO LISTA");
});


test("si falla IndexedDB, mantiene la descarga sin duplicarla", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    window.__fallbackDownloads = [];
    downloadFile = (blob, name) => window.__fallbackDownloads.push(name);
    saveGalleryItems = async () => { throw new Error("cuota simulada"); };
    pendingVideoBlob = new Blob(["video"], { type: "video/webm" });
    pendingPhotoBlob = null;
    createSaveDialog();
    updateSaveDialogOptions();
    document.getElementById("saveDialog").classList.add("visible");
  });
  await page.locator('#saveDialog [data-save="video"]').click();
  await expect(page.locator("#message")).toContainText("almacenamiento de Mi galería no está disponible", { timeout: 5000 });
  const result = await page.evaluate(() => window.__fallbackDownloads.slice());
  expect(result).toHaveLength(1);
  expect(result[0]).toMatch(/\.webm$/);
});


test("la galería no tapa la captura: se desactiva mientras se graba y finaliza", async ({ page }) => {
  await page.goto("/");
  const gallery = page.locator("#galleryButton");
  await expect(gallery).toBeEnabled();
  await page.evaluate(() => {
    isRecording = true;
    isFinalizing = false;
    setMainButton(true);
  });
  await expect(gallery).toBeDisabled();
  await page.evaluate(() => {
    isRecording = false;
    isFinalizing = true;
    setMainButton(false);
  });
  await expect(gallery).toBeDisabled();
  await page.evaluate(() => {
    isFinalizing = false;
    document.getElementById("galleryButton").disabled = false;
  });
  await expect(gallery).toBeEnabled();
});


test("no confirma un guardado si no existe ningún archivo disponible", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    pendingVideoBlob = null;
    pendingPhotoBlob = null;
    createSaveDialog();
    handleSaveChoice("both");
  });
  await expect(page.locator("#message")).toContainText("No hay archivos disponibles para guardar");
  await expect(page.locator("#saveDialog")).toBeHidden();
});

test("la apertura revela el logotipo original mediante trazas y permite entrar antes", async ({ page }) => {
  await page.goto("/");
  const intro = page.locator("#brandIntro");
  await expect(intro).toBeVisible();
  const logo = intro.locator("image.brand-logo-image");
  await expect(logo).toHaveAttribute("href", /^data:image\/webp;base64,/);
  const decoded = await logo.evaluate(async node => {
    const image = new Image();
    image.src = node.href.baseVal;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  });
  expect(decoded.width).toBe(300);
  expect(decoded.height).toBe(300);
  await expect(intro.locator(".brand-caption")).toHaveText("LIGHTPAINTING");
  await expect(intro.locator(".brand-trace-svg .trace-stroke")).toHaveCount(14);
  await expect(intro.locator(".brand-trace-svg .trace-finish")).toHaveCount(1);
  await expect(intro.locator(".brand-orbit")).toHaveCount(0);
  const firstTrace = await intro.locator(".trace-1").evaluate(node => getComputedStyle(node).animationName);
  expect(firstTrace).toBe("trace-draw");
  await intro.locator("#brandIntroSkip").click();
  await expect(intro).toBeHidden();
});
