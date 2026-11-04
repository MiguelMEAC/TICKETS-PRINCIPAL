const { getAppFrame } = require("./cdp_helper.js");

(async () => {
  const { browser, appFrame } = await getAppFrame();
  
  console.log("1. Apagando FRQ-0001...");
  const res1 = await appFrame.evaluate(async () => {
    const cRes = await window.api("cambiarEstadoRadioAP", "FRQ-0001", "NO");
    const fRes = await window.api("obtenerFrecuenciasPorNodo");
    const ap = fRes.frecuencias?.find(f => f.frecuencia_id === "FRQ-0001");
    return { cRes, ap };
  });
  console.log("Resultado paso 1 (Apagar):", JSON.stringify(res1, null, 2));

  console.log("\n2. Encendiendo FRQ-0001...");
  const res2 = await appFrame.evaluate(async () => {
    const cRes = await window.api("cambiarEstadoRadioAP", "FRQ-0001", "SI");
    const fRes = await window.api("obtenerFrecuenciasPorNodo");
    const ap = fRes.frecuencias?.find(f => f.frecuencia_id === "FRQ-0001");
    return { cRes, ap };
  });
  console.log("Resultado paso 2 (Encender):", JSON.stringify(res2, null, 2));

  process.exit(0);
})();
