/**
 * Notificaciones.gs — Subsistema Transaccional de Notificaciones In-App y Push del Navegador
 * Sistema de Gestión de Tickets · OCA TICS
 *
 * Política operativa: 100% notificaciones In-App y alertas en navegador (sin respaldos de correos).
 * MailApp queda reservado exclusivamente para OTP de inicio de sesión en Seguridad_Sesion.gs.
 */

/**
 * Registra un evento operativo en la hoja Notificaciones_Log para auditoría y bandeja In-App.
 */
function registrarLogNotificacion_(tipo, clave, ticketId, destinatarios, estado, detalle) {
  try {
    const sh = ss_().getSheetByName('Notificaciones_Log');
    if (!sh) return;
    let cols = obtenerHeadersHoja_('Notificaciones_Log');
    if (sh.getLastRow() === 0 || !cols || !cols.length) {
      cols = HEADERS.Notificaciones_Log || ['notif_id','tipo','clave','ticket_id','destinatarios','estado','detalle','fecha_registro'];
      sh.appendRow(cols);
      try { sh.setFrozenRows(1); } catch (_) {}
      limpiarMemRowsCache_('Notificaciones_Log', true, true);
    }
    const obj = {
      notif_id: 'NOTIF-' + Utilities.getUuid().substring(0, 8).toUpperCase(),
      tipo: tipo || '',
      clave: clave || '',
      ticket_id: ticketId || '',
      destinatarios: destinatarios || '',
      estado: estado || 'REGISTRADO_IN_APP',
      detalle: detalle || '',
      fecha_registro: new Date()
    };
    const sanit = typeof sanitizarCeldaSheet_ === 'function' ? sanitizarCeldaSheet_ : (v => v);
    const fila = cols.map(c => {
      const rawC = String(c || '').trim();
      const keyNorm = rawC.toLowerCase();
      const canon = typeof nuevaCol_ === 'function' ? nuevaCol_(rawC) : rawC;
      const val = obj[rawC] !== undefined ? obj[rawC] : (obj[keyNorm] !== undefined ? obj[keyNorm] : obj[canon]);
      return sanit(val !== undefined ? val : '');
    });
    if (fila.length) {
      sh.appendRow(fila);
      limpiarMemRowsCache_('Notificaciones_Log', false, true);
    }
  } catch (e) {
    Logger.log('Aviso registrarLogNotificacion_: ' + (e && e.message ? e.message : e));
  }
}

/**
 * Registra evento In-App al programar o reprogramar un ticket (Técnico + Bodega).
 *
 * @param {string} ticketId Identificador del ticket
 * @param {Object} datosProgramacion { tecnico_nombre, fecha, hora, actividad }
 */
function notificarProgramacionTicket_(ticketId, datosProgramacion) {
  if (!ticketId || !datosProgramacion) return;
  const detalle = 'Orden #' + ticketId + ' programada para ' + (datosProgramacion.tecnico_nombre || 'Cuadrilla') +
    ' · ' + (datosProgramacion.fecha || '') + (datosProgramacion.hora ? ' ' + datosProgramacion.hora : '');
  registrarLogNotificacion_(
    'DESPACHO_TICKET',
    'ticket_' + ticketId + '_' + (datosProgramacion.fecha || ''),
    ticketId,
    'TECNICO,BODEGA,PROGRAMACION',
    'REGISTRADO_IN_APP',
    detalle
  );
}

/**
 * Registra alerta In-App inmediata de falta de material reportada por Bodega.
 * Respeta la configuración dinámica de roles en Config_Notificaciones.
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
      if (cfg && Array.isArray(cfg.roles)) rolesObjetivo = cfg.roles;
      if (cfg && cfg.activa === false) alertaActiva = false;
    }
  } catch (_) {}

  if (!alertaActiva || rolesObjetivo.length === 0) return;

  const reportador = (usuarioActual && (usuarioActual.nombre || usuarioActual.email)) || 'Bodega';
  registrarLogNotificacion_(
    'AUSENCIA',
    'ausencia_' + ticketId + '_' + Date.now(),
    ticketId,
    rolesObjetivo.join(','),
    'REGISTRADO_IN_APP',
    'Falta de material reportada por ' + reportador + ': ' + (motivo || 'Sin detalle especificado')
  );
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
  const miTecId = (rol === 'TECNICO') ? (u.tecnico_id || (typeof tecnicoIdPorEmail_ === 'function' ? tecnicoIdPorEmail_(email) : null)) : null;

  let notifCacheKey = '';
  let notifCache = null;
  try {
    notifCache = CacheService.getScriptCache();
    const ver = (typeof obtenerVersionEstadoSegura_ === 'function' ? obtenerVersionEstadoSegura_() : (notifCache && notifCache.get('version_estado'))) || '';
    if (ver) {
      notifCacheKey = ('notif_v1_' + rol + '_' + (miTecId || email) + '_' + ver).slice(0, 220);
      const hit = notifCache ? notifCache.get(notifCacheKey) : null;
      if (hit) return JSON.parse(hit);
    }
  } catch (_) {}

  let rolesFaltaMaterial = ['PROGRAMACION', 'ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'];
  let alertaFaltaMaterialActiva = true;
  try {
    const filasCfg = tableCachedO1_('Config_Notificaciones', 300) || [];
    const rRoles = filasCfg.find(function(x) { return String(x.clave || '').trim() === 'notif_falta_material_roles'; });
    const rActiva = filasCfg.find(function(x) { return String(x.clave || '').trim() === 'notif_falta_material_activa'; });
    if (rRoles) {
      rolesFaltaMaterial = String(rRoles.valor || '').split(',').map(function(s) { return s.trim().toUpperCase(); }).filter(Boolean);
    }
    if (rActiva && String(rActiva.valor || 'SI').trim().toUpperCase() === 'NO') {
      alertaFaltaMaterialActiva = false;
    }
  } catch (_) {}

  const tickets = tableCachedO1_('Tickets', 120) || [];
  const mapaTickets = {};
  tickets.forEach(function(t) {
    if (t && t.ticket_id) mapaTickets[String(t.ticket_id).trim()] = t;
  });

  const asignaciones = tableCachedO1_('Asignaciones', 120) || [];
  const mapaUltimaProg = {};
  for (let i = 0; i < asignaciones.length; i++) {
    const aRow = asignaciones[i];
    if (!aRow || !aRow.ticket_id) continue;
    const tidA = String(aRow.ticket_id).trim();
    const evA = String(aRow.evento || '').toUpperCase().trim();
    if (!['PROGRAMADO', 'REPROGRAMADO', 'VISITA_CONFIRMADA', 'VISITA_NOVEDAD', 'AUDITORIA_SOLICITADA'].includes(evA)) continue;
    const tsA = aRow.fecha_registro ? (new Date(aRow.fecha_registro).getTime() || 0) : 0;
    const fA = (typeof sanearFechaProgramadaBackend_ === 'function') ? sanearFechaProgramadaBackend_(aRow.fecha_programada) : String(aRow.fecha_programada || '');
    const hA = (typeof sanearHoraProgramadaBackend_ === 'function') ? sanearHoraProgramadaBackend_(aRow.hora_programada) : String(aRow.hora_programada || '');
    const prevA = mapaUltimaProg[tidA];
    const mismoLoteA = prevA && Math.abs(tsA - prevA.ts) <= 2000 && evA === prevA.evt && fA === prevA.fecha && hA === prevA.hora;
    if (!prevA || (!mismoLoteA && tsA >= prevA.ts)) {
      mapaUltimaProg[tidA] = {
        ts: tsA,
        evt: evA,
        fecha: fA || (prevA ? prevA.fecha : ''),
        hora: hA || (prevA ? prevA.hora : ''),
        tecIds: aRow.tecnico_id ? String(aRow.tecnico_id).split(/[,;\s]+/).map(function(s) { return s.trim(); }).filter(Boolean) : (prevA ? prevA.tecIds : []),
        tecNoms: aRow.tecnico_nombre ? String(aRow.tecnico_nombre).split(',').map(function(s) { return s.trim(); }).filter(Boolean) : (prevA ? prevA.tecNoms : [])
      };
    } else if (mismoLoteA) {
      String(aRow.tecnico_id || '').split(/[,;\s]+/).map(function(s) { return s.trim(); }).filter(Boolean).forEach(function(id) {
        if (!prevA.tecIds.includes(id)) prevA.tecIds.push(id);
      });
      String(aRow.tecnico_nombre || '').split(',').map(function(s) { return s.trim(); }).filter(Boolean).forEach(function(n) {
        if (!prevA.tecNoms.includes(n)) prevA.tecNoms.push(n);
      });
    }
  }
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
  const asigRecientes = asignaciones.slice(-400).reverse();
  const limiteRecienteMs = Date.now() - (7 * 86400000);
  const cicloEstadoCerradoPorTk = {};
  const EV_CICLO_SIGUIENTE = [
    'PROGRAMADO', 'REPROGRAMADO', 'ASIGNACION', 'AUDITORIA_SOLICITADA',
    'SUBSANACION_EVIDENCIAS', 'FALTA_MATERIAL', 'FALTA_MATERIAL_BODEGA',
    'CIERRE_JORNADA_7PM', 'RECHAZO_EVIDENCIAS', 'RECHAZO_DOCUMENTAL',
    'RECHAZO_REPROGRAMAR', 'RECHAZO_AUDITORIA', 'RECHAZO_ACTIVIDAD_INCOMPLETA',
    'CAMBIO_ESTADO_ADMIN'
  ];

  asigRecientes.forEach(function(a) {
    if (!a || !a.ticket_id) return;
    const tid = String(a.ticket_id).trim();
    const tk = mapaTickets[tid];
    if (!tk) return;

    const ev = String(a.evento || '').toUpperCase().trim();
    const estTkUpper = String(tk.estado || '').toUpperCase().trim();
    const ultP = mapaUltimaProg[tid];
    const fReg = formatearFechaNotif_(a.fecha_registro || tk.fecha_actualizacion || tk.fecha_creacion);
    const fProg = (typeof sanearFechaProgramadaBackend_ === 'function') ? sanearFechaProgramadaBackend_(a.fecha_programada || (ultP && ultP.fecha) || tk.fecha_programada) : String(a.fecha_programada || (ultP && ultP.fecha) || '');
    const hProg = (typeof sanearHoraProgramadaBackend_ === 'function') ? sanearHoraProgramadaBackend_(a.hora_programada || (ultP && ultP.hora) || tk.hora_programada) : String(a.hora_programada || (ultP && ultP.hora) || '');
    const entNom = tk.entidad_nombre || tk.actividad_nombre || tid;
    const tecNom = a.tecnico_nombre || (ultP && ultP.tecNoms && ultP.tecNoms.join(', ')) || tk.tecnico_asignado || 'Cuadrilla';
    const matResumen = resumirMateriales_(tk.materiales);
    const obsLimpia = sanearMensajeNotif_(a.observacion);
    const aTecIds = String(a.tecnico_id || (ultP && ultP.tecIds && ultP.tecIds.join(',')) || tk.tecnico_id || '').split(/[,;\s]+/).map(function(s) { return s.trim(); }).filter(Boolean);

    // F) CIERRE Y LIQUIDACIÓN DE PUNTOS PARA TÉCNICO (evaluado antes del filtro de cerrados, últimos 7 días)
    if ((ev === 'APROBACION_AUDITORIA' || ev === 'CIERRE' || ev === 'CIERRE_AUDITADO') && estTkUpper === 'CERRADO') {
      if (rol === 'TECNICO' && miTecId && aTecIds.includes(miTecId)) {
        const fMs = a.fecha_registro ? new Date(a.fecha_registro).getTime() : 0;
        if (!fMs || isNaN(fMs) || fMs >= limiteRecienteMs) {
          const ptsNotif = (a.puntos_otorgados !== undefined && a.puntos_otorgados !== null && String(a.puntos_otorgados).trim() !== '')
            ? Number(a.puntos_otorgados)
            : Number(tk.puntos_otorgados || 0);
          const msgPts = (Number.isFinite(ptsNotif) && ptsNotif > 0)
            ? ('Auditoría aprobada con éxito (+ ' + ptsNotif + ' pts acreditados).')
            : 'Auditoría aprobada con éxito (cierre certificado 0 pts).';
          crearItem_('CIERRE_TEC_' + tid, tid, 'LIQUIDACION', 'Certificada', 'military_tech', 'emerald', false, 'Orden Certificada', entNom, msgPts, '', fReg, tk.estado || 'Cerrado');
        }
      }
      return;
    }

    // REGLA SUPREMA: Tickets cerrados o inactivos NO generan notificaciones operativas activas
    if (esTicketCerradoOInactivo_(tk)) return;

    // Ignorar eventos de ciclos pasados superados por una transición posterior del mismo ticket
    const cicloCerrado = !!cicloEstadoCerradoPorTk[tid];

    // A) FALTA DE MATERIAL REPORTADA POR BODEGA (solo si la alerta está activa y pertenece al ciclo actual)
    if (!cicloCerrado && alertaFaltaMaterialActiva && (ev === 'FALTA_MATERIAL' || ev === 'FALTA_MATERIAL_BODEGA')) {
      if (['PENDIENTE_REPROGRAMACION', 'PENDIENTE', 'POSPONER', 'EN_ESPERA'].includes(estTkUpper)) {
        if (rolesFaltaMaterial.includes(rol) || rol === 'BODEGA' || rol === 'ADMIN') {
          crearItem_('FALTA_' + tid + '_' + (a.asignacion_id || fProg), tid, 'FALTA_MATERIAL', 'Falta Material', 'warning', 'rose', true, 'Alerta de Bodega', entNom, obsLimpia || 'Material no disponible. Requiere reprogramación.', matResumen ? '📦 ' + matResumen : '', fReg, tk.estado || 'Reprogramar');
        }
      }
    }

    // A2) CIERRE AUTOMÁTICO DE JORNADA (7:00 PM / RESCATE) (solo ciclo actual)
    if (!cicloCerrado && ev === 'CIERRE_JORNADA_7PM' && estTkUpper === 'PENDIENTE_REPROGRAMACION') {
      if (['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rol)) {
        crearItem_('CIERRE7PM_' + tid + '_' + (a.asignacion_id || fProg), tid, 'CIERRE_JORNADA_7PM', 'Vencida 7:00 PM', 'schedule_send', 'amber', true, 'Retornada a Programación', entNom, (fProg ? 'Visita del ' + fProg + ' no completada a tiempo (' + tecNom + '). ' : '') + (obsLimpia || 'Retornada automáticamente a Programación.'), '', fReg, tk.estado || 'PENDIENTE_REPROGRAMACION');
      }
    }

    // B) PROGRAMACIÓN / REPROGRAMACIÓN (solo si sigue Programado y pertenece a la cuadrilla vigente)
    if (!cicloCerrado && (ev === 'PROGRAMADO' || ev === 'REPROGRAMADO' || ev === 'ASIGNACION') && estTkUpper === 'PROGRAMADO') {
      const esCuadrillaVigente = (ultP && Array.isArray(ultP.tecIds) && ultP.tecIds.length)
        ? (miTecId && ultP.tecIds.includes(miTecId))
        : (miTecId && aTecIds.includes(miTecId));
      if (rol === 'BODEGA' && matResumen) {
        crearItem_('BODEGA_PROG_' + tid + '_' + fProg, tid, 'DESPACHO', 'Alistamiento', 'inventory_2', 'orange', false, 'Alistamiento de Material', entNom, 'Cuadrilla: ' + tecNom + ' · Fecha: ' + fProg + (hProg ? ' ' + hProg : ''), '📦 ' + matResumen, fReg, tk.estado || 'Programado');
      } else if (rol === 'TECNICO' && esCuadrillaVigente) {
        crearItem_('TEC_PROG_' + tid + '_' + fProg, tid, 'AGENDA', 'Orden Asignada', 'calendar_month', 'blue', false, 'Orden en tu Ruta', entNom + (tk.zona ? ' (' + tk.zona + ')' : ''), 'Visita programada para ' + fProg + (hProg ? ' ' + hProg : ''), matResumen ? '📦 ' + matResumen : '', fReg, tk.estado || 'Programado');
      } else if (['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC', 'SOPORTE', 'NOC'].includes(rol)) {
        crearItem_('OPS_PROG_' + tid + '_' + fProg, tid, 'AGENDA', 'Agendada', 'event_available', 'blue', false, 'Orden Agendada', entNom, 'Cuadrilla: ' + tecNom + ' · Fecha: ' + fProg + (hProg ? ' ' + hProg : ''), matResumen ? '📦 ' + matResumen : '', fReg, tk.estado || 'Programado');
      }
    }

    // C) ENVIADO A AUDITORÍA (solo ciclo actual)
    if (!cicloCerrado && ev === 'AUDITORIA_SOLICITADA' && estTkUpper === 'AUDITAR') {
      if (['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rol)) {
        crearItem_('AUDIT_REQ_' + tid, tid, 'AUDITORIA', 'Auditoría', 'verified', 'amber', false, 'Pendiente de Auditoría', entNom, 'Ejecutado por ' + tecNom + '. Listo para revisión de evidencias.', '', fReg, tk.estado || 'Auditar');
      }
    }

    // D) RECHAZO DOCUMENTAL (solo ciclo actual)
    if (!cicloCerrado && (ev === 'RECHAZO_EVIDENCIAS' || ev === 'RECHAZO_DOCUMENTAL') && ['REVISOR_SOPORTE', 'DEBUILT_PENDIENTE'].includes(estTkUpper)) {
      if (['ADMIN', 'SOPORTE', 'NOC', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rol)) {
        crearItem_('SUBSANAR_' + tid + '_' + (a.asignacion_id || ''), tid, 'SUBSANACION', 'Subsanar Evidencias', 'photo_camera', 'amber', true, 'Subsanar Evidencias', entNom, obsLimpia || 'Se requiere completar el registro fotográfico o documental.', '', fReg, tk.estado || 'Rechazado');
      }
    }

    // E) RECHAZO DE CAMPO / REPROGRAMAR (solo ciclo actual)
    if (!cicloCerrado && (ev === 'RECHAZO_REPROGRAMAR' || ev === 'RECHAZO_AUDITORIA' || ev === 'RECHAZO_ACTIVIDAD_INCOMPLETA') && estTkUpper === 'PENDIENTE_REPROGRAMACION') {
      if (['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rol)) {
        crearItem_('REPROG_' + tid + '_' + (a.asignacion_id || ''), tid, 'REPROGRAMACION', 'Reprogramar', 'event_busy', 'rose', true, 'Reprogramación en Terreno', entNom, obsLimpia || 'Actividad incompleta en campo. Requiere nueva visita.', '', fReg, tk.estado || 'Reprogramar');
      }
    }

    // Marcar el fin del ciclo vigente para este ticket si el evento no es multi-fila PROGRAMADO del mismo lote
    if (!cicloCerrado && EV_CICLO_SIGUIENTE.includes(ev)) {
      const esMismoLoteProg = (ev === 'PROGRAMADO' || ev === 'REPROGRAMADO' || ev === 'ASIGNACION') && ultP &&
        a.fecha_registro && Math.abs(new Date(a.fecha_registro).getTime() - ultP.ts) <= 2000;
      if (!esMismoLoteProg) cicloEstadoCerradoPorTk[tid] = true;
    }
  });

  // 2. Escanear también el estado vivo de los Tickets activos para garantizar cobertura total por rol
  tickets.slice().reverse().forEach(function(tk) {
    if (!tk || !tk.ticket_id || esTicketCerradoOInactivo_(tk)) return;
    const tid = String(tk.ticket_id).trim();
    const est = String(tk.estado || '').trim();
    const estU = est.toUpperCase();
    const ultP = mapaUltimaProg[tid];
    const fProg = (typeof sanearFechaProgramadaBackend_ === 'function') ? sanearFechaProgramadaBackend_(tk.fecha_programada || (ultP && ultP.fecha)) : String(tk.fecha_programada || (ultP && ultP.fecha) || '');
    const fAct = formatearFechaNotif_(tk.fecha_actualizacion || tk.fecha_creacion || fProg);
    const matResumen = resumirMateriales_(tk.materiales);
    const entNom = tk.entidad_nombre || tk.actividad_nombre || tid;
    const tecNom = tk.tecnico_nombre || tk.tecnico_asignado || (ultP && ultP.tecNoms && ultP.tecNoms.join(', ')) || 'Cuadrilla';
    const tkTecIds = (ultP && ultP.tecIds && ultP.tecIds.length)
      ? ultP.tecIds
      : String(tk.tecnico_id || '').split(/[,;\s]+/).map(function(s) { return s.trim(); }).filter(Boolean);

    if (rol === 'BODEGA' && matResumen) {
      crearItem_('BODEGA_ACT_' + tid, tid, 'DESPACHO', 'Alistamiento', 'inventory_2', 'orange', estU === 'PENDIENTE_REPROGRAMACION', 'Alistamiento de Material', entNom, (tk.actividad_nombre || 'Servicio') + ' · Cuadrilla: ' + tecNom + (fProg ? ' · ' + fProg : ''), '📦 ' + matResumen, fAct, est);
    }
    const yaEmitioReprog = !!(vistosTipo[tid + '|REPROGRAMACION'] || vistosTipo[tid + '|CIERRE_JORNADA_7PM'] || vistosTipo[tid + '|FALTA_MATERIAL']);
    if (estU === 'PENDIENTE_REPROGRAMACION' && !yaEmitioReprog && ['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rol)) {
      crearItem_('TK_REPROG_' + tid, tid, 'REPROGRAMACION', 'Reagendar', 'update', 'amber', true, 'Reprogramación Pendiente', entNom, 'La orden requiere reagendamiento operativo o revisión.', matResumen ? '📦 ' + matResumen : '', fAct, est);
    }
    if (estU === 'AUDITAR' && ['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rol)) {
      crearItem_('AUDIT_REQ_' + tid, tid, 'AUDITORIA', 'Auditoría', 'verified', 'amber', true, 'Pendiente de Auditoría', entNom, 'Ejecutado por ' + tecNom + '. Listo para revisión de evidencias.', '', fAct, est);
    }
    if (estU === 'PROGRAMADO' && ['ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC', 'SOPORTE', 'NOC'].includes(rol)) {
      crearItem_('TK_PROG_' + tid, tid, 'AGENDA', 'Agendada', 'event_available', 'blue', false, 'Orden Programada', entNom, 'Cuadrilla: ' + tecNom + (fProg ? ' · Visita: ' + fProg : ''), matResumen ? '📦 ' + matResumen : '', fAct, est);
    }
    if ((estU === 'PROGRAMADO' || estU === 'PENDIENTE') && rol === 'TECNICO' && miTecId && tkTecIds.includes(miTecId)) {
      crearItem_('TK_TEC_' + tid, tid, 'AGENDA', 'En Ruta', 'engineering', 'blue', estU === 'PENDIENTE', 'Orden en tu Ruta (' + est + ')', entNom + (tk.zona ? ' · ' + tk.zona : ''), fProg ? 'Fecha de visita: ' + fProg : 'Visita pendiente por ejecutar', matResumen ? '📦 ' + matResumen : '', fAct, est);
    }
  });

  // Priorizar alertas críticas sin truncarlas cuando existan >25 notificaciones rutinarias
  items.sort(function(a, b) {
    return (b.critica ? 1 : 0) - (a.critica ? 1 : 0);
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
      const bLenNotif = typeof bytesUtf8Longitud_ === 'function' ? bytesUtf8Longitud_(jsonNotif) : (jsonNotif.length * 2);
      if (bLenNotif < 95000) notifCache.put(notifCacheKey, jsonNotif, 45);
    }
  } catch (_) {}
  return salidaNotif;
}
