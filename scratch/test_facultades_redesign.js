const { chromium } = require("playwright");

(async () => {
  console.log("=== VERIFICANDO REDISEÑO BOUTIQUE DEL PANEL DE FACULTADES Y PERMISOS ===");
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const context = browser.contexts()[0];
  const page = context.pages()[0];

  await page.bringToFront();
  console.log("Ventana traída al frente visible.");

  console.log("Recargando página dev...");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);

  let appFrame = page.frames().find(f => f.name() === "userHtmlFrame") || page.frames()[1];
  if (!appFrame) {
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(1000);
      appFrame = page.frames().find(f => f.name() === "userHtmlFrame") || page.frames()[1];
      if (appFrame) break;
    }
  }

  if (!appFrame) {
    console.error("ERROR: No se encontró appFrame");
    process.exit(1);
  }

  // 1. Vista Móvil (390x844)
  console.log("Probando en Móvil (390x844)...");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);

  await appFrame.evaluate(() => {
    if (typeof abrirDrawerFacultades_ === "function") {
      abrirDrawerFacultades_();
    }
  });
  await page.waitForTimeout(2500);

  await page.screenshot({ path: "capturas/104_rediseno_panel_facultades/01_panel_facultades_movil_390x844.png" });
  console.log("Captura guardada: capturas/104_rediseno_panel_facultades/01_panel_facultades_movil_390x844.png");

  // Cerrar modal
  await appFrame.evaluate(() => {
    if (window.Swal && Swal.close) Swal.close();
  });
  await page.waitForTimeout(1500);

  // 2. Vista Escritorio (1440x900)
  console.log("Probando en Escritorio (1440x900)...");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1500);

  await appFrame.evaluate(() => {
    if (typeof abrirDrawerFacultades_ === "function") {
      abrirDrawerFacultades_();
    }
  });
  await page.waitForTimeout(2500);

  await page.screenshot({ path: "capturas/104_rediseno_panel_facultades/02_panel_facultades_escritorio_1440x900.png" });
  console.log("Captura guardada: capturas/104_rediseno_panel_facultades/02_panel_facultades_escritorio_1440x900.png");

  // Cerrar modal
  await appFrame.evaluate(() => {
    if (window.Swal && Swal.close) Swal.close();
  });

  console.log("=== VERIFICACIÓN COMPLETADA CON ÉXITO ===");
  process.exit(0);
})();
