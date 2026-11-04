const { chromium } = require("playwright");

(async () => {
  console.log("=== VERIFICANDO REDISEÑO BOUTIQUE DE TODOS LOS MODALES DEL SISTEMA ===");
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const context = browser.contexts()[0];
  const page = context.pages()[0];

  await page.bringToFront();
  console.log("Ventana traída al frente visible.");

  console.log("Recargando página dev para tomar los últimos despliegues...");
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

  await page.setViewportSize({ width: 1440, height: 900 });

  // 1. Modal Alta Rápida de Cliente
  console.log("1. Probando Modal Alta Rápida de Cliente...");
  await appFrame.evaluate(() => {
    if (typeof abrirModalAltaCliente === "function") {
      abrirModalAltaCliente();
    }
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "capturas/105_auditoria_profunda_modales_sistema/01_modal_alta_cliente_boutique.png" });
  console.log("Captura guardada: 01_modal_alta_cliente_boutique.png");

  // Cerrar modal
  await appFrame.evaluate(() => {
    if (window.Swal && Swal.close) Swal.close();
  });
  await page.waitForTimeout(1500);

  // 2. Modal Cambiar Prioridad en Lote
  console.log("2. Probando Modal Cambiar Prioridad en Lote...");
  await appFrame.evaluate(() => {
    if (window.dashboardTicketsState) {
      dashboardTicketsState.seleccionados = new Set(["OR-0001", "OR-0002"]);
    }
    if (typeof accionLotePrioridad_ === "function") {
      accionLotePrioridad_();
    }
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "capturas/105_auditoria_profunda_modales_sistema/02_modal_lote_prioridad_boutique.png" });
  console.log("Captura guardada: 02_modal_lote_prioridad_boutique.png");

  // Cerrar modal
  await appFrame.evaluate(() => {
    if (window.Swal && Swal.close) Swal.close();
  });
  await page.waitForTimeout(1500);

  // 3. Modal Configuración Bodega
  console.log("3. Probando Modal Configuración Destinatarios Bodega...");
  await appFrame.evaluate(() => {
    if (typeof abrirModalConfigDestinatariosBodega_ === "function") {
      abrirModalConfigDestinatariosBodega_();
    }
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "capturas/105_auditoria_profunda_modales_sistema/03_modal_config_bodega_boutique.png" });
  console.log("Captura guardada: 03_modal_config_bodega_boutique.png");

  // Cerrar modal
  await appFrame.evaluate(() => {
    if (window.Swal && Swal.close) Swal.close();
  });
  await page.waitForTimeout(1500);

  // 4. Modal Aprobación en Lote Auditoría
  console.log("4. Probando Modal Aprobación en Lote Auditoría...");
  await appFrame.evaluate(() => {
    if (typeof auditoriaSeleccionados_ !== "undefined") {
      auditoriaSeleccionados_.add("OR-0001");
      auditoriaSeleccionados_.add("OR-0002");
    }
    if (typeof aprobarSeleccionadosLoteUI_ === "function") {
      aprobarSeleccionadosLoteUI_();
    }
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "capturas/105_auditoria_profunda_modales_sistema/04_modal_auditoria_lote_boutique.png" });
  console.log("Captura guardada: 04_modal_auditoria_lote_boutique.png");

  // Cerrar modal
  await appFrame.evaluate(() => {
    if (window.Swal && Swal.close) Swal.close();
  });
  await page.waitForTimeout(1500);

  console.log("=== AUDITORÍA PROFUNDA DE MODALES FINALIZADA CON ÉXITO ===");
  process.exit(0);
})();
