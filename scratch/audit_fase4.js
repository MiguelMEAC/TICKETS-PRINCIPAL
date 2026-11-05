const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const CAP_DIR = path.resolve(__dirname, "../capturas/126_migracion_tailwind_fase4_purga_css_components");
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  const consoleErrors = [];
  try {
    console.log("Conectando a Edge Debug en puerto 9222...");
    const browser = await chromium.connectOverCDP("http://localhost:9222");
    const context = browser.contexts()[0];
    const page = context.pages()[0];

    page.on("console", msg => {
      const type = msg.type();
      const text = msg.text();
      // Filtrar ruidos de Google Analytics o gapi no fatales
      if (type === "error" || /Uncaught|SyntaxError|TypeError|ReferenceError/i.test(text)) {
        if (!text.includes("favicon") && !text.includes("net::ERR_") && !text.includes("clarity")) {
          consoleErrors.push(`[CONSOLE ${type.toUpperCase()}] ${text}`);
        }
      }
    });

    page.on("pageerror", err => {
      consoleErrors.push(`[PAGE CRASH] ${err.message}`);
    });

    await page.setViewportSize({ width: 1366, height: 900 });

    // Mock local de Tailwind CDN si está disponible
    const tailwindPath = path.resolve(__dirname, "tailwind.cdn.js");
    if (fs.existsSync(tailwindPath)) {
      const tailwindCode = fs.readFileSync(tailwindPath, "utf8");
      await page.route("**/cdn.tailwindcss.com**", route => {
        route.fulfill({ status: 200, contentType: "application/javascript", body: tailwindCode });
      });
    }

    console.log("Recargando Web App en GAS (ignoreCache: true)...");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(6000);

    let appFrame = page.frames().find(f => f.name() === "userHtmlFrame");
    if (!appFrame) {
      throw new Error("No se encontró el iframe userHtmlFrame");
    }

    // Esperar inicialización de la app
    await appFrame.waitForFunction(() => typeof window.navegar === "function", { timeout: 15000 });
    console.log("App cargada y lista para navegación.");

    // 1. MESA DE TICKETS (CONSULTAR)
    console.log("1. Navegando a Mesa de Tickets...");
    await appFrame.evaluate(async () => {
      await window.navegar("consultar");
    });
    await page.waitForTimeout(3500);
    const p1 = path.join(CAP_DIR, "01_mesa_tickets.png");
    await page.screenshot({ path: p1 });
    console.log("Guardado:", p1);

    // 2. PROGRAMACIÓN & AGENDA
    console.log("2. Navegando a Programación & Agenda...");
    await appFrame.evaluate(async () => {
      await window.navegar("programar");
    });
    await page.waitForTimeout(3500);
    const p2 = path.join(CAP_DIR, "02_programacion_agenda.png");
    await page.screenshot({ path: p2 });
    console.log("Guardado:", p2);

    // 3. SMARTHUB CUADRILLAS
    console.log("3. Navegando a SmartHub Cuadrillas...");
    await appFrame.evaluate(async () => {
      await window.navegar("smarthub");
    });
    await page.waitForTimeout(3500);
    const p3 = path.join(CAP_DIR, "03_smarthub_cuadrillas.png");
    await page.screenshot({ path: p3 });
    console.log("Guardado:", p3);

    // 4. AUDITORÍA & CIERRES
    console.log("4. Navegando a Auditoría & Cierres...");
    await appFrame.evaluate(async () => {
      await window.navegar("auditoria");
    });
    await page.waitForTimeout(3500);
    const p4 = path.join(CAP_DIR, "04_auditoria_cierres.png");
    await page.screenshot({ path: p4 });
    console.log("Guardado:", p4);

    // 5. CATÁLOGOS / ADMIN CRUD
    console.log("5. Navegando a Catálogos Admin...");
    await appFrame.evaluate(async () => {
      await window.navegar("admin");
    });
    await page.waitForTimeout(3000);
    const p5 = path.join(CAP_DIR, "05_admin_catalogos.png");
    await page.screenshot({ path: p5 });
    console.log("Guardado:", p5);

    // 6. MODULO FRECUENCIAS RF (modal de nodo)
    console.log("6. Abriendo Modal de Frecuencias Nodo...");
    await appFrame.evaluate(() => {
      if (typeof abrirModalFrecuenciasNodo === "function") {
        abrirModalFrecuenciasNodo("TORRE PLAYON");
      }
    });
    await page.waitForTimeout(4000);
    const p6 = path.join(CAP_DIR, "06_frecuencias_nodo.png");
    await page.screenshot({ path: p6 });
    console.log("Guardado:", p6);

    // Cerrar modal de frecuencias si está abierto
    await appFrame.evaluate(() => {
      if (typeof cerrarModalFrecuenciasNodo === "function") {
        cerrarModalFrecuenciasNodo();
      }
    });
    await page.waitForTimeout(500);

    console.log("\n==========================================");
    console.log("REPORTE DE ERRORES DE CONSOLA TRAS FASE 4:");
    if (consoleErrors.length === 0) {
      console.log("✅ CERO ERRORES DE CONSOLA DETECTADOS!");
    } else {
      console.error("❌ ERRORES DE CONSOLA:", consoleErrors);
    }
    console.log("==========================================\n");

    process.exit(consoleErrors.length === 0 ? 0 : 1);
  } catch (err) {
    console.error("Error fatal en audit_fase4.js:", err);
    process.exit(1);
  }
})();
