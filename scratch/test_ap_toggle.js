const { chromium } = require("playwright");

const DEV_URL = "https://script.google.com/macros/s/AKfycbyBY1nud0r6oTbKxFbMqVs4EboXmFZf5nkysQT1o07m/dev";

(async () => {
  console.log("Iniciando prueba de conmutador de estado AP (Activo <-> Desactivado)...");
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const page = browser.contexts()[0].pages()[0];

  const consoleErrors = [];
  page.on("console", msg => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });

  await page.bringToFront();
  if (!page.url().includes("/dev")) {
    console.log("Navegando a URL de desarrollo:", DEV_URL);
    await page.goto(DEV_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
  } else {
    console.log("Recargando página dev para tomar cambios de clasp...");
    await page.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
  }

  await page.waitForTimeout(6000);

  let appFrame = page.frames().find(f => f.name() === "userHtmlFrame");
  if (!appFrame) {
    for (let i = 0; i < 15; i++) {
      await page.waitForTimeout(1000);
      appFrame = page.frames().find(f => f.name() === "userHtmlFrame");
      if (appFrame) break;
    }
  }

  if (!appFrame) {
    console.error("ERROR: No se encontró el frame userHtmlFrame");
    process.exit(1);
  }

  console.log("Frame de la aplicación detectado correctamente.");

  // 1. Navegar a Frecuencias
  await appFrame.evaluate(async () => {
    if (typeof navegar === "function") {
      navegar("frecuencias");
    }
  });

  await page.waitForTimeout(4000);

  // 2. Obtener frecuencias del nodo seleccionado
  const estadoInicial = await appFrame.evaluate(async () => {
    const frecs = await window.api("obtenerFrecuenciasPorNodo");
    return {
      nodo: estadoFrecuenciasRF_?.nodoActual,
      total: frecs.total_enlaces,
      frecuencias: frecs.frecuencias?.slice(0, 5)
    };
  });

  console.log("Nodo actual:", estadoInicial.nodo);
  console.log("Total frecuencias en nodo:", estadoInicial.total);
  if (!estadoInicial.frecuencias || estadoInicial.frecuencias.length === 0) {
    console.error("ERROR: No hay frecuencias registradas para probar");
    process.exit(1);
  }

  const apTest = estadoInicial.frecuencias[0];
  const testId = apTest.frecuencia_id;
  console.log(`Probando AP: ${testId} (${apTest.ap_nombre}) | Estado actual: activo=${apTest.esta_activo}`);

  // 3. PASO 1: Desactivar AP (Activo -> Desactivado)
  console.log("\n--- PASO 1: Conmutar AP a DESACTIVADO (Apagar) ---");
  const resApagar = await appFrame.evaluate(async (id) => {
    return await window.api("cambiarEstadoRadioAP", id, "NO");
  }, testId);
  console.log("Respuesta de cambiarEstadoRadioAP (Apagar):", JSON.stringify(resApagar));

  // Refrescar vista
  await appFrame.evaluate(async (nodo) => {
    await cambiarNodoSeleccionadoRF(nodo);
  }, estadoInicial.nodo);

  await page.waitForTimeout(2000);

  // Verificar que el AP sigue en la lista pero ahora tiene esta_activo === false
  const estadoTrasApagar = await appFrame.evaluate(async (id) => {
    const frecs = await window.api("obtenerFrecuenciasPorNodo");
    const ap = frecs.frecuencias?.find(f => f.frecuencia_id === id);
    const btnTexto = document.querySelector(`button[onclick*="${id}"]`)?.textContent?.trim() || "";
    return { ap, btnTexto, total: frecs.total_enlaces };
  }, testId);

  console.log(`Resultado tras apagar: total=${estadoTrasApagar.total}, AP encontrado=${!!estadoTrasApagar.ap}, esta_activo=${estadoTrasApagar.ap?.esta_activo}, estado=${estadoTrasApagar.ap?.estado}, textoBtn=${estadoTrasApagar.btnTexto}`);

  await page.screenshot({ path: "capturas/93_auditoria_frecuencias_toggle_ap/01_ap_desactivado.png", fullPage: true });
  console.log("Captura guardada: capturas/93_auditoria_frecuencias_toggle_ap/01_ap_desactivado.png");

  // 4. PASO 2: Reactivar AP (Desactivado -> Activo)
  console.log("\n--- PASO 2: Conmutar AP a ACTIVADO (Encender) ---");
  const resEncender = await appFrame.evaluate(async (id) => {
    return await window.api("cambiarEstadoRadioAP", id, "SI");
  }, testId);
  console.log("Respuesta de cambiarEstadoRadioAP (Encender):", JSON.stringify(resEncender));

  // Refrescar vista
  await appFrame.evaluate(async (nodo) => {
    await cambiarNodoSeleccionadoRF(nodo);
  }, estadoInicial.nodo);

  await page.waitForTimeout(2000);

  const estadoTrasEncender = await appFrame.evaluate(async (id) => {
    const frecs = await window.api("obtenerFrecuenciasPorNodo");
    const ap = frecs.frecuencias?.find(f => f.frecuencia_id === id);
    const btnTexto = document.querySelector(`button[onclick*="${id}"]`)?.textContent?.trim() || "";
    return { ap, btnTexto, total: frecs.total_enlaces };
  }, testId);

  console.log(`Resultado tras encender: total=${estadoTrasEncender.total}, AP encontrado=${!!estadoTrasEncender.ap}, esta_activo=${estadoTrasEncender.ap?.esta_activo}, estado=${estadoTrasEncender.ap?.estado}, textoBtn=${estadoTrasEncender.btnTexto}`);

  await page.screenshot({ path: "capturas/93_auditoria_frecuencias_toggle_ap/02_ap_reactivado.png", fullPage: true });
  console.log("Captura guardada: capturas/93_auditoria_frecuencias_toggle_ap/02_ap_reactivado.png");

  // 5. Validar Errores de Consola
  console.log("\n--- Inspección de Consola ---");
  console.log("Errores detectados en consola:", consoleErrors.length);
  if (consoleErrors.length > 0) {
    console.error("Errores:", consoleErrors);
  }

  const exito = !estadoTrasApagar.ap.esta_activo && estadoTrasEncender.ap.esta_activo && estadoTrasApagar.total === estadoTrasEncender.total;
  console.log("\n==========================================");
  console.log("RESULTADO AUDITORÍA CONMUTADOR DE AP:", exito ? "EXITOSA (100% OPERATIVO)" : "FALLIDA");
  console.log("==========================================");

  process.exit(exito ? 0 : 1);
})();
