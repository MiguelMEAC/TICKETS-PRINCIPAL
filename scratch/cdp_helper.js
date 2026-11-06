const { chromium } = require("playwright");

async function getAppFrame() {
  const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  const ctx = browser.contexts()[0];
  let targetPage = ctx.pages().find(p => p.url().includes("AKfycbyBY1nud0r6oTbKxFbMqVs4EboXmFZf5nkysQT1o07m/dev")) || ctx.pages()[0];
  let appFrame = null;

  for (let i = 0; i < 20; i++) {
    appFrame = targetPage.frames().find(f => f.name() === "userHtmlFrame");
    if (appFrame) {
      const isReady = await appFrame.evaluate(() => typeof estado !== 'undefined' || typeof mostrarSelectorPerfiles_ !== 'undefined').catch(() => false);
      if (isReady) break;
    }
    await targetPage.waitForTimeout(1000);
  }

  if (!appFrame) {
    console.log("Recargando dev page...");
    await targetPage.reload({ waitUntil: "domcontentloaded" });
    await targetPage.waitForTimeout(6000);
    appFrame = targetPage.frames().find(f => f.name() === "userHtmlFrame");
  }

  return { browser, page: targetPage, appFrame };
}

module.exports = { getAppFrame };
