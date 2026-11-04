const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  let targetPage, appFrame;
  for (const p of browser.contexts()[0].pages()) {
    const f = p.frames().find(frame => frame.name() === "userHtmlFrame");
    if (f) {
      targetPage = p;
      appFrame = f;
      break;
    }
  }

  if (!appFrame) {
    console.error("userHtmlFrame no encontrado en ninguna página");
    process.exit(1);
  }

  console.log(`Frame encontrado en página: ${targetPage.url()}`);
  const rolInicial = await appFrame.evaluate(() => window.estado?.sesion?.usuario?.rol);
  console.log("Rol inicial:", rolInicial);

  console.log("Simulando rol PROGRAMACION...");
  await appFrame.evaluate(async () => {
    await window.ejecutarCambioRolAdmin_("PROGRAMACION");
  });
  await targetPage.waitForTimeout(4000);

  const rolNuevo = await appFrame.evaluate(() => window.estado?.sesion?.usuario?.rol);
  console.log("Rol tras simulación:", rolNuevo);

  console.log("Restaurando rol ADMIN...");
  await appFrame.evaluate(async () => {
    await window.ejecutarCambioRolAdmin_("ADMIN");
  });
  await targetPage.waitForTimeout(4000);

  const rolRestaurado = await appFrame.evaluate(() => window.estado?.sesion?.usuario?.rol);
  console.log("Rol restaurado:", rolRestaurado);

  process.exit(0);
})();
