const { getAppFrame } = require("./cdp_helper");
const fs = require("fs");
const path = require("path");

const CAP_DIR = path.resolve(__dirname, "../capturas/127_frecuencias_click_arco_y_creacion");
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  const consoleErrors = [];
  try {
    console.log("Conectando a Edge Debug en puerto 9222...");
    const { page, appFrame } = await getAppFrame();

    page.on("console", msg => {
      const type = msg.type();
      const text = msg.text();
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

    console.log("Recargando Web App en GAS para tomar los últimos cambios...");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(6000);

    let freshFrame = page.frames().find(f => f.name() === "userHtmlFrame");
    if (!freshFrame) throw new Error("No se encontró userHtmlFrame tras recarga");

    await freshFrame.waitForFunction(() => typeof window.navegar === "function", { timeout: 15000 });

    // -------------------------------------------------------------
    // PRUEBA 1: CLIC EN ARCO ABRE EL MODAL DEL AP CORRESPONDIENTE
    // -------------------------------------------------------------
    console.log("\n--- PRUEBA 1: ABRIR MODAL DE FRECUENCIAS Y CLIC EN ARCO ---");
    await freshFrame.evaluate(() => {
      abrirModalFrecuenciasNodo("TORRE PLAYON");
    });

    // Esperar carga de AirView y tarjetas
    console.log("Esperando carga completa de AirView...");
    for (let i = 0; i < 25; i++) {
      await page.waitForTimeout(1000);
      const ready = await freshFrame.evaluate(() => {
        const svg = document.querySelector("#contenedorPistasEspectro svg");
        const cards = document.getElementById("contenedorTarjetasFrecuenciasMovil");
        return !!svg && cards && !cards.innerText.includes("Cargando");
      });
      if (ready) {
        console.log(`AirView cargado tras ${i + 1}s`);
        break;
      }
    }

    const p1 = path.join(CAP_DIR, "01_frecuencias_airview_cargado.png");
    await page.screenshot({ path: p1 });
    console.log("Guardado:", p1);

    // Obtener la posición de un arco en el AirView
    const arcoInfo = await freshFrame.evaluate(() => {
      const gs = document.querySelectorAll("#contenedorPistasEspectro svg g[data-frec-id]");
      if (gs.length === 0) return null;
      // Tomamos el segundo arco para variar
      const targetG = gs.length > 1 ? gs[1] : gs[0];
      const r = targetG.getBoundingClientRect();
      return {
        frecId: targetG.getAttribute("data-frec-id"),
        x: r.x + r.width / 2,
        y: r.y + r.height / 2,
        title: targetG.querySelector("title") ? targetG.querySelector("title").textContent : ""
      };
    });
    console.log("Arco objetivo seleccionado:", arcoInfo);

    if (!arcoInfo) throw new Error("No se encontraron arcos con data-frec-id en el AirView");

    // Realizar CLIC REAL DE RATÓN en el arco
    console.log(`Haciendo clic real de ratón en arco ${arcoInfo.frecId} en (${arcoInfo.x}, ${arcoInfo.y})...`);
    await page.mouse.click(arcoInfo.x, arcoInfo.y);
    await page.waitForTimeout(1500);

    const modalAPInfo = await freshFrame.evaluate(() => {
      const modal = document.getElementById("modalFormularioFrecuencia");
      const isVisible = modal && !modal.classList.contains("hidden");
      const titulo = document.getElementById("lblTituloFormFrec")?.textContent || "";
      const apNombre = document.getElementById("frecForm_ap")?.value || "";
      const frec = document.getElementById("frecForm_frec")?.value || "";
      const canal = document.getElementById("frecForm_canal")?.value || "";
      return { isVisible, titulo, apNombre, frec, canal };
    });
    console.log("Estado del modal de edición de AP tras clic en arco:", modalAPInfo);

    const p2 = path.join(CAP_DIR, "02_modal_ap_abierto_desde_arco.png");
    await page.screenshot({ path: p2 });
    console.log("Guardado:", p2);

    if (!modalAPInfo.isVisible) {
      throw new Error("FALLO: El clic en el arco NO abrió el modal del AP");
    }

    // Cerrar el modal de edición
    await freshFrame.evaluate(() => {
      cerrarFormularioFrecuencia_();
    });
    await page.waitForTimeout(600);

    // -------------------------------------------------------------
    // PRUEBA 2: CUANDO NO TIENE AP, EL TEXTO/BOTÓN ABRE MODAL DE CREACIÓN
    // -------------------------------------------------------------
    console.log("\n--- PRUEBA 2: TEXTO DE AGREGAR AP ABRE MODAL DE CREACIÓN ---");
    // Simulamos una torre vacía en memoria para probar el render de estado vacío
    await freshFrame.evaluate(() => {
      estadoFrecuenciasRF_.nodoActual = "TORRE NUEVA VACIA";
      estadoFrecuenciasRF_.enlaces = [];
      const lblHeader = document.getElementById("lblNombreTorreHeader");
      if (lblHeader) lblHeader.textContent = "TORRE NUEVA VACIA";
      renderizarCampanasAirViewRF_([], true);
      renderizarPistasYTablaRF_();
    });
    await page.waitForTimeout(1000);

    const p3 = path.join(CAP_DIR, "03_estado_vacio_sin_aps.png");
    await page.screenshot({ path: p3 });
    console.log("Guardado:", p3);

    // Probar clic en el botón "+ Agregar el primer radio AP/PTP a esta torre" dentro del AirView
    const btnVacioPos = await freshFrame.evaluate(() => {
      const btn = document.querySelector("#contenedorPistasEspectro button");
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: btn.textContent };
    });
    console.log("Botón vacío en AirView:", btnVacioPos);

    if (btnVacioPos) {
      console.log(`Haciendo clic real de ratón en el botón de agregar AP en (${btnVacioPos.x}, ${btnVacioPos.y})...`);
      await page.mouse.click(btnVacioPos.x, btnVacioPos.y);
      await page.waitForTimeout(1000);

      const modalCreacionInfo = await freshFrame.evaluate(() => {
        const modal = document.getElementById("modalFormularioFrecuencia");
        const isVisible = modal && !modal.classList.contains("hidden");
        const titulo = document.getElementById("lblTituloFormFrec")?.textContent || "";
        const nodo = document.getElementById("frecForm_nodo")?.value || "";
        const id = document.getElementById("frecForm_id")?.value || "";
        return { isVisible, titulo, nodo, id };
      });
      console.log("Estado del modal de creación tras clic en texto/botón vacío:", modalCreacionInfo);

      const p4 = path.join(CAP_DIR, "04_modal_creacion_abierto_desde_texto_vacio.png");
      await page.screenshot({ path: p4 });
      console.log("Guardado:", p4);

      if (!modalCreacionInfo.isVisible || modalCreacionInfo.id !== "") {
        throw new Error("FALLO: El clic en el texto/botón vacío no abrió el modal de creación");
      }

      // Cerrar modal de creación
      await freshFrame.evaluate(() => {
        cerrarFormularioFrecuencia_();
      });
      await page.waitForTimeout(500);
    }

    // Cerrar modal de frecuencias
    await freshFrame.evaluate(() => {
      cerrarModalFrecuenciasNodo();
    });
    await page.waitForTimeout(600);

    // -------------------------------------------------------------
    // SMOKE TEST TRANSVERSAL: 4 VISTAS PRINCIPALES
    // -------------------------------------------------------------
    console.log("\n--- SMOKE TEST TRANSVERSAL: 4 VISTAS PRINCIPALES ---");

    // 1. Mesa de Tickets
    console.log("1. Mesa de Tickets...");
    await freshFrame.evaluate(async () => { await window.navegar("consultar"); });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(CAP_DIR, "05_smoke_mesa_tickets.png") });

    // 2. Programación & Agenda
    console.log("2. Programación & Agenda...");
    await freshFrame.evaluate(async () => { await window.navegar("programar"); });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(CAP_DIR, "06_smoke_programacion.png") });

    // 3. SmartHub Cuadrillas
    console.log("3. SmartHub Cuadrillas...");
    await freshFrame.evaluate(async () => { await window.navegar("smarthub"); });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(CAP_DIR, "07_smoke_smarthub.png") });

    // 4. Auditoría & Cierres
    console.log("4. Auditoría & Cierres...");
    await freshFrame.evaluate(async () => { await window.navegar("auditoria"); });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(CAP_DIR, "08_smoke_auditoria.png") });

    console.log("\n==========================================");
    console.log("REPORTE DE ERRORES DE CONSOLA:");
    if (consoleErrors.length === 0) {
      console.log("✅ CERO ERRORES DE CONSOLA DETECTADOS!");
    } else {
      console.error("❌ ERRORES DE CONSOLA:", consoleErrors);
    }
    console.log("==========================================\n");

    process.exit(consoleErrors.length === 0 ? 0 : 1);
  } catch (err) {
    console.error("Error fatal en prueba:", err);
    process.exit(1);
  }
})();
