const { chromium } = require("playwright");
const fs = require("fs");

const CAP_DIR = "capturas/98_rediseno_stitch_mesa";
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  console.log("=== INICIANDO AUDITORÍA VISUAL Y FUNCIONAL MESA DE TICKETS (STITCH BENTO) ===");
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const context = browser.contexts()[0];
  const page = context.pages()[0];

  const consoleErrors = [];
  page.on("console", msg => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });

  await page.bringToFront();
  console.log("1. Recargando página en dev con ignoreCache: true...");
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

  // Inyectar cursor visible
  await appFrame.evaluate(() => {
    let cur = document.getElementById("agent-visual-cursor");
    if (!cur) {
      cur = document.createElement("div");
      cur.id = "agent-visual-cursor";
      cur.style.position = "fixed";
      cur.style.width = "22px";
      cur.style.height = "22px";
      cur.style.borderRadius = "50%";
      cur.style.backgroundColor = "rgba(239, 68, 68, 0.85)";
      cur.style.border = "2px solid #ffffff";
      cur.style.boxShadow = "0 0 14px rgba(239, 68, 68, 0.9), 0 0 4px #000";
      cur.style.pointerEvents = "none";
      cur.style.zIndex = "9999999";
      cur.style.transition = "transform 0.25s ease-out, background 0.15s ease";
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
          c.style.boxShadow = "0 0 20px rgba(34, 197, 94, 1)";
          if (l) l.textContent = accion;
          setTimeout(() => {
            c.style.backgroundColor = "rgba(239, 68, 68, 0.85)";
            c.style.boxShadow = "0 0 14px rgba(239, 68, 68, 0.9), 0 0 4px #000";
            if (l) l.textContent = "🤖 Antigravity AI";
          }, 600);
        }
      }
    };
  });

  // 1. Navegar a Mesa de Tickets
  console.log("2. Navegando a Mesa de Tickets...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(140, 210, "👉 Mesa de Tickets");
    if (typeof navegar === "function") navegar("consultar");
  });
  await page.waitForTimeout(3500);

  // Captura 1: Vista Escritorio (1440x900)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${CAP_DIR}/01_mesa_escritorio_1440x900.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/01_mesa_escritorio_1440x900.png`);

  // 2. Probar Filtros por Píldoras (Activas -> Pendientes -> Programadas -> Cerradas)
  console.log("3. Probando Píldoras de Filtro...");
  const tabs = ["activas", "pendientes", "programadas", "cerradas"];
  for (const tab of tabs) {
    await appFrame.evaluate((t) => {
      window.moverCursorVisual(300, 240, `🔍 Filtro: ${t}`);
      const btn = document.querySelector(`button[data-estado='${t}'], button[onclick*="${t}"]`);
      if (btn) btn.click();
      else if (typeof filtrarPorEstadoDashboard_ === "function") filtrarPorEstadoDashboard_(t);
    }, tab);
    await page.waitForTimeout(1500);
  }

  // Volver a 'activas'
  await appFrame.evaluate(() => {
    if (typeof filtrarPorEstadoDashboard_ === "function") filtrarPorEstadoDashboard_("activas");
  });
  await page.waitForTimeout(1500);

  // Captura 2: Filtro activo
  await page.screenshot({ path: `${CAP_DIR}/02_mesa_filtro_activo.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/02_mesa_filtro_activo.png`);

  // 3. Probar Modal '+ Nuevo Ticket'
  console.log("4. Probando Modal '+ Nuevo Ticket'...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(900, 90, "⚡ Click: + Nuevo Ticket");
    const btn = document.getElementById("btnCrearTicket");
    if (btn) btn.click();
  });
  await page.waitForTimeout(2000);

  // Captura 3: Modal Abierto
  await page.screenshot({ path: `${CAP_DIR}/03_modal_nuevo_ticket.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/03_modal_nuevo_ticket.png`);

  // Cerrar Modal
  await appFrame.evaluate(() => {
    window.moverCursorVisual(800, 150, "✕ Cerrar Modal");
    const btnCerrar = document.querySelector("#modalTicket button[onclick*='cerrar'], #modalTicket .btn-cerrar, #btnCerrarModalTicket");
    if (btnCerrar) btnCerrar.click();
    else {
      const modal = document.getElementById("modalTicket");
      if (modal) modal.classList.add("hidden");
    }
  });
  await page.waitForTimeout(1500);

  // 4. Vista Tablet (768x1024)
  console.log("5. Evaluando diseño responsivo Tablet (768x1024)...");
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${CAP_DIR}/04_mesa_tablet_768x1024.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/04_mesa_tablet_768x1024.png`);

  // 5. Vista Móvil (390x844 - iPhone 14 / estándar moderno)
  console.log("6. Evaluando diseño responsivo Móvil (390x844)...");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${CAP_DIR}/05_mesa_movil_390x844.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/05_mesa_movil_390x844.png`);

  // Restaurar resolución de escritorio
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1000);

  // 6. Inspección de Consola
  console.log("\n=== INSPECCIÓN FINAL DE CONSOLA ===");
  console.log("Total errores detectados:", consoleErrors.length);
  if (consoleErrors.length > 0) {
    console.error("Errores:", consoleErrors);
  }

  const exito = consoleErrors.length === 0;
  console.log("\n=======================================================");
  console.log("RESULTADO FASE 2 (MESA DE TICKETS):", exito ? "EXITOSA (0 ERRORES)" : "REQUIERE ATENCIÓN");
  console.log("=======================================================");

  process.exit(exito ? 0 : 1);
})();
