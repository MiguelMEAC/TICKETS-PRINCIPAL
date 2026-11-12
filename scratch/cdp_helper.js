const { chromium } = require("playwright");

async function getAppFrame() {
  const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  const ctx = browser.contexts()[0];
  let targetPage = ctx.pages().find(p => p.url().includes("AKfycbyBY1nud0r6oTbKxFbMqVs4EboXmFZf5nkysQT1o07m/dev")) || ctx.pages()[0];
  
  let appFrame = null;
  for (let i = 0; i < 5; i++) {
    appFrame = targetPage.frames().find(f => f.name() === "userHtmlFrame");
    if (appFrame) {
      const isReady = await appFrame.evaluate(() => typeof estado !== 'undefined').catch(() => false);
      if (isReady) return { browser, page: targetPage, appFrame };
    }
    await targetPage.waitForTimeout(1000);
  }

  // Si no está listo, recargar la página dev
  console.log("Recargando dev page...");
  await targetPage.reload({ waitUntil: "load" }).catch(() => {});
  await targetPage.waitForTimeout(3000);

  for (let i = 0; i < 15; i++) {
    appFrame = targetPage.frames().find(f => f.name() === "userHtmlFrame");
    if (appFrame) {
      const isReady = await appFrame.evaluate(() => typeof estado !== 'undefined').catch(() => false);
      if (isReady) return { browser, page: targetPage, appFrame };
    }
    await targetPage.waitForTimeout(1000);
  }

  return { browser, page: targetPage, appFrame };
}

module.exports = { getAppFrame };
