const { getAppFrame } = require("./cdp_helper.js");

(async () => {
  const { browser, appFrame } = await getAppFrame();
  const info = await appFrame.evaluate(async () => {
    // Call a gas function that reads the sheet headers and first row
    return await window.api("obtenerFrecuenciasPorNodo", "__DEBUG__HEADER_CHECK__");
  });
  console.log("Info:", JSON.stringify(info, null, 2));
  process.exit(0);
})();
