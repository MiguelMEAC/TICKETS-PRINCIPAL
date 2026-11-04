const { chromium } = require("playwright");
const fs = require("fs");

const CAP_DIR = "capturas/101_fix_estetica_modal_pills";
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  console.log("=== VERIFICANDO ESTÉTICA DE SELECTORES PILL EN MODAL DE TICKET ===");
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const context = browser.contexts()[0];
  const page = context.pages()[0];

  await page.bringToFront();
  console.log("Recargando página dev para tomar los nuevos estilos...");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(5000);

  let appFrame = page.frames().find(f => f.name() === "userHtmlFrame");
  if (!appFrame) {
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(1000);
      appFrame = page.frames().find(f => f.name() === "userHtmlFrame");
      if (appFrame) break;
    }
  }

  if (!appFrame) {
    console.error("ERROR: No se encontró appFrame");
    process.exit(1);
  }

  // 1. Navegar a Mesa de Tickets
  await appFrame.evaluate(() => {
    if (typeof navegar === "function") navegar("consultar");
  });
  await page.waitForTimeout(3000);

  // 2. Abrir Modal '+ Nuevo Ticket'
  console.log("Abriendo Modal '+ Nuevo Ticket'...");
  await appFrame.evaluate(() => {
    const btn = document.getElementById("btnCrearTicket");
    if (btn) btn.click();
  });
  await page.waitForTimeout(2500);

  // 3. Captura del modal completo
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${CAP_DIR}/01_modal_nuevo_ticket_corregido.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/01_modal_nuevo_ticket_corregido.png`);

  // 4. Probar clics en los nuevos pills para verificar que cambian de estado estéticamente
  console.log("Probando clics en pills...");
  await appFrame.evaluate(() => {
    // Click en 'INT- Interno'
    const pillInterno = document.querySelector('.pill[data-value="INTERNO"]');
    if (pillInterno) pillInterno.click();
  });
  await page.waitForTimeout(1000);

  await appFrame.evaluate(() => {
    // Click en 'OR- Cliente'
    const pillCliente = document.querySelector('.pill[data-value="CLIENTE"]');
    if (pillCliente) pillCliente.click();
  });
  await page.waitForTimeout(1000);

  await appFrame.evaluate(() => {
    // Click en 'Alta' prioridad
    const pillAlta = document.querySelector('.pill[data-value="Alta"]');
    if (pillAlta) pillAlta.click();
  });
  await page.waitForTimeout(1000);

  await appFrame.evaluate(() => {
    // Click en '2 Técnicos'
    const pill2Tec = document.querySelector('.pill[data-value="2"]');
    if (pill2Tec) pill2Tec.click();
  });
  await page.waitForTimeout(1000);

  // Captura con selecciones activas
  await page.screenshot({ path: `${CAP_DIR}/02_modal_pills_interaccion_activa.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/02_modal_pills_interaccion_activa.png`);

  // Captura móvil para verificar responsive de los pills
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${CAP_DIR}/03_modal_pills_movil_390x844.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/03_modal_pills_movil_390x844.png`);

  // Restaurar escritorio y cerrar modal
  await page.setViewportSize({ width: 1440, height: 900 });
  await appFrame.evaluate(() => {
    const modal = document.getElementById("modalTicket");
    if (modal) modal.classList.add("hidden");
  });

  console.log("=== VERIFICACIÓN ESTÉTICA COMPLETADA CON ÉXITO ===");
  process.exit(0);
})();
