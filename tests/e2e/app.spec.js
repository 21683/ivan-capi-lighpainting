import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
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

test("carga la interfaz y degrada correctamente si se deniega la cámara", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.locator("#app")).toBeVisible();
  await expect(page.locator("#cameraButton")).toBeVisible();
  await expect(page.locator("#galleryButton")).toBeVisible();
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
