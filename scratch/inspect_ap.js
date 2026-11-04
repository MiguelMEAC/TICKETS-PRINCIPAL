const { getAppFrame } = require("./cdp_helper.js");

(async () => {
  const { browser, appFrame } = await getAppFrame();
  const rawAp = await appFrame.evaluate(async () => {
    const res = await window.api("obtenerFrecuenciasPorNodo");
    const ap = res.frecuencias?.find(f => f.frecuencia_id === "FRQ-0001");
    return { ap, total: res.total_enlaces };
  });
  console.log("Raw AP de obtenerFrecuenciasPorNodo:", JSON.stringify(rawAp, null, 2));
  process.exit(0);
})();
