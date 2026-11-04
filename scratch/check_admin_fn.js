const { getAppFrame } = require("./cdp_helper.js");

(async () => {
  const { browser, appFrame } = await getAppFrame();
  const res = await appFrame.evaluate(async () => {
    return await window.api("listarEntidadAdminPaginado", "Frecuencias_Nodos", { pagina: 1, limite: 2 });
  });
  console.log("Admin headers/items:", JSON.stringify(res, null, 2));
  process.exit(0);
})();
