const { chromium } = require("playwright");

(async () => {
  console.log("Conectando al navegador Chrome en vivo...");
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const context = browser.contexts()[0];
  const page = context.pages()[0];

  // Traer la ventana de Chrome al frente visible
  await page.bringToFront();
  console.log("Ventana traída al frente visible del usuario.");

  // Obtener frame de la aplicación
  let appFrame = page.frames().find(f => f.name() === "userHtmlFrame");
  if (!appFrame) {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);
    appFrame = page.frames().find(f => f.name() === "userHtmlFrame");
  }

  if (!appFrame) {
    console.error("No se encontró appFrame");
    process.exit(1);
  }

  // Inyectar cursor visible en pantalla para que el usuario vea exactamente qué hace el agente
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

      // Label indicador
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

  async function clickVisible(selector, descripcion) {
    try {
      const bbox = await appFrame.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, selector);

      if (bbox) {
        await appFrame.evaluate(({ x, y, desc }) => {
          window.moverCursorVisual(x, y, desc);
        }, { x: bbox.x, y: bbox.y, desc: descripcion });
        await page.waitForTimeout(400);

        await appFrame.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (el) el.click();
        }, selector);
      }
    } catch (e) {
      console.log("Error clickVisible:", e.message);
    }
  }

  // ==========================================
  // PASO 1: DEMOSTRACIÓN EN VIVO - FRECUENCIAS & AP TOGGLE
  // ==========================================
  console.log("\n>>> MOVIÉNDOSE A GESTIÓN DE FRECUENCIAS...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(120, 420, "👉 Navegando a Frecuencias");
    if (typeof navegar === "function") navegar("frecuencias");
  });
  await page.waitForTimeout(3000);

  // Seleccionar nodo
  console.log(">>> Seleccionando nodo en el visualizador...");
  await appFrame.evaluate(async () => {
    const select = document.getElementById("selNodoVisualizadorRF");
    if (select && select.options.length > 1) {
      // Tomar primer nodo con opciones
      for (let i = 1; i < select.options.length; i++) {
        if (select.options[i].value) {
          select.selectedIndex = i;
          await cambiarNodoSeleccionadoRF(select.options[i].value);
          break;
        }
      }
    }
  });
  await page.waitForTimeout(2500);

  // Buscar el primer botón de conmutación de AP
  console.log(">>> Localizando botón de conmutador de AP...");
  const btnToggleSelector = "button[onclick*='conmutarEstadoRadioUI_']";
  
  // Apagar AP
  console.log(">>> Haciendo clic en APAGAR AP en vivo...");
  await clickVisible(btnToggleSelector, "⚡ CLIC: Apagar AP");
  await page.waitForTimeout(4000);

  // Encender AP de vuelta
  console.log(">>> Haciendo clic en ENCENDER AP en vivo...");
  await clickVisible(btnToggleSelector, "⚡ CLIC: Encender AP");
  await page.waitForTimeout(4000);

  // ==========================================
  // PASO 2: DEMOSTRACIÓN EN VIVO - MESA DE TICKETS
  // ==========================================
  console.log("\n>>> MOVIÉNDOSE A MESA DE TICKETS...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(120, 200, "👉 Mesa de Tickets");
    if (typeof navegar === "function") navegar("consultar");
  });
  await page.waitForTimeout(3000);

  // Scroll suave por los tickets
  console.log(">>> Recorriendo tickets en vivo...");
  for (let s = 0; s < 4; s++) {
    await appFrame.evaluate((s) => {
      window.scrollBy({ top: 350, behavior: "smooth" });
      window.moverCursorVisual(400, 200 + (s * 80), "🔍 Inspeccionando Tarjeta");
    }, s);
    await page.waitForTimeout(1000);
  }

  // ==========================================
  // PASO 3: DEMOSTRACIÓN EN VIVO - PROGRAMACIÓN & AGENDA
  // ==========================================
  console.log("\n>>> MOVIÉNDOSE A PROGRAMACIÓN & AGENDA...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(120, 250, "👉 Programación");
    if (typeof navegar === "function") navegar("programacion");
  });
  await page.waitForTimeout(3000);

  // Alternar vista Kanban y Bento
  console.log(">>> Probando alternador de vistas Bento / Kanban...");
  await clickVisible("button:has-text('Kanban'), button[onclick*='kanban'], #btnModoKanban", "📑 Modo Kanban");
  await page.waitForTimeout(2000);
  await clickVisible("button:has-text('Bento'), button[onclick*='tarjetas'], #btnModoBento", "🍱 Modo Bento");
  await page.waitForTimeout(2000);

  // ==========================================
  // PASO 4: DEMOSTRACIÓN EN VIVO - SMARTHUB CUADRILLAS
  // ==========================================
  console.log("\n>>> MOVIÉNDOSE A SMARTHUB CUADRILLAS...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(120, 300, "👉 SmartHub Cuadrillas");
    if (typeof navegar === "function") navegar("smarthub");
  });
  await page.waitForTimeout(3000);

  for (let s = 0; s < 2; s++) {
    await appFrame.evaluate((s) => {
      window.scrollBy({ top: 300, behavior: "smooth" });
      window.moverCursorVisual(500, 250 + (s * 100), "👷 Inspeccionando Cuadrilla");
    }, s);
    await page.waitForTimeout(1000);
  }

  // ==========================================
  // PASO 5: DEMOSTRACIÓN EN VIVO - AUDITORÍA & CIERRES
  // ==========================================
  console.log("\n>>> MOVIÉNDOSE A AUDITORÍA & CIERRES...");
  await appFrame.evaluate(() => {
    window.moverCursorVisual(120, 350, "👉 Auditoría & Cierres");
    if (typeof navegar === "function") navegar("auditoria");
  });
  await page.waitForTimeout(3000);

  // Volver a Mesa de Tickets
  await appFrame.evaluate(() => {
    window.moverCursorVisual(120, 200, "🏠 Inicio Mesa Tickets");
    if (typeof navegar === "function") navegar("consultar");
  });
  await page.waitForTimeout(2000);

  console.log("\n>>> DEMOSTRACIÓN EN VIVO COMPLETADA EXITOSAMENTE.");
  process.exit(0);
})();
