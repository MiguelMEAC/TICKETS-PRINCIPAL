const { chromium } = require("playwright");

async function getAppFrame() {
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const page = browser.contexts()[0].pages()[0];
  let appFrame = page.frames().find(fr => fr.name() === "userHtmlFrame");
  let ok = false;
  if (appFrame) {
    try {
      ok = await appFrame.evaluate(() => typeof abrirModalFrecuenciasNodo === "function" || typeof window.navegar === "function");
    } catch (_) { ok = false; }
  }
  if (!appFrame || !ok) {
    console.log("Recargando página principal de GAS...");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(6000);
    appFrame = page.frames().find(fr => fr.name() === "userHtmlFrame");
  }
  return { browser, page, appFrame };
}

module.exports = { getAppFrame };
