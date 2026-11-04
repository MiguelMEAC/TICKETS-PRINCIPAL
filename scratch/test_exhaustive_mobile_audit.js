const { chromium } = require("playwright");
const fs = require("fs");

const CAP_DIR = "capturas/103_auditoria_exhaustiva_movil_todo";
if (!fs.existsSync(CAP_DIR)) {
  fs.mkdirSync(CAP_DIR, { recursive: true });
}

(async () => {
  console.log("=== INICIANDO AUDITORÍA EXHAUSTIVA MÓVIL Y MULTI-DISPOSITIVO ===");
  const browser = await chromium.connectOverCDP("http://localhost:9222");
  const context = browser.contexts()[0];
  const page = context.pages()[0];

  await page.bringToFront();
  console.log("Ventana traída al frente visible.");

  const consoleErrors = [];
  page.on("console", msg => {
    const type = msg.type();
    const text = msg.text();
    if (type === "error" && !text.includes("favicon") && !text.includes("ResizeObserver")) {
      consoleErrors.push(text);
      console.log(`[BROWSER ERROR] ${text}`);
    }
  });

  // Configurar Viewport Móvil estándar (iPhone 14 / Android estándar: 390x844)
  console.log("Configurando viewport móvil: 390x844...");
  await page.setViewportSize({ width: 390, height: 844 });

  console.log("Recargando página dev para tomar los estilos móviles actualizados...");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);

  let appFrame = page.frames().find(f => f.name() === "userHtmlFrame");
  if (!appFrame) {
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(1000);
      appFrame = page.frames().find(f => f.name() === "userHtmlFrame");
      if (appFrame) break;
    }
  }

  if (!appFrame) {
    console.error("ERROR: No se encontró appFrame");
    process.exit(1);
  }

  // Inyectar cursor visual animado en móvil
  await appFrame.evaluate(() => {
    let cur = document.getElementById("agent-visual-cursor");
    if (!cur) {
      cur = document.createElement("div");
      cur.id = "agent-visual-cursor";
      cur.style.position = "fixed";
      cur.style.width = "20px";
      cur.style.height = "20px";
      cur.style.borderRadius = "50%";
      cur.style.backgroundColor = "rgba(239, 68, 68, 0.9)";
      cur.style.border = "2px solid #ffffff";
      cur.style.boxShadow = "0 0 12px rgba(239, 68, 68, 0.9), 0 0 3px #000";
      cur.style.pointerEvents = "none";
      cur.style.zIndex = "99999999";
      cur.style.transition = "transform 0.2s ease-out, background 0.15s ease";
      cur.style.transform = "translate(50px, 50px)";
      document.body.appendChild(cur);

      const lbl = document.createElement("div");
      lbl.id = "agent-visual-label";
      lbl.style.position = "absolute";
      lbl.style.left = "24px";
      lbl.style.top = "-2px";
      lbl.style.backgroundColor = "#0f172a";
      lbl.style.color = "#38bdf8";
      lbl.style.padding = "2px 6px";
      lbl.style.borderRadius = "4px";
      lbl.style.fontSize = "10px";
      lbl.style.fontWeight = "bold";
      lbl.style.fontFamily = "monospace";
      lbl.style.whiteSpace = "nowrap";
      lbl.style.border = "1px solid #38bdf8";
      lbl.textContent = "🤖 Audit AI";
      cur.appendChild(lbl);
    }

    window.moverCursorVisual = (x, y, accion = "") => {
      const c = document.getElementById("agent-visual-cursor");
      const l = document.getElementById("agent-visual-label");
      if (c) {
        c.style.transform = `translate(${x}px, ${y}px)`;
        if (accion) {
          c.style.backgroundColor = "rgba(34, 197, 94, 0.95)";
          if (l) l.textContent = "👆 " + accion;
        } else {
          c.style.backgroundColor = "rgba(239, 68, 68, 0.9)";
          if (l) l.textContent = "🤖 Audit AI";
        }
      }
    };
  });

  const sleep = ms => page.waitForTimeout(ms);

  // =========================================================================
  // FASE 1: MESA DE TICKETS EN MÓVIL
  // =========================================================================
  console.log("--- 1. AUDITANDO MESA DE TICKETS EN MÓVIL (390x844) ---");
  await appFrame.evaluate(() => {
    moverCursorVisual(195, 40, "Mesa de Tickets");
    if (typeof navegar === "function") navegar("consultar");
  });
  await sleep(3500);

  // 1.1 Probar filtro rápido en móvil (swipeable tabs)
  console.log("Probando tabs de filtro rápido...");
  await appFrame.evaluate(() => {
    const tabCriticos = document.querySelector('.quick-view-pill[data-tab="criticos"]');
    if (tabCriticos) {
      const r = tabCriticos.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Tab Críticos");
      tabCriticos.click();
    }
  });
  await sleep(1500);

  await appFrame.evaluate(() => {
    const tabTodos = document.querySelector('.quick-view-pill[data-tab="todos"]');
    if (tabTodos) {
      const r = tabTodos.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Tab Todos");
      tabTodos.click();
    }
  });
  await sleep(1500);

  // 1.2 Probar Mini-Mapa In-App en móvil
  console.log("Probando Mini-Mapa In-App en móvil...");
  const abrioMiniMapa = await appFrame.evaluate(() => {
    const btnMapa = document.querySelector('button[title*="Mini-Mapa"]');
    if (btnMapa) {
      const r = btnMapa.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Mini-Mapa In-App");
      btnMapa.click();
      return true;
    }
    return false;
  });

  if (abrioMiniMapa) {
    await sleep(2500);
    await page.screenshot({ path: `${CAP_DIR}/01_movil_mesa_minimapa.png`, fullPage: false });
    console.log(`Captura guardada: ${CAP_DIR}/01_movil_mesa_minimapa.png`);

    // Cerrar Mini-Mapa
    await appFrame.evaluate(() => {
      const btnCerrar = document.querySelector('#modalMiniMapa [onclick*="cerrarMiniMapaModal"]') || document.querySelector('#modalMiniMapa .modal-close');
      if (btnCerrar) btnCerrar.click();
      else if (typeof cerrarMiniMapaModal === 'function') cerrarMiniMapaModal();
    });
    await sleep(1500);
  }

  // 1.3 Probar Copiado de Teléfono en móvil
  console.log("Probando copiado de teléfono...");
  await appFrame.evaluate(() => {
    const btnTel = document.querySelector('button[title*="copiar"]');
    if (btnTel) {
      const r = btnTel.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Copiar Tel");
      btnTel.click();
    }
  });
  await sleep(1200);

  // 1.4 Probar Modal '+ Nuevo Ticket' en móvil (FormKit responsive)
  console.log("Abriendo Modal '+ Nuevo Ticket' en móvil...");
  await appFrame.evaluate(() => {
    const btnNuevo = document.getElementById("btnCrearTicket");
    if (btnNuevo) {
      const r = btnNuevo.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "+ Nuevo Ticket");
      btnNuevo.click();
    }
  });
  await sleep(2500);

  // Interactuar con pills en móvil
  await appFrame.evaluate(() => {
    const pillInt = document.querySelector('.pill[data-value="INTERNO"]');
    if (pillInt) {
      const r = pillInt.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "INT- Interno");
      pillInt.click();
    }
  });
  await sleep(1000);

  await appFrame.evaluate(() => {
    const pillCli = document.querySelector('.pill[data-value="CLIENTE"]');
    if (pillCli) {
      const r = pillCli.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "OR- Cliente");
      pillCli.click();
    }
  });
  await sleep(1000);

  await appFrame.evaluate(() => {
    const pillEsc = document.querySelector('.pill[data-value="ESCUELA"]');
    if (pillEsc) {
      const r = pillEsc.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Escuela");
      pillEsc.click();
    }
  });
  await sleep(1000);

  await appFrame.evaluate(() => {
    const pillAlta = document.querySelector('.pill[data-value="Alta"]');
    if (pillAlta) {
      const r = pillAlta.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Prioridad Alta");
      pillAlta.click();
    }
  });
  await sleep(1000);

  await appFrame.evaluate(() => {
    const pill2 = document.querySelector('.pill[data-value="2"]');
    if (pill2) {
      const r = pill2.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "2 Técnicos");
      pill2.click();
    }
  });
  await sleep(1000);

  await page.screenshot({ path: `${CAP_DIR}/02_movil_modal_nuevo_ticket.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/02_movil_modal_nuevo_ticket.png`);

  // Cerrar modal
  await appFrame.evaluate(() => {
    const btnCancel = document.querySelector(".btn-fk-cancel") || document.querySelector(".swal2-close");
    if (btnCancel) btnCancel.click();
    const modal = document.getElementById("modalTicket");
    if (modal) modal.classList.add("hidden");
  });
  await sleep(1500);

  // 1.5 Probar Drawer de Filtros en móvil
  console.log("Probando Drawer de Filtros en móvil...");
  await appFrame.evaluate(() => {
    const btnFiltros = document.getElementById("btnAbrirFiltrosDashboard");
    if (btnFiltros) {
      const r = btnFiltros.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Drawer Filtros");
      btnFiltros.click();
    }
  });
  await sleep(2000);

  await page.screenshot({ path: `${CAP_DIR}/03_movil_drawer_filtros_mesa.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/03_movil_drawer_filtros_mesa.png`);

  // Cerrar drawer de filtros
  await appFrame.evaluate(() => {
    if (typeof toggleDrawerFiltrosDashboard_ === 'function') toggleDrawerFiltrosDashboard_(false);
  });
  await sleep(1200);

  // Captura general de la Mesa de Tickets en móvil
  await page.screenshot({ path: `${CAP_DIR}/04_movil_mesa_completa.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/04_movil_mesa_completa.png`);

  // =========================================================================
  // FASE 2: PROGRAMACIÓN & AGENDA EN MÓVIL
  // =========================================================================
  console.log("--- 2. AUDITANDO PROGRAMACIÓN & AGENDA EN MÓVIL (390x844) ---");
  await appFrame.evaluate(() => {
    const navProg = document.querySelector('.bottom-nav-item[data-view="programar"]');
    if (navProg) {
      const r = navProg.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Nav Agenda");
      navProg.click();
    } else if (typeof navegar === 'function') {
      navegar("programar");
    }
  });
  await sleep(3500);

  // Probar cambio a vista Kanban en móvil
  console.log("Cambiando a modo Kanban en móvil...");
  await appFrame.evaluate(() => {
    const btnKanban = document.getElementById("btnProgModoKanban") || document.querySelector('button[title*="Kanban"]');
    if (btnKanban) {
      const r = btnKanban.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Modo Kanban");
      btnKanban.click();
    }
  });
  await sleep(2000);

  await page.screenshot({ path: `${CAP_DIR}/05_movil_programacion_kanban.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/05_movil_programacion_kanban.png`);

  // Regresar a vista Tarjetas/Bento
  await appFrame.evaluate(() => {
    const btnBento = document.getElementById("btnProgModoBento") || document.querySelector('button[title*="Bento"]');
    if (btnBento) btnBento.click();
  });
  await sleep(1500);

  // Probar Modal de Asignación en móvil
  console.log("Probando Modal de Asignar en móvil...");
  const abrioModalProg = await appFrame.evaluate(() => {
    const btnProg = document.querySelector('#viewContainer button[onclick*="abrirModalProgramar"]');
    if (btnProg) {
      const r = btnProg.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Asignar / Reagendar");
      btnProg.click();
      return true;
    }
    return false;
  });

  if (abrioModalProg) {
    await sleep(2500);
    await page.screenshot({ path: `${CAP_DIR}/06_movil_programacion_modal_asignar.png`, fullPage: false });
    console.log(`Captura guardada: ${CAP_DIR}/06_movil_programacion_modal_asignar.png`);

    // Cerrar modal de asignación
    await appFrame.evaluate(() => {
      const btnCerrar = document.querySelector('#modalProgramar .modal-close') || document.querySelector('#modalProgramar [onclick*="cerrarModal"]');
      if (btnCerrar) btnCerrar.click();
      else {
        const m = document.getElementById('modalProgramar');
        if (m) m.classList.add('hidden');
      }
    });
    await sleep(1500);
  }

  // =========================================================================
  // FASE 3: SMARTHUB CUADRILLAS EN MÓVIL
  // =========================================================================
  console.log("--- 3. AUDITANDO SMARTHUB CUADRILLAS EN MÓVIL (390x844) ---");
  await appFrame.evaluate(() => {
    const navSh = document.querySelector('.bottom-nav-item[data-view="smarthub"]');
    if (navSh) {
      const r = navSh.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Nav SmartHub");
      navSh.click();
    } else if (typeof navegar === 'function') {
      navegar("smarthub");
    }
  });
  await sleep(3500);

  // Probar modal de detalle SmartHub unificado en móvil
  console.log("Abriendo modal detalle de SmartHub en móvil...");
  const abrioSmartHubModal = await appFrame.evaluate(() => {
    const btnSh = document.querySelector('#viewContainer button[onclick*="abrirSmartHub"]');
    if (btnSh) {
      const r = btnSh.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Detalle SmartHub");
      btnSh.click();
      return true;
    }
    return false;
  });

  if (abrioSmartHubModal) {
    await sleep(2500);
    await page.screenshot({ path: `${CAP_DIR}/07_movil_smarthub_modal_detalle.png`, fullPage: false });
    console.log(`Captura guardada: ${CAP_DIR}/07_movil_smarthub_modal_detalle.png`);

    // Cerrar modal
    await appFrame.evaluate(() => {
      const btnCerrar = document.querySelector('.swal2-close') || document.querySelector('[onclick*="Swal.close"]');
      if (btnCerrar) btnCerrar.click();
      else if (window.Swal && Swal.close) Swal.close();
    });
    await sleep(1500);
  }

  await page.screenshot({ path: `${CAP_DIR}/08_movil_smarthub_cuadrillas.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/08_movil_smarthub_cuadrillas.png`);

  // =========================================================================
  // FASE 4: AUDITORÍA & CIERRES EN MÓVIL
  // =========================================================================
  console.log("--- 4. AUDITANDO AUDITORÍA & CIERRES EN MÓVIL (390x844) ---");
  await appFrame.evaluate(() => {
    const navAud = document.querySelector('.bottom-nav-item[data-view="auditoria"]');
    if (navAud) {
      const r = navAud.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Nav Auditoría");
      navAud.click();
    } else if (typeof navegar === 'function') {
      navegar("auditoria");
    }
  });
  await sleep(3500);

  await page.screenshot({ path: `${CAP_DIR}/09_movil_auditoria_vista.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/09_movil_auditoria_vista.png`);

  // =========================================================================
  // FASE 5: MODAL FRECUENCIAS RF EN MÓVIL
  // =========================================================================
  console.log("--- 5. AUDITANDO MODAL FRECUENCIAS RF EN MÓVIL (390x844) ---");
  await appFrame.evaluate(() => {
    moverCursorVisual(195, 200, "Frecuencias RF");
    if (typeof abrirModalFrecuenciasNodo === 'function') {
      abrirModalFrecuenciasNodo();
    }
  });
  await sleep(3000);

  await page.screenshot({ path: `${CAP_DIR}/10_movil_frecuencias_modal.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/10_movil_frecuencias_modal.png`);

  // Cerrar modal de frecuencias
  await appFrame.evaluate(() => {
    if (typeof cerrarModalFrecuenciasNodo === 'function') cerrarModalFrecuenciasNodo();
    else {
      const m = document.getElementById('modalFrecuenciasNodo');
      if (m) m.classList.add('hidden');
    }
  });
  await sleep(1500);

  // =========================================================================
  // FASE 6: DRAWER DE PERFIL / FACULTADES EN MÓVIL
  // =========================================================================
  console.log("--- 6. AUDITANDO PERFIL / FACULTADES EN MÓVIL (390x844) ---");
  await appFrame.evaluate(() => {
    const btnPerfil = document.querySelector('.bottom-nav-item[onclick*="abrirDrawerFacultades_"]') || document.querySelector('.bottom-nav-item:last-child');
    if (btnPerfil) {
      const r = btnPerfil.getBoundingClientRect();
      moverCursorVisual(r.left + r.width / 2, r.top + r.height / 2, "Drawer Perfil");
      btnPerfil.click();
    } else if (typeof abrirDrawerFacultades_ === 'function') {
      abrirDrawerFacultades_();
    }
  });
  await sleep(2000);

  await page.screenshot({ path: `${CAP_DIR}/11_movil_drawer_perfil.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/11_movil_drawer_perfil.png`);

  // Cerrar drawer perfil
  await appFrame.evaluate(() => {
    if (window.Swal && Swal.close) Swal.close();
  });
  await sleep(1500);

  // =========================================================================
  // FASE 7: VERIFICACIÓN TABLET (768x1024) Y ESCRITORIO (1440x900)
  // =========================================================================
  console.log("--- 7. VERIFICACIÓN TABLET (768x1024) ---");
  await page.setViewportSize({ width: 768, height: 1024 });
  await appFrame.evaluate(() => {
    if (typeof navegar === 'function') navegar("consultar");
  });
  await sleep(2500);
  await page.screenshot({ path: `${CAP_DIR}/12_tablet_mesa_768x1024.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/12_tablet_mesa_768x1024.png`);

  console.log("--- 8. VERIFICACIÓN ESCRITORIO (1440x900) ---");
  await page.setViewportSize({ width: 1440, height: 900 });
  await sleep(2000);
  await page.screenshot({ path: `${CAP_DIR}/13_desktop_mesa_1440x900.png`, fullPage: false });
  console.log(`Captura guardada: ${CAP_DIR}/13_desktop_mesa_1440x900.png`);

  // =========================================================================
  // RESUMEN DE CONSOLA
  // =========================================================================
  console.log("=== RESUMEN FINAL DE ERRORES DE CONSOLA ===");
  const syntaxOrTypeErrors = consoleErrors.filter(e =>
    e.includes("SyntaxError") || e.includes("TypeError") || e.includes("ReferenceError")
  );

  console.log(`Total mensajes de error: ${consoleErrors.length}`);
  console.log(`Errores críticos: ${syntaxOrTypeErrors.length}`);

  if (syntaxOrTypeErrors.length > 0) {
    console.error("ERRORES CRÍTICOS ENCONTRADOS:", syntaxOrTypeErrors);
    process.exit(1);
  } else {
    console.log("¡CERO ERRORES CRÍTICOS! AUDITORÍA MÓVIL Y MULTI-DISPOSITIVO EXITOSA.");
  }
})();
