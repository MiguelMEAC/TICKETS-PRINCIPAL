const { chromium } = require("playwright");
const fs = require("fs");

const CAP_DIR = "capturas/99_rediseno_programacion_smarthub";
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  console.log("=== INICIANDO AUDITORÍA PROGRAMACIÓN & AGENDA + SMARTHUB (FASE 3) ===");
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
  console.log("1. Recargando página dev...");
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

  // ==========================================
  // PROGRAMACIÓN & AGENDA
  // ==========================================
  console.log("2. Navegando a Programación & Agenda...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(140, 260, "👉 Programación & Agenda");
    if (typeof navegar === "function") navegar("programacion");
  });
  await page.waitForTimeout(4000);

  // Captura 1: Vista Escritorio Programación
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${CAP_DIR}/01_prog_escritorio_1440x900.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/01_prog_escritorio_1440x900.png`);

  // Probar Pestañas de Filtro de Despacho
  console.log("3. Probando tabs de despacho (Activas -> Por Despachar -> Programadas)...");
  const progTabs = ["todas", "pendientes", "programadas", "novedades"];
  for (const tab of progTabs) {
    await appFrame.evaluate((t) => {
      window.moverCursorVisual(350, 260, `📑 Tab: ${t}`);
      const btn = document.querySelector(`button[data-tab='${t}']`);
      if (btn) btn.click();
      else if (typeof filtrarTabProgramacion_ === "function") filtrarTabProgramacion_(t);
    }, tab);
    await page.waitForTimeout(1200);
  }

  // Volver a 'todas'
  await appFrame.evaluate(() => {
    if (typeof filtrarTabProgramacion_ === "function") filtrarTabProgramacion_("todas");
  });
  await page.waitForTimeout(1000);

  // Probar Drawer de Filtros de Programación
  console.log("4. Probando Drawer lateral de Filtros...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(1100, 210, "⚡ Abrir Filtros");
    const btn = document.getElementById("btnAbrirFiltrosProgramacion");
    if (btn) btn.click();
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${CAP_DIR}/02_prog_drawer_filtros.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/02_prog_drawer_filtros.png`);

  // Cerrar Drawer
  await appFrame.evaluate(() => {
    window.moverCursorVisual(1100, 50, "✕ Cerrar Drawer");
    if (typeof toggleDrawerFiltrosProgramacion_ === "function") toggleDrawerFiltrosProgramacion_(false);
  });
  await page.waitForTimeout(1000);

  // Probar Botón 'Bitácora en Vivo'
  console.log("5. Probando Bitácora de Despacho en Vivo...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(900, 70, "📜 Bitácora en Vivo");
    const btn = document.querySelector("button[onclick*='alternarBitacoraDespacho_']");
    if (btn) btn.click();
  });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${CAP_DIR}/03_prog_bitacora_modal.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/03_prog_bitacora_modal.png`);

  // Cerrar Bitácora
  await appFrame.evaluate(() => {
    const btnCerrar = document.querySelector("#modalBitacoraDespacho button[onclick*='cerrar'], #modalBitacoraDespacho .btn-cerrar");
    if (btnCerrar) btnCerrar.click();
    else {
      const modal = document.getElementById("modalBitacoraDespacho");
      if (modal) modal.classList.add("hidden");
    }
  });
  await page.waitForTimeout(1000);

  // Vista Tablet Programación (768x1024)
  console.log("6. Evaluando Programación en Tablet (768x1024)...");
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${CAP_DIR}/04_prog_tablet_768x1024.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/04_prog_tablet_768x1024.png`);

  // Vista Móvil Programación (390x844)
  console.log("7. Evaluando Programación en Móvil (390x844)...");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${CAP_DIR}/05_prog_movil_390x844.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/05_prog_movil_390x844.png`);

  // Restaurar resolución de escritorio para SmartHub
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1000);

  // ==========================================
  // SMARTHUB CUADRILLAS
  // ==========================================
  console.log("8. Navegando a SmartHub Cuadrillas...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(140, 310, "👉 SmartHub Cuadrillas");
    if (typeof navegar === "function") navegar("smarthub");
  });
  await page.waitForTimeout(4000);

  // Captura SmartHub Escritorio
  await page.screenshot({ path: `${CAP_DIR}/06_smarthub_escritorio_1440x900.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/06_smarthub_escritorio_1440x900.png`);

  // Scroll suave por las cuadrillas
  for (let s = 0; s < 3; s++) {
    await appFrame.evaluate((s) => {
      window.scrollBy({ top: 300, behavior: "smooth" });
      window.moverCursorVisual(600, 300 + (s * 80), "👷 Inspeccionando Cuadrilla");
    }, s);
    await page.waitForTimeout(1000);
  }

  // Captura SmartHub Móvil
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${CAP_DIR}/07_smarthub_movil_390x844.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/07_smarthub_movil_390x844.png`);

  // Restaurar escritorio
  await page.setViewportSize({ width: 1440, height: 900 });

  // 9. Inspección de Consola
  console.log("\n=== INSPECCIÓN FINAL DE CONSOLA ===");
  console.log("Total errores detectados:", consoleErrors.length);
  if (consoleErrors.length > 0) {
    console.error("Errores:", consoleErrors);
  }

  const exito = consoleErrors.length === 0;
  console.log("\n=======================================================");
  console.log("RESULTADO FASE 3 (PROGRAMACIÓN & SMARTHUB):", exito ? "EXITOSA (0 ERRORES)" : "REQUIERE ATENCIÓN");
  console.log("=======================================================");

  process.exit(exito ? 0 : 1);
})();
