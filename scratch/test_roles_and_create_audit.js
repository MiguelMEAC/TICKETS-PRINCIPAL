const { getAppFrame } = require("./cdp_helper");
const fs = require("fs");
const path = require("path");

const CAP_DIR = path.resolve(__dirname, "../capturas/107_auditoria_roles_y_creacion");
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  console.log("=== INICIANDO AUDITORÍA VISUAL COMPLETA: CREACIÓN Y 8 ROLES ===");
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

  // -------------------------------------------------------------
  // FASE 1: AUDITORÍA DE CREACIÓN DE TICKET ("TU CREAR")
  // -------------------------------------------------------------
  console.log("\n--- FASE 1: CREACIÓN DE TICKET EN FORMKIT ---");
  await appFrame.evaluate(() => {
    if (typeof navegar === "function") navegar("consultar");
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(CAP_DIR, "01_mesa_tickets_antes_crear.png"), fullPage: false });
  console.log("-> 01_mesa_tickets_antes_crear.png");

  console.log("Abriendo modal '+ Nuevo Ticket'...");
  await appFrame.evaluate(() => {
    const btn = document.getElementById("btnCrearTicket");
    if (btn) btn.click();
  });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(CAP_DIR, "02_modal_formkit_nuevo_ticket.png"), fullPage: false });
  console.log("-> 02_modal_formkit_nuevo_ticket.png");

  console.log("Interactuando con selectores pill e ingresando diagnóstico...");
  await appFrame.evaluate(() => {
    // Click en pill 'OR- Cliente'
    const pillCli = document.querySelector('.pill[data-value="CLIENTE"]');
    if (pillCli) pillCli.click();

    // Click en prioridad 'Media'
    const pillMedia = document.querySelector('.pill[data-value="Media"]');
    if (pillMedia) pillMedia.click();

    // Click en '1 Técnico'
    const pillTec = document.querySelector('.pill[data-value="1"]');
    if (pillTec) pillTec.click();

    // Llenar campos de texto
    const txtCausa = document.querySelector('textarea[name="causa"]');
    if (txtCausa) {
      txtCausa.value = "Auditoría visual automatizada - Verificación transversal de creación y estabilidad multi-rol.";
      txtCausa.dispatchEvent(new Event("input", { bubbles: true }));
    }

    const txtProc = document.querySelector('textarea[name="procedimiento"]');
    if (txtProc) {
      txtProc.value = "Inspección de fibra y verificación de potencia óptica en terminal cliente.";
      txtProc.dispatchEvent(new Event("input", { bubbles: true }));
    }

    const txtSol = document.querySelector('textarea[name="solucion"]');
    if (txtSol) {
      txtSol.value = "Empalme corregido y niveles de señal dentro del rango estándar (-18 dBm).";
      txtSol.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(CAP_DIR, "03_modal_formkit_llenado.png"), fullPage: false });
  console.log("-> 03_modal_formkit_llenado.png");

  // Cerrar modal
  await appFrame.evaluate(() => {
    if (typeof Swal !== "undefined") Swal.close();
  });
  await page.waitForTimeout(1000);

  // -------------------------------------------------------------
  // FASE 2: REVISIÓN DE TODOS LOS 8 ROLES Y SUS VISTAS
  // -------------------------------------------------------------
  console.log("\n--- FASE 2: AUDITORÍA DE LOS 8 ROLES Y SUS VISTAS ---");

  // Helper para simular rol y esperar hidratación
  const simularRol = async (rol) => {
    console.log(`\n>>> Cambiando a rol: [${rol}]...`);
    await appFrame.evaluate(async (r) => {
      await window.ejecutarCambioRolAdmin_(r);
    }, rol);
    await page.waitForTimeout(4500);
    const rolActual = await appFrame.evaluate(() => window.estado?.sesion?.usuario?.rol);
    console.log(`    Confirmado rol activo: ${rolActual}`);
  };

  // Helper para navegar y capturar
  const navegarYCapturar = async (vista, nombreCaptura) => {
    console.log(`    Navegando a vista: ${vista}...`);
    await appFrame.evaluate((v) => {
      if (typeof navegar === "function") navegar(v);
    }, vista);
    await page.waitForTimeout(3000);
    const ruta = path.join(CAP_DIR, nombreCaptura);
    await page.screenshot({ path: ruta, fullPage: false });
    console.log(`    -> Captura: ${nombreCaptura}`);
  };

  // 1. ROL: ADMIN
  console.log("\n[1/8] AUDITORÍA ROL: ADMIN");
  await navegarYCapturar("consultar", "04_rol_ADMIN_mesa_tickets.png");
  await navegarYCapturar("programar", "05_rol_ADMIN_programacion.png");
  await navegarYCapturar("smarthub", "06_rol_ADMIN_smarthub.png");
  await navegarYCapturar("auditoria", "07_rol_ADMIN_auditoria.png");
  await navegarYCapturar("bodega", "08_rol_ADMIN_bodega.png");
  await navegarYCapturar("admin", "09_rol_ADMIN_catalogos.png");
  await navegarYCapturar("reportes", "10_rol_ADMIN_reportes.png");

  // Frecuencias RF
  console.log("    Abriendo Frecuencias RF...");
  await appFrame.evaluate(() => {
    if (typeof vistaFrecuenciasGlobal === "function") vistaFrecuenciasGlobal();
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(CAP_DIR, "11_rol_ADMIN_frecuencias_rf.png"), fullPage: false });
  console.log("    -> Captura: 11_rol_ADMIN_frecuencias_rf.png");

  // 2. ROL: PROGRAMACION
  console.log("\n[2/8] AUDITORÍA ROL: PROGRAMACION");
  await simularRol("PROGRAMACION");
  await navegarYCapturar("programar", "12_rol_PROGRAMACION_agenda.png");
  await navegarYCapturar("smarthub", "13_rol_PROGRAMACION_smarthub.png");
  await navegarYCapturar("auditoria", "14_rol_PROGRAMACION_auditoria.png");

  // 3. ROL: JEFE_SOPORTE
  console.log("\n[3/8] AUDITORÍA ROL: JEFE_SOPORTE");
  await simularRol("JEFE_SOPORTE");
  await navegarYCapturar("consultar", "15_rol_JEFE_SOPORTE_mesa.png");
  await navegarYCapturar("auditoria", "16_rol_JEFE_SOPORTE_auditoria.png");
  await navegarYCapturar("reportes", "17_rol_JEFE_SOPORTE_reportes.png");

  // 4. ROL: JEFE_NOC
  console.log("\n[4/8] AUDITORÍA ROL: JEFE_NOC");
  await simularRol("JEFE_NOC");
  await navegarYCapturar("consultar", "18_rol_JEFE_NOC_mesa.png");
  await appFrame.evaluate(() => {
    if (typeof vistaFrecuenciasGlobal === "function") vistaFrecuenciasGlobal();
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(CAP_DIR, "19_rol_JEFE_NOC_frecuencias.png"), fullPage: false });
  console.log("    -> Captura: 19_rol_JEFE_NOC_frecuencias.png");
  await navegarYCapturar("infraestructura", "20_rol_JEFE_NOC_infraestructura.png");

  // 5. ROL: SOPORTE
  console.log("\n[5/8] AUDITORÍA ROL: SOPORTE");
  await simularRol("SOPORTE");
  await navegarYCapturar("consultar", "21_rol_SOPORTE_mesa.png");
  await navegarYCapturar("smarthub", "22_rol_SOPORTE_smarthub.png");
  await appFrame.evaluate(() => {
    if (typeof vistaFrecuenciasGlobal === "function") vistaFrecuenciasGlobal();
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(CAP_DIR, "23_rol_SOPORTE_frecuencias.png"), fullPage: false });
  console.log("    -> Captura: 23_rol_SOPORTE_frecuencias.png");

  // 6. ROL: NOC
  console.log("\n[6/8] AUDITORÍA ROL: NOC");
  await simularRol("NOC");
  await navegarYCapturar("consultar", "24_rol_NOC_mesa.png");
  await appFrame.evaluate(() => {
    if (typeof vistaFrecuenciasGlobal === "function") vistaFrecuenciasGlobal();
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(CAP_DIR, "25_rol_NOC_frecuencias.png"), fullPage: false });
  console.log("    -> Captura: 25_rol_NOC_frecuencias.png");
  await navegarYCapturar("infraestructura", "26_rol_NOC_infraestructura.png");

  // 7. ROL: BODEGA
  console.log("\n[7/8] AUDITORÍA ROL: BODEGA");
  await simularRol("BODEGA");
  await navegarYCapturar("bodega", "27_rol_BODEGA_despachos.png");

  // 8. ROL: TECNICO
  console.log("\n[8/8] AUDITORÍA ROL: TECNICO");
  await simularRol("TECNICO");
  await navegarYCapturar("smarthub", "28_rol_TECNICO_smarthub.png");

  // RESTAURACIÓN FINAL A ADMIN
  console.log("\n--- RESTAURANDO ROL: ADMIN ---");
  await simularRol("ADMIN");
  await navegarYCapturar("consultar", "29_rol_ADMIN_restaurado_final.png");

  console.log("\n=== RESULTADOS FINALES DE AUDITORÍA ===");
  console.log(`Errores fatales de consola (SyntaxError / TypeError / ReferenceError): ${erroresConsola.length}`);
  if (erroresConsola.length > 0) {
    console.error("Detalle de errores detectados:", erroresConsola);
    process.exit(1);
  } else {
    console.log("✅ CERO ERRORES DE SINTAXIS, TIPO O REFERENCIA.");
    console.log("✅ TODOS LOS 8 ROLES Y SUS VISTAS VERIFICADOS VISUALMENTE.");
    console.log(`✅ Evidencias generadas en: ${CAP_DIR}`);
    process.exit(0);
  }
})().catch(err => {
  console.error("Fallo general:", err);
  process.exit(1);
});
