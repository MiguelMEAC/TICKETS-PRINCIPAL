const { chromium } = require("playwright");
const fs = require("fs");

const CAP_DIR = "capturas/100_auditoria_transversal_final";
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  console.log("=== INICIANDO AUDITORÍA TRANSVERSAL FINAL MULTI-DISPOSITIVO (FASE 4) ===");
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const context = browser.contexts()[0];
  const page = context.pages()[0];

  const criticalErrors = [];
  page.on("console", msg => {
    if (msg.type() === "error") {
      const txt = msg.text();
      // Excluir report-only de CSP de la plataforma de Google
      if (txt.includes("Content Security Policy directive") || txt.includes("violates the following report-only")) {
        return;
      }
      criticalErrors.push(txt);
    }
  });

  await page.bringToFront();
  console.log("1. Recargando página dev para prueba transversal...");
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

  const vistas = [
    { id: "consultar", nombre: "1_Mesa_Tickets", yCursor: 210 },
    { id: "programacion", nombre: "2_Programacion", yCursor: 260 },
    { id: "smarthub", nombre: "3_SmartHub", yCursor: 310 },
    { id: "auditoria", nombre: "4_Auditoria", yCursor: 360 }
  ];

  for (const v of vistas) {
    console.log(`\n>>> AUDITANDO VISTA TRANSVERSAL: ${v.nombre} <<<`);
    await appFrame.evaluate(({ id, y, nombre }) => {
      window.moverCursorVisual(140, y, `👉 ${nombre}`);
      if (typeof navegar === "function") navegar(id);
    }, { id: v.id, y: v.yCursor, nombre: v.nombre });
    await page.waitForTimeout(3500);

    // 1. Escritorio (1440x900)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${CAP_DIR}/${v.nombre}_escritorio_1440x900.png`, fullPage: false });
    console.log(`Captura guardada: ${CAP_DIR}/${v.nombre}_escritorio_1440x900.png`);

    // 2. Tablet (768x1024)
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${CAP_DIR}/${v.nombre}_tablet_768x1024.png`, fullPage: false });
    console.log(`Captura guardada: ${CAP_DIR}/${v.nombre}_tablet_768x1024.png`);

    // 3. Móvil (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${CAP_DIR}/${v.nombre}_movil_390x844.png`, fullPage: false });
    console.log(`Captura guardada: ${CAP_DIR}/${v.nombre}_movil_390x844.png`);
  }

  // Restaurar resolución de escritorio
  await page.setViewportSize({ width: 1440, height: 900 });

  // Inspección de Consola
  console.log("\n=== INSPECCIÓN FINAL DE CONSOLA TRANSVERSAL ===");
  console.log("Errores críticos de aplicación:", criticalErrors.length);
  if (criticalErrors.length > 0) {
    console.error("Errores:", criticalErrors);
  }

  const exito = criticalErrors.length === 0;
  console.log("\n=======================================================");
  console.log("RESULTADO AUDITORÍA TRANSVERSAL:", exito ? "100% EXITOSA (CERO ERRORES)" : "FALLIDA");
  console.log("=======================================================");

  process.exit(exito ? 0 : 1);
})();
