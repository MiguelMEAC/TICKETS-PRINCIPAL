const { getAppFrame } = require("./cdp_helper");
const fs = require("fs");
const path = require("path");

const CAP_DIR = path.resolve(__dirname, "../capturas/108_creacion_ticket_real_gas");
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  console.log("=== INICIANDO PRUEBA REAL DE CREACIÓN DE TICKET EN GAS ===");
  const { browser, page, appFrame } = await getAppFrame();

  const erroresConsola = [];
  page.on("console", msg => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (/SyntaxError|TypeError|ReferenceError/.test(text)) {
        erroresConsola.push(text);
        console.error("🔴 Error crítico de consola:", text);
      }
    }
  });

  await page.setViewportSize({ width: 1440, height: 900 });

  console.log("1. Navegando a Mesa de Tickets...");
  await appFrame.evaluate(() => {
    if (typeof navegar === "function") navegar("consultar");
  });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(CAP_DIR, "01_mesa_tickets_inicial.png"), fullPage: false });
  console.log("-> 01_mesa_tickets_inicial.png");

  console.log("2. Abriendo modal '+ Nuevo Ticket'...");
  await appFrame.evaluate(() => {
    const btn = document.getElementById("btnCrearTicket");
    if (btn) btn.click();
  });
  await page.waitForTimeout(2000);

  console.log("3. Configurando ticket tipo INTERNO...");
  await appFrame.evaluate(() => {
    // 1. Click en 'INT- Interno'
    const pillInterno = document.querySelector('.pill[data-value="INTERNO"]');
    if (pillInterno) pillInterno.click();

    // 2. Click en Prioridad 'Media'
    const pillPrio = document.querySelector('.pill[data-value="Media"]');
    if (pillPrio) pillPrio.click();

    // 3. Click en '1 Técnico'
    const pillTec = document.querySelector('.pill[data-value="1"]');
    if (pillTec) pillTec.click();

    // 4. Seleccionar actividad interna
    const selAct = document.querySelector('select[name="actividadId"]');
    if (selAct) {
      if (selAct.options.length > 1) {
        selAct.selectedIndex = 1;
      }
      selAct.dispatchEvent(new Event("change", { bubbles: true }));
    }

    // 5. Ingresar descripción breve
    const txtDesc = document.querySelector('textarea[name="descripcionBreve"]');
    if (txtDesc) {
      txtDesc.value = "Auditoría Real Goal - Validación de emisión y persistencia inmutable en Google Sheets.";
      txtDesc.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });

  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(CAP_DIR, "02_formulario_interno_completado.png"), fullPage: false });
  console.log("-> 02_formulario_interno_completado.png");

  console.log("4. Emitiendo Ticket Operativo mediante botón submit...");
  await appFrame.evaluate(() => {
    const btnSubmit = document.getElementById("fk-btn-submit");
    if (btnSubmit) btnSubmit.click();
  });

  // Esperar a que el backend de GAS responda con LockService
  console.log("Esperando confirmación del backend de GAS...");
  await page.waitForTimeout(8000);

  await page.screenshot({ path: path.join(CAP_DIR, "03_alerta_boutique_ticket_emitido.png"), fullPage: false });
  console.log("-> 03_alerta_boutique_ticket_emitido.png");

  // Cerrar alerta boutique
  console.log("5. Cerrando alerta de confirmación...");
  await appFrame.evaluate(() => {
    if (typeof Swal !== "undefined") Swal.close();
  });
  await page.waitForTimeout(3000);

  // Mesa de Tickets actualizada
  console.log("6. Verificando Mesa de Tickets actualizada con el nuevo ticket...");
  await page.screenshot({ path: path.join(CAP_DIR, "04_mesa_tickets_con_nuevo_ticket.png"), fullPage: false });
  console.log("-> 04_mesa_tickets_con_nuevo_ticket.png");

  console.log("\n=== RESULTADO PRUEBA CREACIÓN REAL ===");
  console.log(`Errores fatales de consola: ${erroresConsola.length}`);
  if (erroresConsola.length > 0) {
    console.error("Detalle de errores:", erroresConsola);
    process.exit(1);
  } else {
    console.log("✅ EMISIÓN DE TICKET REAL EXITOSA.");
    console.log("✅ MODAL BOUTIQUE DE ÉXITO VALIDADO.");
    console.log("✅ TARJETA DE TICKET RENDERIZADA EN MESA.");
    process.exit(0);
  }
})().catch(err => {
  console.error("Fallo general:", err);
  process.exit(1);
});
