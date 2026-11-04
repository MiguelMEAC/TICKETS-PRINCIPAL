const { chromium } = require("playwright");
const fs = require("fs");

const CAP_DIR = "capturas/102_auditoria_iconos_proyecto";
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  console.log("=== INICIANDO SMOKE TEST TRANSVERSAL V102 (ICONOS & ESTÉTICA) ===");
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const context = browser.contexts()[0];
  const page = context.pages()[0];

  await page.bringToFront();
  console.log("Ventana traída al frente visible.");

  const consoleErrors = [];
  page.on("console", msg => {
    const type = msg.type();
    const text = msg.text();
    if (type === "error" && !text.includes("favicon") && !text.includes("ResizeObserver")) {
      consoleErrors.push(text);
      console.log(`[BROWSER ERROR] ${text}`);
    }
  });

  console.log("Recargando página dev...");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);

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

  // Inyectar cursor visual animado
  await appFrame.evaluate(() => {
    let cur = document.getElementById("agent-visual-cursor");
    if (!cur) {
      cur = document.createElement("div");
      cur.id = "agent-visual-cursor";
      cur.style.position = "fixed";
      cur.style.width = "22px";
      cur.style.height = "22px";
      cur.style.borderRadius = "50%";
      cur.style.backgroundColor = "rgba(239, 68, 68, 0.9)";
      cur.style.border = "2px solid #ffffff";
      cur.style.boxShadow = "0 0 14px rgba(239, 68, 68, 0.9), 0 0 4px #000";
      cur.style.pointerEvents = "none";
      cur.style.zIndex = "99999999";
      cur.style.transition = "transform 0.22s ease-out, background 0.15s ease";
      cur.style.transform = "translate(100px, 100px)";
      document.body.appendChild(cur);

      const lbl = document.createElement("div");
      lbl.id = "agent-visual-label";
      lbl.style.position = "absolute";
      lbl.style.left = "26px";
      lbl.style.top = "-2px";
      lbl.style.backgroundColor = "#0f172a";
      lbl.style.color = "#38bdf8";
      lbl.style.padding = "2px 8px";
      lbl.style.borderRadius = "6px";
      lbl.style.fontSize = "11px";
      lbl.style.fontWeight = "bold";
      lbl.style.fontFamily = "monospace";
      lbl.style.whiteSpace = "nowrap";
      lbl.style.border = "1px solid #38bdf8";
      lbl.textContent = "🤖 Antigravity AI";
      cur.appendChild(lbl);
    }

    window.moverCursorVisual = (x, y, accion = "") => {
      const c = document.getElementById("agent-visual-cursor");
      const l = document.getElementById("agent-visual-label");
      if (c) {
        c.style.transform = `translate(${x}px, ${y}px)`;
        if (accion) {
          c.style.backgroundColor = "rgba(34, 197, 94, 0.95)";
          if (l) l.textContent = "👆 " + accion;
        } else {
          c.style.backgroundColor = "rgba(239, 68, 68, 0.9)";
          if (l) l.textContent = "🤖 Antigravity AI";
        }
      }
    };
  });

  const sleep = ms => page.waitForTimeout(ms);

  // --- VISTA 1: MESA DE TICKETS ---
  console.log("1. Navegando a Mesa de Tickets...");
  await appFrame.evaluate(() => {
    moverCursorVisual(120, 30, "Mesa de Tickets");
    if (typeof navegar === "function") navegar("consultar");
  });
  await sleep(3000);

  // Verificar modo de vista
  const modoVista = await appFrame.evaluate(() => {
    return (window.dashboardTicketsState && window.dashboardTicketsState.vistaModo) || "desconocido";
  });
  console.log(`Modo de vista activo: ${modoVista}`);

  // Probar botón "+ Nuevo Ticket"
  console.log("Abriendo Modal '+ Nuevo Ticket'...");
  await appFrame.evaluate(() => {
    const btn = document.getElementById("btnCrearTicket");
    if (btn) {
      const rect = btn.getBoundingClientRect();
      moverCursorVisual(rect.left + rect.width / 2, rect.top + rect.height / 2, "Nuevo Ticket");
      btn.click();
    }
  });
  await sleep(2500);

  // Interacción en modal FormKit
  console.log("Interactuando con pills de Clasificación Operativa...");
  await appFrame.evaluate(() => {
    const pillInt = document.querySelector('.pill[data-value="INTERNO"]');
    if (pillInt) {
      const rect = pillInt.getBoundingClientRect();
      moverCursorVisual(rect.left + rect.width / 2, rect.top + rect.height / 2, "INT- Interno");
      pillInt.click();
    }
  });
  await sleep(1000);

  await appFrame.evaluate(() => {
    const pillCli = document.querySelector('.pill[data-value="CLIENTE"]');
    if (pillCli) {
      const rect = pillCli.getBoundingClientRect();
      moverCursorVisual(rect.left + rect.width / 2, rect.top + rect.height / 2, "OR- Cliente");
      pillCli.click();
    }
  });
  await sleep(1000);

  await appFrame.evaluate(() => {
    const pillEsc = document.querySelector('.pill[data-value="ESCUELA"]');
    if (pillEsc) {
      const rect = pillEsc.getBoundingClientRect();
      moverCursorVisual(rect.left + rect.width / 2, rect.top + rect.height / 2, "Escuela");
      pillEsc.click();
    }
  });
  await sleep(1000);

  await appFrame.evaluate(() => {
    const pillAlta = document.querySelector('.pill[data-value="Alta"]');
    if (pillAlta) {
      const rect = pillAlta.getBoundingClientRect();
      moverCursorVisual(rect.left + rect.width / 2, rect.top + rect.height / 2, "Prioridad Alta");
      pillAlta.click();
    }
  });
  await sleep(1000);

  await appFrame.evaluate(() => {
    const pill2 = document.querySelector('.pill[data-value="2"]');
    if (pill2) {
      const rect = pill2.getBoundingClientRect();
      moverCursorVisual(rect.left + rect.width / 2, rect.top + rect.height / 2, "2 Técnicos");
      pill2.click();
    }
  });
  await sleep(1000);

  await page.screenshot({ path: `${CAP_DIR}/01_modal_nuevo_ticket_pills_esteticos.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/01_modal_nuevo_ticket_pills_esteticos.png`);

  // Cerrar modal ticket
  await appFrame.evaluate(() => {
    const btnCancel = document.querySelector(".btn-fk-cancel") || document.querySelector(".swal2-close");
    if (btnCancel) btnCancel.click();
    const modal = document.getElementById("modalTicket");
    if (modal) modal.classList.add("hidden");
  });
  await sleep(1500);

  await page.screenshot({ path: `${CAP_DIR}/02_mesa_tickets_tarjetas.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/02_mesa_tickets_tarjetas.png`);

  // --- VISTA 2: PROGRAMACIÓN & AGENDA ---
  console.log("2. Navegando a Programación & Agenda...");
  await appFrame.evaluate(() => {
    moverCursorVisual(220, 30, "Programación");
    if (typeof navegar === "function") navegar("programar");
  });
  await sleep(3000);

  await page.screenshot({ path: `${CAP_DIR}/03_programacion_agenda.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/03_programacion_agenda.png`);

  // --- VISTA 3: SMARTHUB CUADRILLAS ---
  console.log("3. Navegando a SmartHub Cuadrillas...");
  await appFrame.evaluate(() => {
    moverCursorVisual(340, 30, "SmartHub");
    if (typeof navegar === "function") navegar("smarthub");
  });
  await sleep(3000);

  await page.screenshot({ path: `${CAP_DIR}/04_smarthub_cuadrillas.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/04_smarthub_cuadrillas.png`);

  // --- VISTA 4: AUDITORÍA & CIERRES ---
  console.log("4. Navegando a Auditoría & Cierres...");
  await appFrame.evaluate(() => {
    moverCursorVisual(460, 30, "Auditoría");
    if (typeof navegar === "function") navegar("auditoria");
  });
  await sleep(3000);

  await page.screenshot({ path: `${CAP_DIR}/05_auditoria_cierres.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/05_auditoria_cierres.png`);

  // --- VISTA 5: FRECUENCIAS RF ---
  console.log("5. Navegando a Frecuencias RF...");
  await appFrame.evaluate(() => {
    moverCursorVisual(580, 30, "Frecuencias");
    if (typeof navegar === "function") navegar("frecuencias");
  });
  await sleep(3000);

  await page.screenshot({ path: `${CAP_DIR}/06_frecuencias_rf.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/06_frecuencias_rf.png`);

  // Volver a Mesa de Tickets
  await appFrame.evaluate(() => {
    moverCursorVisual(120, 30, "Mesa de Tickets");
    if (typeof navegar === "function") navegar("consultar");
  });
  await sleep(2000);

  console.log("=== RESUMEN DE CONSOLA ===");
  const syntaxOrTypeErrors = consoleErrors.filter(e =>
    e.includes("SyntaxError") || e.includes("TypeError") || e.includes("ReferenceError")
  );

  console.log(`Total errores de consola: ${consoleErrors.length}`);
  console.log(`Errores críticos (Syntax/Type/Reference): ${syntaxOrTypeErrors.length}`);

  if (syntaxOrTypeErrors.length > 0) {
    console.error("ERRORES CRÍTICOS ENCONTRADOS:", syntaxOrTypeErrors);
    process.exit(1);
  } else {
    console.log("¡CERO ERRORES CRÍTICOS! VERIFICACIÓN EXITOSA.");
  }
})();
