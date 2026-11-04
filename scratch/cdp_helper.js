const { chromium } = require("playwright");

async function getAppFrame() {
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const p0 = browser.contexts()[0].pages()[0];
  let appFrame = p0.frames().find(f => f.name() === "userHtmlFrame");
  if (!appFrame || !(await appFrame.evaluate(() => typeof window.api === "function").catch(() => false))) {
    await p0.bringToFront();
    await p0.reload({ waitUntil: "domcontentloaded" });
    await p0.waitForTimeout(5000);
    appFrame = p0.frames().find(f => f.name() === "userHtmlFrame");
  }
  return { browser, page: p0, appFrame };
}

module.exports = { getAppFrame };
