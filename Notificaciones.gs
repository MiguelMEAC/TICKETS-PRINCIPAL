/**
 * Notificaciones.gs — Subsistema Transaccional de Notificaciones y Correos
 * Sistema de Gestión de Tickets
 *
 * Diseñado conforme a MODULO_BODEGA.md y PLAN_IMPLEMENTACION_ROLES_v8.md.
 * Controla el despacho de correos operativos:
 * 1. Correo por ticket al programar/reprogramar (Técnico + Bodega).
 * 2. Alerta inmediata de ausencia de material (a roles delegados en Config_Notificaciones).
 * 3. Digest diario global del día siguiente (6:00 PM + rescate 10:00 PM) con doble vista.
 */

// =========================================================================
// BLOQUEO TOTAL DE ENVÍO DE CORREOS REALES (MODO SIMULACIÓN / PRUEBAS)
// =========================================================================
var ENVIAR_CORREOS_REALES = false;

/**
 * Obtiene la lista de correos electrónicos de usuarios activos que pertenecen a los roles indicados.
 *
 * @param {Array<string>} roles Lista de roles objetivo
 * @param {boolean} exigirToggleSi Si es true, filtra solo usuarios con alerta_material_email === 'SI'
 * @return {Array<string>} Correos únicos encontrados
 */
function obtenerEmailsPorRoles_(roles, exigirToggleSi) {
  if (!roles || !Array.isArray(roles) || roles.length === 0) return [];
  const rolesUpper = roles.map(function(r) { return String(r).toUpperCase().trim(); });

  try {
    const usuarios = tableCachedO1_('Usuarios', 300) || [];
    const emails = [];
    usuarios.forEach(function(u) {
      if (!u || !u.email) return;
      const activo = String(u.activo || '').trim().toUpperCase();
      if (activo === 'NO') return;

      if (exigirToggleSi) {
        const toggle = String(u.alerta_material_email || '').trim().toUpperCase() === 'SI' || u.alerta_material_email === true;
        if (!toggle) return;
      }

      const r = String(u.rol || '').toUpperCase().trim();
      if (rolesUpper.includes(r)) {
        const em = String(u.email).toLowerCase().trim();
        if (em && !emails.includes(em)) {
          emails.push(em);
        }
      }
    });
    return emails;
  } catch (err) {
    console.warn('Error obteniendo emails por roles:', err);
    return [];
  }
}

/**
 * Función central de despacho de correo electrónico.
 * CANDADO ACTIVO: Con ENVIAR_CORREOS_REALES = false registra en Notificaciones_Log como SIMULADO_BLOQUEADO.
 *
 * @param {Object} opts { to, subject, htmlBody, ticketId, tipoNotif, clave }
 * @return {boolean} true si se envió o simuló correctamente
 */
function enviarEmailSeguro_(opts) {
  opts = opts || {};
  const destStr = Array.isArray(opts.to) ? opts.to.join(', ') : String(opts.to || '');
  // BLINDAJE: Correos operativos eliminados físicamente del sistema.
  // MailApp se reserva 100% para OTP de login. Los eventos se registran en Notificaciones_Log para Web Push e In-App.
  registrarLogNotificacion_(opts.tipoNotif || 'OPERACION', opts.clave || '', opts.ticketId || '', destStr, 'REGISTRADO_IN_APP', opts.subject || '');
  return true;
}

/**
 * Registra un evento en la hoja Notificaciones_Log (idempotencia y auditoría de correos).
 */
function registrarLogNotificacion_(tipo, clave, ticketId, destinatarios, estado, detalle) {
  try {
    append_('Notificaciones_Log', {
      notif_id: 'NOTIF-' + Utilities.getUuid().substring(0, 8).toUpperCase(),
      tipo: tipo || '',
      clave: clave || '',
      ticket_id: ticketId || '',
      destinatarios: destinatarios || '',
      estado: estado || '',
      detalle: detalle || '',
      fecha_registro: new Date()
    });
  } catch (e) {
    // Si la hoja no existe aún, se omite silenciosamente sin interrumpir el flujo principal
  }
}

/**
 * (a) Notificación por ticket al ser programado o reprogramado (§7.0).
 * Destinatarios: Técnico asignado + Usuarios del rol BODEGA (con preferencia activa o general).
 *
 * @param {string} ticketId Identificador del ticket
 * @param {Object} datosProgramacion { tecnico_nombre, tecnico_email, fecha, hora, materiales, actividad, descripcion }
 */
function notificarProgramacionTicket_(ticketId, datosProgramacion) {
  if (!ticketId || !datosProgramacion) return;

  const emailsBodega = obtenerEmailsPorRoles_(['BODEGA'], false);
  const destinatarios = [];

  if (datosProgramacion.tecnico_email) {
    destinatarios.push(String(datosProgramacion.tecnico_email).trim().toLowerCase());
  }

  emailsBodega.forEach(function(em) {
    if (!destinatarios.includes(em)) destinatarios.push(em);
  });

  if (destinatarios.length === 0) return;

  const mats = Array.isArray(datosProgramacion.materiales) ? datosProgramacion.materiales : [];
  let matsHtml = '<p style="color:#64748b; font-style:italic;">No se especificaron materiales para esta orden.</p>';
  if (mats.length > 0) {
    matsHtml = '<table style="width:100%; border-collapse:collapse; margin-top:8px;">' +
      '<thead><tr style="background:#f8fafc; text-align:left; font-size:12px; color:#475569;">' +
      '<th style="padding:6px 8px; border:1px solid #e2e8f0;">Material</th>' +
      '<th style="padding:6px 8px; border:1px solid #e2e8f0; text-align:right;">Cantidad</th>' +
      '</tr></thead><tbody>' +
      mats.map(function(m) {
        return '<tr>' +
          '<td style="padding:6px 8px; border:1px solid #e2e8f0; font-size:12px; color:#1e293b;">' + (m.nombre || 'Material') + '</td>' +
          '<td style="padding:6px 8px; border:1px solid #e2e8f0; font-size:12px; text-align:right; font-weight:bold; color:#c2410c;">' + (m.cantidad || 1) + ' ' + (m.unidad || 'und') + '</td>' +
          '</tr>';
      }).join('') +
      '</tbody></table>';
  }

  const html = '<div style="font-family:Segoe UI, sans-serif; max-width:600px; margin:0 auto; padding:20px; border:1px solid #e2e8f0; border-radius:12px; background:#ffffff;">' +
    '<div style="padding-bottom:12px; border-bottom:1px solid #e2e8f0; display:flex; align-items:center; justify-content:space-between;">' +
      '<h2 style="margin:0; font-size:18px; color:#0f172a;">📅 Orden Agendada #' + ticketId + '</h2>' +
      '<span style="background:#ffedd5; color:#9a3412; font-size:11px; font-weight:bold; padding:3px 8px; border-radius:6px;">Despacho de Material</span>' +
    '</div>' +
    '<div style="padding:16px 0; font-size:13px; color:#334155; line-height:1.5;">' +
      '<p style="margin:0 0 10px 0;">Se ha agendado una orden de trabajo con necesidad de materiales y logística:</p>' +
      '<div style="background:#f8fafc; padding:12px; border-radius:8px; border:1px solid #f1f5f9; margin-bottom:16px;">' +
        '<p style="margin:0 0 4px 0;"><strong>Técnico / Cuadrilla:</strong> ' + (datosProgramacion.tecnico_nombre || 'Sin asignar') + '</p>' +
        '<p style="margin:0 0 4px 0;"><strong>Fecha & Hora:</strong> ' + (datosProgramacion.fecha || '') + ' ' + (datosProgramacion.hora || '') + '</p>' +
        (datosProgramacion.actividad ? '<p style="margin:0 0 4px 0;"><strong>Actividad:</strong> ' + datosProgramacion.actividad + '</p>' : '') +
        (datosProgramacion.descripcion ? '<p style="margin:0;"><strong>Propósito:</strong> ' + datosProgramacion.descripcion + '</p>' : '') +
      '</div>' +
      '<h3 style="margin:0 0 6px 0; font-size:13px; color:#0f172a;">📦 Materiales Requeridos para Despacho:</h3>' + matsHtml +
    '</div>' +
    '<div style="padding-top:12px; border-top:1px solid #f1f5f9; font-size:11px; color:#94a3b8; text-align:center;">Sistema de Gestión de Tickets · Notificación Automática Transaccional</div>' +
  '</div>';

  enviarEmailSeguro_({
    to: destinatarios,
    subject: '📦 Material para Orden #' + ticketId + ' (' + (datosProgramacion.tecnico_nombre || 'Cuadrilla') + ') · ' + (datosProgramacion.fecha || ''),
    htmlBody: html,
    ticketId: ticketId,
    clave: 'ticket_' + ticketId + '_' + (datosProgramacion.fecha || ''),
    tipoNotif: 'DESPACHO_TICKET'
  });
}

/**
 * Notificación urgente de falta de material reportada por Bodega (§7.2 / RF-09 / RF-10).
 * Lee dinámicamente los roles destinatarios desde Config_Notificaciones.
 *
 * @param {string} ticketId Identificador del ticket
 * @param {string} motivo Explicación dada por Bodega
 * @param {Object} usuarioActual Usuario que reportó la novedad
 */
function notificarFaltaMaterial_(ticketId, motivo, usuarioActual) {
  if (!ticketId) return;

  let rolesObjetivo = ['PROGRAMACION', 'ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'];
  let alertaActiva = true;
  try {
    if (typeof obtenerConfigNotificacionesBodega === 'function') {
      const cfg = obtenerConfigNotificacionesBodega();
      if (cfg && Array.isArray(cfg.roles) && cfg.roles.length > 0) rolesObjetivo = cfg.roles;
      if (cfg && cfg.activa === false) alertaActiva = false;
    }
  } catch (_) {}

  if (!alertaActiva) return;

  const destinatarios = obtenerEmailsPorRoles_(rolesObjetivo, false);
  if (destinatarios.length === 0) return;

  const reportador = (usuarioActual && (usuarioActual.nombre || usuarioActual.email)) || 'Personal de Bodega';

  const html = '<div style="font-family:Segoe UI, sans-serif; max-width:600px; margin:0 auto; padding:20px; border:1px solid #fecdd3; border-radius:12px; background:#ffffff;">' +
    '<div style="padding-bottom:12px; border-bottom:1px solid #fecdd3;">' +
      '<span style="background:#ffe4e6; color:#9f1239; font-size:11px; font-weight:bold; padding:3px 8px; border-radius:6px;">ALERTA DE BODEGA</span>' +
      '<h2 style="margin:8px 0 0 0; font-size:18px; color:#881337;">⚠️ Falta de Material en Ticket #' + ticketId + '</h2>' +
    '</div>' +
    '<div style="padding:16px 0; font-size:13px; color:#334155; line-height:1.5;">' +
      '<p style="margin:0 0 10px 0;">El módulo de Bodega ha reportado que no es posible realizar el alistamiento de material para este ticket agendado.</p>' +
      '<div style="background:#fff1f2; padding:12px; border-radius:8px; border:1px solid #ffe4e6; margin-bottom:16px;">' +
        '<p style="margin:0 0 6px 0; color:#881337;"><strong>Nuevo Estado:</strong> PENDIENTE_REPROGRAMACION</p>' +
        '<p style="margin:0 0 6px 0;"><strong>Reportado por:</strong> ' + reportador + '</p>' +
        '<p style="margin:0;"><strong>Motivo / Detalle:</strong> ' + (motivo || 'Sin detalle especificado') + '</p>' +
      '</div>' +
      '<p style="margin:0; font-size:12px; color:#64748b;">Se requiere acción de Programación para reasignar fecha o coordinar material.</p>' +
    '</div>' +
    '<div style="padding-top:12px; border-top:1px solid #f1f5f9; font-size:11px; color:#94a3b8; text-align:center;">Sistema de Gestión de Tickets · Alerta Operativa</div>' +
  '</div>';

  enviarEmailSeguro_({
    to: destinatarios,
    subject: '⚠️ FALTA DE MATERIAL: Ticket #' + ticketId + ' (Requiere Reprogramación)',
    htmlBody: html,
    ticketId: ticketId,
    clave: 'ausencia_' + ticketId + '_' + new Date().getTime(),
    tipoNotif: 'AUSENCIA'
  });
}

/**
 * (b) Digest Diario Global de Materiales para el día siguiente (§7.1 / D-03 / D-04 / D-11).
 * Construye un único correo consolidado con doble vista:
 *   1. Resumen de despacho por técnico (suma cantidades dentro del mismo técnico).
 *   2. Detalle trazable por ticket.
 *
 * @param {boolean} esRescate Si es true (pasada 10:00 PM), verifica solo si hay novedades no enviadas a las 6:00 PM
 * @return {Object} Resultado del procesamiento del digest
 */
function enviarDigestGlobal_(esRescate) {
  const hoy = new Date();
  const manana = new Date(hoy.getTime() + 86400000);
  const timeZone = Session.getScriptTimeZone() || 'America/Bogota';
  const strManana = Utilities.formatDate(manana, timeZone, 'yyyy-MM-dd');
  const claveDigest = (esRescate ? 'rescate_' : 'digest_') + strManana;

  // Verificar idempotencia en Notificaciones_Log
  try {
    const logs = tableCachedO1_('Notificaciones_Log', 180) || [];
    const yaEnviado = logs.some(function(l) {
      return String(l.clave || '').trim() === claveDigest && (l.estado === 'ENVIADO' || l.estado === 'SIMULADO_BLOQUEADO' || l.estado === 'REGISTRADO_IN_APP');
    });
    if (yaEnviado) {
      return { exito: true, omitido: true, razon: 'Digest ya procesado para la clave ' + claveDigest };
    }
  } catch (_) {}

  // Obtener despachos de mañana reutilizando la lógica de Bodega
  const asignaciones = tableCachedO1_('Asignaciones', 120) || [];
  const ultimaAsignacionPorTicket = {};
  asignaciones.forEach(function(a) {
    if (!a.ticket_id) return;
    const tid = String(a.ticket_id).trim();
    const prev = ultimaAsignacionPorTicket[tid];
    if (!prev || new Date(a.fecha_registro || 0) > new Date(prev.fecha_registro || 0)) {
      ultimaAsignacionPorTicket[tid] = a;
    }
  });

  const tickets = tableCachedO1_('Tickets', 120) || [];
  const despachosManana = [];

  tickets.forEach(function(t) {
    if (!t || !t.ticket_id) return;
    const est = String(t.estado || '').trim();
    if (est === 'Cancelado' || est === 'Cerrado' || est === 'PENDIENTE_REPROGRAMACION') return;

    const tid = String(t.ticket_id).trim();
    const asig = ultimaAsignacionPorTicket[tid];
    const fProg = sanearFechaProgramadaBackend_((asig && asig.fecha_programada) || t.fecha_programada);
    if (fProg !== strManana) return;

    let mats = [];
    try {
      mats = typeof t.materiales === 'string' ? JSON.parse(t.materiales) : (t.materiales || []);
    } catch (_) { mats = []; }
    if (!Array.isArray(mats) || mats.length === 0) return;

    despachosManana.push({
      ticket_id: tid,
      tecnico_nombre: (asig && asig.tecnico_nombre) || t.tecnico_nombre || 'Sin asignar',
      hora_programada: sanearHoraProgramadaBackend_((asig && asig.hora_programada) || t.hora_programada) || '',
      actividad_nombre: t.actividad_nombre || 'Actividad',
      descripcion: t.descripcion || '',
      materiales: mats
    });
  });

  // D-09: Día sin material -> no se envía correo
  if (despachosManana.length === 0) {
    return { exito: true, omitido: true, razon: 'Sin despachos con material para ' + strManana };
  }

  // Agrupación por técnico (Proyección A)
  const porTecnico = {};
  let totalItemsGlobal = 0;
  despachosManana.forEach(function(d) {
    const k = d.tecnico_nombre;
    if (!porTecnico[k]) porTecnico[k] = { nombre: k, actividades: 0, mats: {} };
    porTecnico[k].actividades++;
    d.materiales.forEach(function(m) {
      const nom = m.nombre || 'Material';
      const und = m.unidad || 'und';
      const cant = Number(m.cantidad) || 1;
      totalItemsGlobal += cant;
      const mk = nom.toLowerCase();
      if (!porTecnico[k].mats[mk]) porTecnico[k].mats[mk] = { nombre: nom, unidad: und, cantidad: 0 };
      porTecnico[k].mats[mk].cantidad += cant;
    });
  });

  const tecnicosList = Object.values(porTecnico);
  const htmlPorTecnico = tecnicosList.map(function(t) {
    const items = Object.values(t.mats).map(function(m) {
      return '<li>' + m.nombre + ' — <strong>x' + m.cantidad + ' ' + m.unidad + '</strong></li>';
    }).join('');
    return '<div style="margin-bottom:10px;padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">' +
      '<strong>👷 ' + t.nombre + '</strong> (' + t.actividades + ' actividad(es))<ul style="margin:6px 0 0 18px;padding:0;">' + items + '</ul></div>';
  }).join('');

  const htmlPorTicket = despachosManana.map(function(d) {
    const items = d.materiales.map(function(m) { return (m.nombre || 'Material') + ' x' + (m.cantidad || 1); }).join(' · ');
    return '<div style="margin-bottom:8px;padding:8px 10px;border-left:3px solid #ea580c;background:#fff7ed;">' +
      '<div><strong>#' + d.ticket_id + '</strong> · ' + d.tecnico_nombre + ' · 📅 ' + strManana + ' ' + d.hora_programada + '</div>' +
      '<div style="font-size:12px;color:#475569;">🎯 Propósito: ' + d.actividad_nombre + (d.descripcion ? ' — ' + d.descripcion : '') + '</div>' +
      '<div style="font-size:12px;color:#9a3412;font-weight:bold;">📦 ' + items + '</div></div>';
  }).join('');

  const destinatarios = obtenerEmailsPorRoles_(['BODEGA', 'TECNICO', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC', 'ADMIN'], true);
  const asunto = '[Bodega] Despacho de materiales — ' + strManana + ' · ' + tecnicosList.length + ' técnicos · ' + totalItemsGlobal + ' ítems';

  const htmlBody = '<div style="font-family:Segoe UI,sans-serif;max-width:640px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">' +
    '<h2 style="margin:0 0 12px 0;color:#0f172a;">📦 Resumen de Despacho por Técnico (' + strManana + ')</h2>' +
    htmlPorTecnico +
    '<h2 style="margin:18px 0 12px 0;color:#0f172a;">🧾 Detalle por Ticket (Trazabilidad)</h2>' +
    htmlPorTicket +
    '</div>';

  enviarEmailSeguro_({
    to: destinatarios,
    subject: asunto,
    htmlBody: htmlBody,
    ticketId: 'DIGEST',
    clave: claveDigest,
    tipoNotif: 'DIGEST'
  });

  return {
    exito: true,
    fecha: strManana,
    clave: claveDigest,
    tecnicos: tecnicosList.length,
    tickets: despachosManana.length,
    destinatarios: destinatarios.length
  };
}

function digestMaterialesBodega_() {
  return enviarDigestGlobal_(false);
}

function rescateDigestMaterialesBodega_() {
  return enviarDigestGlobal_(true);
}

/**
 * Configura de forma idempotente los triggers horarios de las 18:00 y 22:00 (§8.3).
 */
function instalarTriggersDigestBodega() {
  permitir_(['ADMIN']);
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function(t) {
    const fn = t.getHandlerFunction();
    if (fn === 'digestMaterialesBodega_' || fn === 'rescateDigestMaterialesBodega_') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('digestMaterialesBodega_').timeBased().atHour(18).everyDays(1).create();
  ScriptApp.newTrigger('rescateDigestMaterialesBodega_').timeBased().atHour(22).everyDays(1).create();
  return { exito: true, mensaje: 'Triggers de las 18:00 y 22:00 instalados correctamente.' };
}

/**
 * CENTRO DE NOTIFICACIONES IN-APP POR ROL Y USUARIO
 * Construye la bandeja de notificaciones internas filtrada según las facultades del usuario en sesión,
 * reemplazando la dependencia de correos electrónicos externos.
 */
function obtenerNotificacionesInApp() {
  const u = usuario_();
  const rol = String(u.rol || '').toUpperCase().trim();
  const email = String(u.email || '').toLowerCase().trim();
  const miTecId = (rol === 'TECNICO' && typeof tecnicoIdPorEmail_ === 'function') ? tecnicoIdPorEmail_(email) : null;

  let notifCacheKey = '';
  let notifCache = null;
  try {
    notifCache = CacheService.getScriptCache();
    const ver = (notifCache && notifCache.get('version_estado')) || 'v0';
    notifCacheKey = 'notif_v1_' + rol + '_' + (miTecId || email) + '_' + ver;
    const hit = notifCache ? notifCache.get(notifCacheKey) : null;
    if (hit) return JSON.parse(hit);
  } catch (_) {}

  let rolesFaltaMaterial = ['PROGRAMACION', 'ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'];
  try {
    const filasCfg = tableCachedO1_('Config_Notificaciones', 300) || [];
    const rRoles = filasCfg.find(function(x) { return String(x.clave || '').trim() === 'notif_falta_material_roles'; });
    if (rRoles && rRoles.valor) {
      rolesFaltaMaterial = String(rRoles.valor).split(',').map(function(s) { return s.trim().toUpperCase(); }).filter(Boolean);
    }
  } catch (_) {}

  const tickets = tableCachedO1_('Tickets', 120) || [];
  const mapaTickets = {};
  tickets.forEach(function(t) {
    if (t && t.ticket_id) mapaTickets[String(t.ticket_id).trim()] = t;
  });

  const asignaciones = tableCachedO1_('Asignaciones', 120) || [];
  const items = [];
  const vistos = {};
  const vistosTipo = {};

  function agregarNotif_(obj) {
    if (!obj || !obj.id || vistos[obj.id]) return;
    const claveTipo = (obj.ticket_id && obj.tipo) ? (String(obj.ticket_id).trim() + '|' + String(obj.tipo).trim()) : '';
    if (claveTipo && vistosTipo[claveTipo]) return;
    vistos[obj.id] = true;
    if (claveTipo) vistosTipo[claveTipo] = true;
    items.push(obj);
  }

  function crearItem_(id, tid, tipo, etiq, icono, col, crit, tit, ent, msg, extra, f, est) {
    agregarNotif_({
      id: id,
      ticket_id: tid,
      tipo: tipo,
      etiqueta: etiq,
      icono: icono,
      color: col,
      critica: !!crit,
      titulo: tit,
      entidad: ent,
      mensaje: msg,
      extra: extra || '',
      fecha: f,
      estado_ticket: est || ''
    });
  }

  function formatearFechaNotif_(val) {
    if (!val) return '';
    try {
      const d = val instanceof Date ? val : new Date(val);
      if (isNaN(d.getTime())) return String(val);
      return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
    } catch (_) {
      return String(val);
    }
  }

  function resumirMateriales_(rawMat) {
    if (!rawMat) return '';
    try {
      const parsed = typeof rawMat === 'string' ? JSON.parse(rawMat) : rawMat;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(function(m) { return (m.nombre || 'Material') + ' (' + (m.cantidad || 1) + ' ' + (m.unidad || 'UND') + ')'; }).join(', ');
      }
    } catch (_) {}
    return '';
  }

  function esTicketCerradoOInactivo_(tk) {
    if (!tk) return true;
    const est = String(tk.estado || '').toUpperCase().trim();
    return est === 'CERRADO' || est === 'CANCELADO' || est === 'ANULADO' || est === 'LIQUIDADO';
  }

  function sanearMensajeNotif_(texto) {
    if (!texto) return '';
    let s = String(texto).trim();
    // 1. Quitar prefijos entre corchetes tipo [RECHAZO DOCUMENTAL / FALTA EVIDENCIA - DEVOLUCIÓN A SOPORTE]:
    s = s.replace(/^\[[^\]]+\]\s*:?\s*/gi, '');
    // 2. Quitar prefijos redundantes en mayúsculas repetidos
    s = s.replace(/^(RECHAZO DOCUMENTAL POR AUDITOR[IÍ]A DE CALIDAD|RECHAZO DOCUMENTAL|NOVEDAD DE BODEGA|REPORTE DE TERRENO|OBSERVACI[OÓ]N|MOTIVO)\s*:?\s*/gi, '');
    s = s.replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
    if (!s) return 'Sin detalle adicional';

    // 3. Si tiene exceso de mayúsculas sostenidas, normalizar a formato oración legible
    const letras = s.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ]/g, '');
    const mayusculas = (s.match(/[A-ZÁÉÍÓÚÑ]/g) || []).length;
    if (letras.length > 8 && (mayusculas / letras.length) > 0.60) {
      s = s.toLowerCase();
      s = s.charAt(0).toUpperCase() + s.slice(1);
      const siglas = ['NOC', 'AP', 'PTP', 'PTMP', 'ONU', 'OLT', 'RF', 'IP', 'VLAN', 'ID', 'SOPORTE', 'GPS', 'PDF', 'FO', 'MAC'];
      siglas.forEach(function(sig) {
        const reg = new RegExp('\\b' + sig.toLowerCase() + '\\b', 'g');
        s = s.replace(reg, sig);
      });
      s = s.replace(/\.\s+([a-z])/g, function(_, c) { return '. ' + c.toUpperCase(); });
    }
    return s;
  }

  // 1. Escanear eventos recientes de Asignaciones (orden inverso: más recientes primero)
  const asigRecientes = asignaciones.slice(-80).reverse();
  asigRecientes.forEach(function(a) {
    if (!a || !a.ticket_id) return;
    const tid = String(a.ticket_id).trim();
    const tk = mapaTickets[tid];
    // REGLA SUPREMA: Tickets cerrados o inactivos NO generan notificaciones activas
    if (!tk || esTicketCerradoOInactivo_(tk)) return;

    const ev = String(a.evento || '').toUpperCase().trim();
    const fReg = formatearFechaNotif_(a.fecha_registro || tk.fecha_actualizacion || tk.fecha_creacion);
    const fProg = (typeof sanearFechaProgramadaBackend_ === 'function') ? sanearFechaProgramadaBackend_(a.fecha_programada || tk.fecha_programada) : String(a.fecha_programada || '');
    const hProg = (typeof sanearHoraProgramadaBackend_ === 'function') ? sanearHoraProgramadaBackend_(a.hora_programada || tk.hora_programada) : String(a.hora_programada || '');
    const entNom = tk.entidad_nombre || tk.actividad_nombre || tid;
    const tecNom = a.tecnico_nombre || tk.tecnico_asignado || 'Cuadrilla';
    const matResumen = resumirMateriales_(tk.materiales);
    const obsLimpia = sanearMensajeNotif_(a.observacion);
    const aTecIds = String(a.tecnico_id || tk.tecnico_id || '').split(/[,;\s]+/).map(function(s) { return s.trim(); });

    // A) FALTA DE MATERIAL REPORTADA POR BODEGA
    if (ev === 'FALTA_MATERIAL' || ev === 'FALTA_MATERIAL_BODEGA' || String(tk.estado || '').toUpperCase() === 'PENDIENTE_REPROGRAMACION') {
      if (rolesFaltaMaterial.includes(rol) || rol === 'BODEGA' || rol === 'ADMIN') {
        crearItem_('FALTA_' + tid + '_' + (a.asignacion_id || fProg), tid, 'FALTA_MATERIAL', 'Falta Material', 'warning', 'rose', true, 'Alerta de Bodega', entNom, obsLimpia || 'Material no disponible. Requiere reprogramación.', matResumen ? '📦 ' + matResumen : '', fReg, tk.estado || 'Reprogramar');
      }
    }

    // B) PROGRAMACIÓN / REPROGRAMACIÓN (Para BODEGA, TECNICO asignado, PROGRAMACION y Jefaturas)
    if (ev === 'PROGRAMADO' || ev === 'REPROGRAMADO' || ev === 'ASIGNACION') {
      if (rol === 'BODEGA' && matResumen) {
        crearItem_('BODEGA_PROG_' + tid + '_' + fProg, tid, 'DESPACHO', 'Alistamiento', 'inventory_2', 'orange', false, 'Alistamiento de Material', entNom, 'Cuadrilla: ' + tecNom + ' · Fecha: ' + fProg + (hProg ? ' ' + hProg : ''), '📦 ' + matResumen, fReg, tk.estado || 'Programado');
      } else if (rol === 'TECNICO' && miTecId && aTecIds.includes(miTecId)) {
        crearItem_('TEC_PROG_' + tid + '_' + fProg, tid, 'AGENDA', 'Orden Asignada', 'calendar_month', 'blue', false, 'Orden en tu Ruta', entNom + (tk.zona ? ' (' + tk.zona + ')' : ''), 'Visita programada para ' + fProg + (hProg ? ' ' + hProg : ''), matResumen ? '📦 ' + matResumen : '', fReg, tk.estado || 'Programado');
      } else if (['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC', 'SOPORTE', 'NOC'].includes(rol)) {
        crearItem_('OPS_PROG_' + tid + '_' + fProg, tid, 'AGENDA', 'Agendada', 'event_available', 'blue', false, 'Orden Agendada', entNom, 'Cuadrilla: ' + tecNom + ' · Fecha: ' + fProg + (hProg ? ' ' + hProg : ''), matResumen ? '📦 ' + matResumen : '', fReg, tk.estado || 'Programado');
      }
    }

    // C) ENVIADO A AUDITORÍA
    if (ev === 'AUDITORIA_SOLICITADA' || String(tk.estado || '') === 'Auditar') {
      if (['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION'].includes(rol)) {
        crearItem_('AUDIT_REQ_' + tid, tid, 'AUDITORIA', 'Auditoría', 'verified', 'amber', false, 'Pendiente de Auditoría', entNom, 'Ejecutado por ' + tecNom + '. Listo para revisión de evidencias.', '', fReg, tk.estado || 'Auditar');
      }
    }

    // D) RECHAZO DOCUMENTAL (SUBSANACIÓN SOPORTE / NOC)
    if (ev === 'RECHAZO_EVIDENCIAS' || ev === 'RECHAZO_DOCUMENTAL') {
      if (['ADMIN', 'SOPORTE', 'NOC', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rol)) {
        crearItem_('SUBSANAR_' + tid + '_' + (a.asignacion_id || ''), tid, 'SUBSANACION', 'Subsanar Evidencias', 'photo_camera', 'amber', true, 'Subsanar Evidencias', entNom, obsLimpia || 'Se requiere completar el registro fotográfico o documental.', '', fReg, tk.estado || 'Rechazado');
      }
    }

    // E) RECHAZO DE CAMPO / REPROGRAMAR
    if (ev === 'RECHAZO_REPROGRAMAR' || ev === 'RECHAZO_AUDITORIA' || ev === 'RECHAZO_ACTIVIDAD_INCOMPLETA') {
      if (['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rol)) {
        crearItem_('REPROG_' + tid + '_' + (a.asignacion_id || ''), tid, 'FALTA_MATERIAL', 'Reprogramar', 'event_busy', 'rose', true, 'Reprogramación en Terreno', entNom, obsLimpia || 'Actividad incompleta en campo. Requiere nueva visita.', '', fReg, tk.estado || 'Reprogramar');
      }
    }

    // F) CIERRE Y LIQUIDACIÓN DE PUNTOS
    if (ev === 'APROBACION_AUDITORIA' || ev === 'CIERRE' || ev === 'CIERRE_AUDITADO') {
      if (rol === 'TECNICO' && miTecId && aTecIds.includes(miTecId)) {
        crearItem_('CIERRE_TEC_' + tid, tid, 'LIQUIDACION', 'Certificada', 'military_tech', 'emerald', false, 'Orden Certificada', entNom, 'Auditoría aprobada con éxito (+ ' + (a.puntos_otorgados || tk.puntos_otorgados || 0) + ' pts acreditados).', '', fReg, tk.estado || 'Cerrado');
      }
    }
  });

  // 2. Escanear también el estado vivo de los Tickets activos para garantizar cobertura total por rol
  tickets.slice().reverse().forEach(function(tk) {
    if (!tk || !tk.ticket_id || esTicketCerradoOInactivo_(tk)) return;
    const tid = String(tk.ticket_id).trim();
    const est = String(tk.estado || '').trim();
    const fProg = (typeof sanearFechaProgramadaBackend_ === 'function') ? sanearFechaProgramadaBackend_(tk.fecha_programada) : String(tk.fecha_programada || '');
    const fAct = formatearFechaNotif_(tk.fecha_actualizacion || tk.fecha_creacion || fProg);
    const matResumen = resumirMateriales_(tk.materiales);
    const entNom = tk.entidad_nombre || tk.actividad_nombre || tid;
    const tecNom = tk.tecnico_nombre || tk.tecnico_asignado || 'Cuadrilla';
    const tkTecIds = String(tk.tecnico_id || '').split(/[,;\s]+/).map(function(s) { return s.trim(); });

    if (rol === 'BODEGA' && matResumen) {
      crearItem_('BODEGA_ACT_' + tid, tid, 'DESPACHO', 'Alistamiento', 'inventory_2', 'orange', est === 'PENDIENTE_REPROGRAMACION', 'Alistamiento de Material', entNom, (tk.actividad_nombre || 'Servicio') + ' · Cuadrilla: ' + tecNom + (fProg ? ' · ' + fProg : ''), '📦 ' + matResumen, fAct, est);
    }
    if (est === 'PENDIENTE_REPROGRAMACION' && (rolesFaltaMaterial.includes(rol) || rol === 'BODEGA' || rol === 'ADMIN')) {
      crearItem_('TK_REPROG_' + tid, tid, 'FALTA_MATERIAL', 'Reagendar', 'warning', 'rose', true, 'Reprogramación Pendiente', entNom, 'La orden requiere reagendamiento operativo o gestión de materiales.', matResumen ? '📦 ' + matResumen : '', fAct, est);
    }
    if (est === 'Auditar' && ['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION'].includes(rol)) {
      crearItem_('AUDIT_REQ_' + tid, tid, 'AUDITORIA', 'Auditoría', 'verified', 'amber', true, 'Pendiente de Auditoría', entNom, 'Ejecutado por ' + tecNom + '. Listo para revisión de evidencias.', '', fAct, est);
    }
    if (est === 'Programado' && ['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC', 'SOPORTE', 'NOC'].includes(rol)) {
      crearItem_('TK_PROG_' + tid, tid, 'AGENDA', 'Agendada', 'event_available', 'blue', false, 'Orden Programada', entNom, 'Cuadrilla: ' + tecNom + (fProg ? ' · Visita: ' + fProg : ''), matResumen ? '📦 ' + matResumen : '', fAct, est);
    }
    if ((est === 'Programado' || est === 'Pendiente') && rol === 'TECNICO' && miTecId && tkTecIds.includes(miTecId)) {
      crearItem_('TK_TEC_' + tid, tid, 'AGENDA', 'En Ruta', 'engineering', 'blue', est === 'Pendiente', 'Orden en tu Ruta (' + est + ')', entNom + (tk.zona ? ' · ' + tk.zona : ''), fProg ? 'Fecha de visita: ' + fProg : 'Visita pendiente por ejecutar', matResumen ? '📦 ' + matResumen : '', fAct, est);
    }
  });

  const salidaNotif = serializarParaCliente_({
    exito: true,
    rol: rol,
    email: email,
    notificaciones: items.slice(0, 25)
  });
  try {
    if (notifCache && notifCacheKey) {
      const jsonNotif = JSON.stringify(salidaNotif);
      if (jsonNotif.length < 90000) notifCache.put(notifCacheKey, jsonNotif, 45);
    }
  } catch (_) {}
  return salidaNotif;
}
