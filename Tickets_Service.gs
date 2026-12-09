/**
 * Tickets_Service.gs — Servicio Consolidado de Tickets: Consultas, Operaciones y Ciclo de Vida.
 * Consolidado arquitectónicamente desde Consultas_Tickets.gs, Tickets_Operaciones.gs y Tickets_CicloVida.gs.
 */

/* --- SOURCE: Consultas_Tickets.gs --- */
/**
 * Consultas_Tickets.gs — Read-models, paginación, métricas y detalle de tickets.
 * Módulo desacoplado de Consultas (SRP). Retorna DTOs serializados para cliente.
 */

let _memResumenTicketsCache = { ver: '', data: null };

function hashCortoCache_(s) {
  const txt = String(s || '');
  try {
    if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.computeDigest === 'function' && Utilities.DigestAlgorithm && Utilities.DigestAlgorithm.MD5) {
      const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, txt);
      return bytes.map(b => ((b < 0 ? b + 256 : b).toString(16).padStart(2, '0'))).join('').slice(0, 16);
    }
  } catch (_) {}
  let h = 2166136261;
  for (let i = 0; i < txt.length; i++) {
    h ^= txt.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function parsearFechaTsSafe_(val) {
  if (!val) return 0;
  if (val instanceof Date) return isNaN(val.getTime()) ? 0 : val.getTime();
  const s = String(val).trim();
  if (!s) return 0;
  const mLat = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (mLat) {
    const dL = new Date(Number(mLat[3]), Number(mLat[2]) - 1, Number(mLat[1]), Number(mLat[4] || 0), Number(mLat[5] || 0), Number(mLat[6] || 0));
    return isNaN(dL.getTime()) ? 0 : dL.getTime();
  }
  const isoLike = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(s) ? s.replace(' ', 'T') : s;
  const d = new Date(isoLike);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function resumenTickets_(tickets, versionHint){
  const verHint = String(versionHint || '').trim();
  const usarCache = verHint !== '';
  if (usarCache && _memResumenTicketsCache.ver === verHint && _memResumenTicketsCache.data) {
    return Object.assign({}, _memResumenTicketsCache.data);
  }
  if (usarCache) {
    try {
      const c = CacheService.getScriptCache();
      const raw = c ? c.get('resumen_o1_' + verHint) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          _memResumenTicketsCache = { ver: verHint, data: parsed };
          return Object.assign({}, parsed);
        }
      }
    } catch (_) {}
  }

  const r = { total: 0, creados: 0, programados: 0, pendientes: 0, auditar: 0, cerrados: 0, cancelados: 0, activas: 0, bodega: 0, por_asignar: 0, criticos: 0, hoy: 0, cobertura_ruta: 0, tasa_cierre: 0 };
  const list = Array.isArray(tickets) ? tickets : tableCachedO1_('Tickets', 120);
  if (!Array.isArray(list) || list.length === 0) return r;

  const hoyColIso = (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function')
    ? Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd')
    : new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);

  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t) continue;
    const rawE = String(t.estado || t.Estado || '').trim();
    if (!rawE) continue;
    const e = rawE.toUpperCase();
    r.total++;

    const rawFc = t.fecha_creacion || t.creado_en || '';
    let fcIso = '';
    if (rawFc instanceof Date && !isNaN(rawFc.getTime())) {
      fcIso = (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function')
        ? Utilities.formatDate(rawFc, 'America/Bogota', 'yyyy-MM-dd')
        : new Date(rawFc.getTime() - 5 * 3600000).toISOString().slice(0, 10);
    } else if (rawFc) {
      const sFc = String(rawFc).trim();
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(sFc)) {
        const dFc = new Date(sFc);
        if (!isNaN(dFc.getTime())) {
          fcIso = (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function')
            ? Utilities.formatDate(dFc, 'America/Bogota', 'yyyy-MM-dd')
            : new Date(dFc.getTime() - 5 * 3600000).toISOString().slice(0, 10);
        }
      } else {
        const mLatFc = sFc.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        fcIso = mLatFc ? (mLatFc[3] + '-' + mLatFc[2].padStart(2, '0') + '-' + mLatFc[1].padStart(2, '0')) : sFc.slice(0, 10);
      }
    }
    if (fcIso === hoyColIso) r.hoy++;

    if (e === 'CREADO') { r.creados++; r.por_asignar++; }
    else if (e === 'PROGRAMADO') r.programados++;
    else if (e === 'PENDIENTE' || e === 'EN_ESPERA' || e === 'PENDIENTE_REPROGRAMACION' || e === 'POSPONER') { r.pendientes++; r.por_asignar++; }
    else if (e === 'REVISOR_SOPORTE' || e === 'DEBUILT_PENDIENTE') { r.pendientes++; }
    else if (e === 'AUDITAR') r.auditar++;
    else if (e === 'CERRADO') r.cerrados++;
    else if (e === 'CANCELADO') r.cancelados++;

    if (e !== 'CERRADO' && e !== 'CANCELADO') {
      const prio = String(t.prioridad || t.Prioridad || '').toUpperCase();
      if (prio === 'ALTA' || prio === 'CRITICA' || prio === 'CRÍTICA') r.criticos++;
      const mats = t.materiales;
      const esRetBod = /RETIRO BODEGA/i.test(String(t.descripcion || '')) || /DESINSTAL/i.test(String(t.actividad_nombre || ''));
      if (esRetBod) {
        r.bodega++;
      } else if (mats) {
        const mStr = (typeof mats === 'string') ? mats.trim() : '';
        if ((mStr && !['[]','{}','""','null','Sin materiales requeridos'].includes(mStr)) || (Array.isArray(mats) && mats.length > 0)) r.bodega++;
      }
    }
  }

  r.activas = r.total - r.cerrados - r.cancelados;
  r.cobertura_ruta = r.activas > 0 ? Math.round((r.programados / r.activas) * 100) : 0;
  r.tasa_cierre = r.total > 0 ? Math.round((r.cerrados / r.total) * 100) : 0;

  if (verHint) {
    _memResumenTicketsCache = { ver: verHint, data: r };
    try {
      const c = CacheService.getScriptCache();
      if (c) c.put('resumen_o1_' + verHint, JSON.stringify(r), 120);
    } catch (_) {}
  }
  return r;
}
function obtenerArranque(omitirCatalogos){
  const u = usuario_();
  let versionActual = '';
  try {
    const cacheV = CacheService.getScriptCache();
    versionActual = cacheV ? (cacheV.get('version_estado') || '') : '';
    if (!versionActual) {
      const shAud = ss_().getSheetByName('Registro_Cambios') || ss_().getSheetByName('Auditoria');
      const shTk = ss_().getSheetByName('Tickets');
      versionActual = (shAud ? shAud.getLastRow() : 0) + '_' + (shTk ? shTk.getLastRow() : 0);
      if (cacheV) cacheV.put('version_estado', versionActual, 600);
    }
  } catch (_) {
    const shAud = ss_().getSheetByName('Registro_Cambios') || ss_().getSheetByName('Auditoria');
    const shTk = ss_().getSheetByName('Tickets');
    versionActual = (shAud ? shAud.getLastRow() : 0) + '_' + (shTk ? shTk.getLastRow() : 0);
  }
  try {
    if (typeof rescatarTicketsVencidosAuto_ === 'function') {
      const resResc = rescatarTicketsVencidosAuto_(versionActual);
      if (resResc && resResc.reasignados > 0) {
        try {
          const cacheV2 = CacheService.getScriptCache();
          const ver2 = cacheV2 ? (cacheV2.get('version_estado') || '') : '';
          if (ver2) versionActual = ver2;
          else versionActual = invalidarVersionEstado_();
        } catch (_) {}
      }
    }
  } catch (_) {}
  // Pre-carga del primer lote paginado de tickets para arranque instantáneo (0 roundtrips adicionales)
  const primerLote = listarTicketsPaginado({ pagina: 1, limite: 20, estado: 'activas', _versionHint: versionActual });
  const resumen = u.rol === 'BODEGA'
    ? { total: (primerLote && primerLote.total) || 0, creados: 0, programados: 0, pendientes: 0, auditar: 0, cerrados: 0, activas: (primerLote && primerLote.total) || 0, bodega: (primerLote && primerLote.total) || 0, por_asignar: 0, criticos: 0, hoy: 0, cobertura_ruta: 0, tasa_cierre: 0 }
    : (u.rol === 'TECNICO'
      ? ((primerLote && primerLote.resumen) || { total: (primerLote && primerLote.total) || 0, creados: 0, programados: 0, pendientes: 0, auditar: 0, cerrados: 0, activas: (primerLote && primerLote.total) || 0, bodega: 0, por_asignar: 0, criticos: 0, hoy: 0, cobertura_ruta: 0, tasa_cierre: 0 })
      : ((primerLote && primerLote.resumen) || resumenTickets_(tableCachedO1_('Tickets', 120))));
  return serializarParaCliente_({
    sesion: {
      usuario: {
        email: u.email,
        nombre: u.nombre,
        rol: u.rol,
        rolReal: u.rolReal || u.rol,
        esAdminReal: (u.rolReal || u.rol) === 'ADMIN',
        alerta_material_email: !!u.alerta_material_email
      },
      permisos: permisosDeRol_(u.rol)
    },
    version: versionActual,
    catalogos: (omitirCatalogos === true || u.rol === 'TECNICO' || u.rol === 'BODEGA') ? null : {
      actividades: catalogoActivo_('Actividades'),
      tecnicos: catalogoActivo_('Tecnicos'),
      materiales: catalogoActivo_('Materiales'),
      nodos: catalogoActivo_('Infraestructura'),
      usuarios: catalogoActivo_('Usuarios')
    },
    resumen: resumen,
    ticketsIniciales: primerLote,
    serverTs: Date.now()
  });
}

/**
 * Alias canónico comprimido para Bootstrap Inicial de sesión, catálogos y lote inicial.
 */
function obtenerBootstrapInicial(omitirCatalogos) {
  return obtenerArranque(omitirCatalogos);
}

/**
 * Sincronización ultraligera por Deltas (~40ms sin cambios):
 * Si clientVersion === version_estado en caché, retorna { changed: false } con payload mínimo.
 */
function obtenerDeltaSync(clientVersion) {
  const u = usuario_();
  let versionActual = '';
  try {
    const cache = CacheService.getScriptCache();
    versionActual = cache ? (cache.get('version_estado') || '') : '';
    if (!versionActual) {
      const shAud = ss_().getSheetByName('Registro_Cambios') || ss_().getSheetByName('Auditoria');
      const shTk = ss_().getSheetByName('Tickets');
      versionActual = (shAud ? shAud.getLastRow() : 0) + '_' + (shTk ? shTk.getLastRow() : 0);
      if (cache) cache.put('version_estado', versionActual, 120);
    }
  } catch (_) {
    versionActual = String(Date.now());
  }

  if (clientVersion && String(clientVersion) === String(versionActual)) {
    return serializarParaCliente_({
      ok: true,
      changed: false,
      version: versionActual,
      serverTs: Date.now()
    });
  }

  const lote = listarTicketsPaginado({ pagina: 1, limite: 20, estado: 'activas', _versionHint: versionActual });
  const resumen = u.rol === 'BODEGA'
    ? { total: (lote && lote.total) || 0, creados: 0, programados: 0, pendientes: 0, auditar: 0, cerrados: 0, activas: (lote && lote.total) || 0, bodega: (lote && lote.total) || 0, por_asignar: 0, criticos: 0, hoy: 0, cobertura_ruta: 0, tasa_cierre: 0 }
    : (u.rol === 'TECNICO'
      ? ((lote && lote.resumen) || { total: (lote && lote.total) || 0, creados: 0, programados: 0, pendientes: 0, auditar: 0, cerrados: 0, activas: (lote && lote.total) || 0, bodega: 0, por_asignar: 0, criticos: 0, hoy: 0, cobertura_ruta: 0, tasa_cierre: 0 })
      : ((lote && lote.resumen) || resumenTickets_(tableCachedO1_('Tickets', 120))));

  return serializarParaCliente_({
    ok: true,
    changed: true,
    version: versionActual,
    resumen: resumen,
    ticketsIniciales: lote,
    serverTs: Date.now()
  });
}

/**
 * Verificación ultraligera de versión de base de datos (~100 ms).
 * Lee los metadatos de filas de Auditoria y Tickets sin procesar arrays ni rangos pesados.
 */

function tipoTicketInferido_(t) {
  const entTipo = String(t.tipo_entidad || t.entidad_tipo || '').toUpperCase().trim();
  if (entTipo === 'ESCUELA') return 'ESCUELA';
  if (entTipo === 'INFRAESTRUCTURA' || entTipo === 'INFRA') return 'INFRAESTRUCTURA';
  if (entTipo === 'INTERNO') return 'INTERNO';

  let tipo = String(t.tipo_ticket || '').toUpperCase().trim();
  if (!tipo || tipo === 'CLIENTE') {
    const entId = String(t.entidad_id || '').toUpperCase().trim();
    if (entId.indexOf('ESC-') === 0) return 'ESCUELA';
    if (entId.indexOf('INF') === 0) return 'INFRAESTRUCTURA';
  }
  if (!tipo) {
    const id = String(t.ticket_id || '').toUpperCase();
    if (id.indexOf('INT-') === 0) tipo = 'INTERNO';
    else if (id.indexOf('OR-') === 0) tipo = 'CLIENTE';
  }
  return tipo;
}

function enriquecerPuntosSiFaltan_(t, actObjFn) {
  if (!t) return;
  const estU = String(t.estado || t.Estado || '').trim().toUpperCase();
  if (estU === 'CANCELADO') {
    t.puntos_otorgados = 0;
    return;
  }
  const valStr = (t.puntos_otorgados === undefined || t.puntos_otorgados === null) ? '' : String(t.puntos_otorgados).trim();
  if (valStr !== '') return; // Respeta 0 explícito (Regla #7 o ajuste administrativo/BD)
  if (estU === 'CERRADO' || tipoTicketInferido_(t) === 'INTERNO') return;
  const actObj = typeof actObjFn === 'function' ? actObjFn() : null;
  if (actObj && actObj.valor !== undefined && actObj.valor !== '') {
    t.puntos_otorgados = calcularPuntosTipologia_(actObj, tipoTicketInferido_(t), null);
  }
}

function sincronizarPuntosCierreAsignaciones_(ticketId, nuevosPuntos) {
  const tkIdStr = String(ticketId || '').trim();
  if (!tkIdStr) return;
  const ptsNum = Math.max(0, Number(nuevosPuntos || 0) || 0);
  limpiarMemRowsCache_('Asignaciones', false, true);
  const asigs = (rows_('Asignaciones') || []).filter(a => String(a.ticket_id || '').trim() === tkIdStr);
  const cierres = asigs.filter(a => ['CIERRE', 'CIERRE_AUDITADO'].includes(String(a.evento || '').trim().toUpperCase()));
  if (!cierres.length) return;
  const conTs = cierres.map(c => ({ row: c, ts: parsearFechaTsSafe_(c.fecha_registro) }));
  const maxTs = conTs.reduce((m, x) => (x.ts > m ? x.ts : m), 0);
  const ultCierres = maxTs > 0
    ? conTs.filter(x => x.ts > 0 && Math.abs(x.ts - maxTs) <= 2000).map(x => x.row)
    : [cierres[cierres.length - 1]];
  const ultSet = new Set(ultCierres);
  const prevObsoletos = conTs.filter(x => !ultSet.has(x.row)).map(x => x.row);
  const targetLote = ultCierres.length ? ultCierres : [cierres[cierres.length - 1]];
  const porFila = ptsNum <= 0 ? 0 : Number((ptsNum / targetLote.length).toFixed(2));
  prevObsoletos.forEach(c => {
    if (c._row && Number(c.puntos_otorgados || 0) !== 0) {
      update_('Asignaciones', c._row, { puntos_otorgados: 0 });
    }
  });
  targetLote.forEach(c => {
    if (c._row) update_('Asignaciones', c._row, { puntos_otorgados: porFila });
  });
}

// Sanea un teléfono para que sea seguro (dígitos, espacios,
// guiones, paréntesis y '+'; cualquier otro carácter se elimina).
function sanearTelefono_(v) {
  return String(v == null ? '' : v).replace(/[^0-9 +()\-]/g, '').trim();
}

// Resuelve la estructura completa de contacto (principal + respaldo) para un ticket.
function datosContactoTicket_(t, mapaTels) {
  const vacio = { telefono: '', telefono_respaldo: '', contacto_respaldo_nombre: '', contacto_respaldo_cargo: '' };
  if (!t) return vacio;
  let tipo = String(t.tipo_entidad || '').toUpperCase().trim();
  if (!tipo) tipo = tipoTicketInferido_(t);
  if (!tipo) tipo = 'CLIENTE';
  const id = String(t.entidad_id || '').trim();
  if (tipo === 'INTERNO' && !id) return vacio;

  const mapa = mapaTels || mapaTelefonosEntidades_();
  let res = null;

  if (id) {
    res = mapa[tipo + '_' + id] || mapa[tipo + '_' + id.toUpperCase()];
    if (!res) res = mapa['CLIENTE_' + id] || mapa['ESCUELA_' + id] || mapa['INFRAESTRUCTURA_' + id] || mapa['INFRA_' + id];
    if (!res) res = mapa['ID_' + id] || mapa['ID_' + id.toUpperCase()] || mapa[id];
  }

  if (!res && t.entidad_nombre) {
    const nomNorm = normalizarBusqueda_(String(t.entidad_nombre).trim());
    if (nomNorm) res = mapa['NOM_' + nomNorm];
  }

  if (!res) return vacio;

  if (typeof res === 'string') {
    return {
      telefono: sanearTelefono_(res),
      telefono_respaldo: '',
      contacto_respaldo_nombre: '',
      contacto_respaldo_cargo: ''
    };
  }

  return {
    telefono: sanearTelefono_(res.telefono),
    telefono_respaldo: sanearTelefono_(res.telefono_respaldo),
    contacto_respaldo_nombre: String(res.contacto_respaldo_nombre || '').trim(),
    contacto_respaldo_cargo: String(res.contacto_respaldo_cargo || '').trim()
  };
}

function asignarZonaTicket_(t, mapa) {
  if (t.zona) return t.zona;
  const entIdStr = String(t.entidad_id || '').trim();
  if (!entIdStr || t.tipo_ticket === 'INTERNO' || t.tipo_entidad === 'INTERNO') return 'INTERNA';
  const tipo = (tipoTicketInferido_(t) || String(t.tipo_entidad || 'CLIENTE')).toUpperCase().trim();
  // Mapa v2: valores {zona, latitud, longitud}; tolera el formato string viejo.
  const obj = mapa[tipo + '_' + entIdStr] || mapa['ID_' + entIdStr] || mapa[entIdStr];
  if (obj && typeof obj === 'object') return obj.zona || '';
  return String(obj || '');
}

function detalleTicket(id){
   const u = usuario_();
   const idBuscadoStr = String(id == null ? '' : id).trim();
   const rolDet = (u && u.rol) ? String(u.rol).trim().toUpperCase() : 'ANON';
   const miTecIdDet = (rolDet === 'TECNICO') ? (u.tecnico_id || tecnicoIdPorEmail_(u.email) || '') : '';
   if (rolDet === 'TECNICO' && !miTecIdDet) throw new Error('No tiene permisos para consultar este ticket.');

   let verDet = '';
   let cacheDet = null;
   try {
     cacheDet = CacheService.getScriptCache();
     verDet = (typeof obtenerVersionEstadoSegura_ === 'function')
       ? obtenerVersionEstadoSegura_(cacheDet)
       : ((cacheDet && cacheDet.get('version_estado')) || (typeof invalidarVersionEstado_ === 'function' ? invalidarVersionEstado_() : ''));
   } catch (_) {}
   const detKey = verDet ? ('det_tk_v1_' + verDet + '_' + rolDet + (miTecIdDet ? ('_' + miTecIdDet) : '') + '_' + idBuscadoStr) : '';
   if (detKey && detKey.length <= 220) {
     try {
       const rawHit = cacheDet ? cacheDet.get(detKey) : null;
       if (rawHit) {
         const parsed = JSON.parse(rawHit);
         if (parsed && parsed.ticket) return parsed;
       }
     } catch (_) {}
   }

   let ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', id);
   if (!ticket) {
     ticket = buscarTicketEnHistorico_(id);
   }
   if(!ticket)throw Error('Ticket no encontrado.');
   const mapaZ = mapaZonasEntidades_();
   ticket.zona = asignarZonaTicket_(ticket, mapaZ);
   // Coordenadas de la entidad desde el mapa v2 (mismo lookup O(1) que el listado).
   const tipoInfDet = tipoTicketInferido_(ticket);
   if (tipoInfDet !== 'INTERNO' && ticket.entidad_id) {
     const entIdDet = String(ticket.entidad_id).trim();
     const objC = mapaZ[String(tipoInfDet || ticket.tipo_entidad || 'CLIENTE').toUpperCase() + '_' + entIdDet] || mapaZ['ID_' + entIdDet];
     if (objC && typeof objC === 'object') { ticket.latitud = objC.latitud || ''; ticket.longitud = objC.longitud || ''; }
   }
   // BLOQUE 2.3: teléfono y contacto de respaldo de la entidad (modales de detalle).
   const cDet = datosContactoTicket_(ticket);
   ticket.telefono_entidad = cDet.telefono;
   ticket.telefono_respaldo = cDet.telefono_respaldo;
   ticket.contacto_respaldo_nombre = cDet.contacto_respaldo_nombre;
   ticket.contacto_respaldo_cargo = cDet.contacto_respaldo_cargo;

    // Herencia dinámica de puntos de la actividad solo si está vacío y no es Cancelado/Cerrado
    enriquecerPuntosSiFaltan_(ticket, () => {
      const normId_ = v => String(v == null ? '' : v).trim().toLowerCase();
      return buscarActividadCacheada_(x => normId_(x.actividad_id) === normId_(ticket.actividad_id) || (x.nombre_actividad && normId_(x.nombre_actividad) === normId_(ticket.actividad_nombre)) || (x.nombre && normId_(x.nombre) === normId_(ticket.actividad_nombre)));
    });
   // Historial: lectura desde caché O(1) de Asignaciones (append-only, solo lectura).
   let historial = (tableCachedO1_('Asignaciones', 120) || []).filter(x => String(x.ticket_id == null ? '' : x.ticket_id).trim() === idBuscadoStr);
   if (historial.length === 0 && ticket._esHistorico) {
     historial = buscarHistorialEnHistorico_(id);
   }
   let tecAsignado = '', tecId = '', fecProg = '', horProg = '';
   let estadoVisita = '', ultimaObsVisita = '', ultimoEvento = '';
   if (historial.length > 0) {
     let ultEventoVisita = null;
     const evVisSet = { VISITA_CONFIRMADA: 1, VISITA_NOVEDAD: 1, PROGRAMADO: 1, REPROGRAMADO: 1, RECHAZO_DOCUMENTAL: 1, RECHAZO_ACTIVIDAD_INCOMPLETA: 1, RECHAZO_AUDITORIA: 1, RECHAZO_REPROGRAMAR: 1, RECHAZO_EVIDENCIAS: 1, VISITA_PARCIAL_PENDIENTE: 1, SUBSANACION_EVIDENCIAS: 1 };
     const evIgnorarVisita = { EVIDENCIAS_REEMPLAZADAS: 1, CAMBIO_ESTADO_ADMIN: 1 };
     if (typeof resolverCuadrillaCompletaTicket_ === 'function') {
       const cuadDet = resolverCuadrillaCompletaTicket_(ticket, historial);
       tecAsignado = cuadDet.nombreStr;
       tecId = cuadDet.idStr;
       fecProg = cuadDet.fechaProgramada || '';
       horProg = cuadDet.horaProgramada || '';
     }
     for (let i = historial.length - 1; i >= 0; i--) {
       const h = historial[i];
       if (!h) continue;
       const evH = String(h.evento || '').trim().toUpperCase();
       if (!ultEventoVisita && !evIgnorarVisita[evH] && (h.estado_visita || evVisSet[evH])) {
         ultEventoVisita = h;
         break;
       }
     }
     if (ultEventoVisita) {
       estadoVisita = ultEventoVisita.estado_visita || (ultEventoVisita.evento === 'VISITA_CONFIRMADA' ? 'Confirmada' : (ultEventoVisita.evento === 'VISITA_NOVEDAD' ? 'Por Confirmar' : ''));
       ultimaObsVisita = ultEventoVisita.observacion || '';
       ultimoEvento = ultEventoVisita.evento || '';
     }
   }
   ticket.tecnico_asignado = tecAsignado;
   ticket.tecnico_id = tecId;
   if (!ticket.fecha_programada) ticket.fecha_programada = fecProg;
   if (!ticket.hora_programada) ticket.hora_programada = horProg;
   if (ticket.estado === 'Programado' && estadoVisita !== 'Confirmada') {
     estadoVisita = 'Por Confirmar';
   }
   ticket.estado_visita = estadoVisita;
   ticket.ultima_observacion_visita = ultimaObsVisita;
   ticket.ultimo_evento = ultimoEvento;
   ticket.tipo_ticket = tipoTicketInferido_(ticket);

   let resDetalle = null;
   // FASE 3: Validación de seguridad y proyección DTO para TECNICO y BODEGA
   if (rolDet === 'TECNICO') {
     const tecIdTicket = String(ticket.tecnico_id || '');
     const enTicketVigente = tecIdTicket.split(/[,;\s]+/).map(s => s.trim()).includes(miTecIdDet);
     const estDetU = String(ticket.estado || '').trim().toUpperCase();
     let enCierreHist = false;
     if (['CERRADO', 'AUDITAR', 'REVISOR_SOPORTE'].includes(estDetU) && Array.isArray(historial) && historial.length) {
       const evCierreSetDet = new Set(['CIERRE', 'CIERRE_AUDITADO', 'AUDITORIA_SOLICITADA']);
       const evResetSetDet = new Set(['PROGRAMADO', 'REPROGRAMADO', 'RECHAZO_JEFE', 'RECHAZO_AUDITORIA', 'CAMBIO_ESTADO_ADMIN']);
       let tsMaxCierreDet = -1;
       let tsResetDet = -1;
       const cierreRowsDet = [];
       for (let i = 0; i < historial.length; i++) {
         const h = historial[i];
         const evH = String(h.evento || '').trim().toUpperCase();
         const tsH = parsearFechaTsSafe_(h.fecha_registro);
         if (evResetSetDet.has(evH) && tsH > tsResetDet) tsResetDet = tsH;
         if (evCierreSetDet.has(evH)) {
           cierreRowsDet.push({ row: h, ts: tsH, idx: i });
           if (tsH > tsMaxCierreDet) tsMaxCierreDet = tsH;
         }
       }
       if (cierreRowsDet.length && !(tsResetDet > 0 && tsMaxCierreDet > 0 && tsResetDet > tsMaxCierreDet)) {
         const ultBatchDet = tsMaxCierreDet > 0
           ? cierreRowsDet.filter(x => x.ts > 0 && Math.abs(x.ts - tsMaxCierreDet) <= 2000)
           : [cierreRowsDet[cierreRowsDet.length - 1]];
         enCierreHist = ultBatchDet.some(x => String(x.row.tecnico_id || '').split(/[,;\s]+/).map(s => s.trim()).includes(miTecIdDet));
       }
     }

     if (!enTicketVigente && !enCierreHist) {
       throw new Error('No tiene permisos para consultar este ticket.');
     }

     const ticketDTO = proyectarTicketsPorRol_(ticket, u, true);
     const historialDTO = (historial || []).map(h => ({
       evento: h.evento,
       fecha_registro: h.fecha_registro,
       fecha_programada: h.fecha_programada,
       hora_programada: h.hora_programada,
       tecnico_nombre: h.tecnico_nombre,
       estado_visita: h.estado_visita,
       observacion: h.observacion,
       puntos_otorgados: h.puntos_otorgados
     }));

     resDetalle = serializarParaCliente_({ ticket: ticketDTO, historial: historialDTO });
   } else if (rolDet === 'BODEGA') {
     const ticketDTO = proyectarTicketsPorRol_(ticket, u);
     if (!ticketDTO) {
       throw new Error('No tiene permisos para consultar este ticket.');
     }
     const historialDTO = (historial || []).map(h => ({
       evento: h.evento,
       fecha_registro: h.fecha_registro,
       fecha_programada: h.fecha_programada,
       hora_programada: h.hora_programada,
       tecnico_nombre: h.tecnico_nombre,
       estado_visita: h.estado_visita,
       observacion: h.observacion,
       puntos_otorgados: h.puntos_otorgados
     }));
     resDetalle = serializarParaCliente_({ ticket: ticketDTO, historial: historialDTO });
   } else {
     resDetalle = serializarParaCliente_({ ticket, historial });
   }

   if (cacheDet && detKey.length <= 220) {
     try {
       const jDet = JSON.stringify(resDetalle);
       const bDet = (typeof bytesUtf8Longitud_ === 'function') ? bytesUtf8Longitud_(jDet) : jDet.length;
       if (bDet < 95000) cacheDet.put(detKey, jDet, 180);
     } catch (_) {}
   }
   return resDetalle;
}
const CATALOGO_HOJA_ = { clientes:'Clientes', escuelas:'Escuelas', infraestructura:'Infraestructura', actividades:'Actividades', materiales:'Materiales', tecnicos:'Tecnicos' };

function listarTicketsPaginado(f){
  const u = usuario_();
  f = f || {};
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const limite = Math.min(Math.max(1, Number(f.limite) || 20), 250);
  const q = String(f.buscar || '').toLowerCase().trim();
  const normSinTilde = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
  const fPrioridad = normSinTilde(f.prioridad);
  const fTipo = String(f.tipo || '').trim().toUpperCase();
  const fZona = String(f.zona || '').trim().toUpperCase();
  const rolLtp = (u && u.rol) ? String(u.rol).trim().toUpperCase() : 'ANON';
  const miTecIdLtp = (rolLtp === 'TECNICO') ? (u.tecnico_id || tecnicoIdPorEmail_(u.email) || '') : '';
  if (rolLtp === 'TECNICO' && !miTecIdLtp) {
    return serializarParaCliente_({ tickets: [], total: 0, pagina: 1, paginas: 1, zonas: [] });
  }

  let cacheLtp = null;
  let verLtp = f._versionHint || '';
  if (f.forceRefresh) {
    if (typeof limpiarMemRowsCache_ === 'function') {
      limpiarMemRowsCache_('Tickets', false, false);
      limpiarMemRowsCache_('Asignaciones', false, false);
    }
  } else {
    try {
      cacheLtp = CacheService.getScriptCache();
      if (!verLtp) {
        verLtp = (typeof obtenerVersionEstadoSegura_ === 'function')
          ? obtenerVersionEstadoSegura_(cacheLtp)
          : ((cacheLtp && cacheLtp.get('version_estado')) || (typeof invalidarVersionEstado_ === 'function' ? invalidarVersionEstado_() : ''));
      }
    } catch (_) {}
  }
  const qKeyLtp = q.length > 24 ? ('h_' + hashCortoCache_(q)) : q;
  const rawLtpSuffix = rolLtp + (miTecIdLtp ? ('_' + miTecIdLtp) : '') + '_' + String(f.estado || '').slice(0, 24) + '_' + pagina + '_' + limite + '_' + fPrioridad.slice(0, 16) + '_' + fTipo.slice(0, 16) + '_' + fZona.slice(0, 20) + '_' + String(f.desde || '').slice(0, 10) + '_' + String(f.hasta || '').slice(0, 10) + '_' + (f.incluirCerrados ? '1' : '0') + '_' + qKeyLtp;
  const ltpCacheKey = (!f.forceRefresh && verLtp)
    ? (rawLtpSuffix.length > 180 ? ('ltp_v1_' + verLtp + '_h_' + hashCortoCache_(rawLtpSuffix)) : ('ltp_v1_' + verLtp + '_' + rawLtpSuffix))
    : '';
  if (ltpCacheKey) {
    try {
      const hitLtp = cacheLtp ? cacheLtp.get(ltpCacheKey) : null;
      if (hitLtp) {
        const parsedLtp = JSON.parse(hitLtp);
        if (parsedLtp && Array.isArray(parsedLtp.tickets)) return parsedLtp;
      }
      if (typeof cacheGetGrandes_ === 'function') {
        const bigLtp = cacheGetGrandes_(ltpCacheKey);
        if (bigLtp && Array.isArray(bigLtp.tickets)) return bigLtp;
      }
    } catch (_) {}
  }

  const todosTickets = tableCachedO1_('Tickets', 120) || [];
  let regs = todosTickets.slice();
  let resumenTecVivo = null;
  let todasAsigsCacheLtp = null;

  // FASE 3: Filtrado de seguridad por rol antes de paginación (asignación vigente para TECNICO)
  if (rolLtp === 'TECNICO') {
    const miTecId = miTecIdLtp;
    todasAsigsCacheLtp = tableCachedO1_('Asignaciones', 120) || [];
    const ultAsigPorTk = {};
    const ultTsPorTk = {};
    const cierreEvsPorTk = {};
    const resetMaxTsPorTk = {};
    const cierreHistPorTk = {};
    const evCierreSetLtp = new Set(['CIERRE', 'CIERRE_AUDITADO', 'AUDITORIA_SOLICITADA']);
    const evResetSetLtp = new Set(['PROGRAMADO', 'REPROGRAMADO', 'RECHAZO_JEFE', 'RECHAZO_AUDITORIA', 'CAMBIO_ESTADO_ADMIN']);
    for (let i = 0; i < todasAsigsCacheLtp.length; i++) {
      const a = todasAsigsCacheLtp[i];
      if (!a || !a.ticket_id) continue;
      const tkIdA = String(a.ticket_id).trim();
      const evA = String(a.evento || '').trim().toUpperCase();
      const tsA = parsearFechaTsSafe_(a.fecha_registro);
      const idsA = String(a.tecnico_id || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);
      if (evResetSetLtp.has(evA) && tsA > (resetMaxTsPorTk[tkIdA] || 0)) {
        resetMaxTsPorTk[tkIdA] = tsA;
      }
      if (idsA.length && evCierreSetLtp.has(evA)) {
        if (!cierreEvsPorTk[tkIdA]) cierreEvsPorTk[tkIdA] = [];
        cierreEvsPorTk[tkIdA].push({ ts: tsA, ids: idsA });
      }
      if (['EVIDENCIAS_REEMPLAZADAS', 'CAMBIO_ESTADO_ADMIN'].includes(evA)) continue;
      const prevA = ultAsigPorTk[tkIdA];
      const mismoLoteA = prevA && Math.abs(tsA - ultTsPorTk[tkIdA]) <= 2000 && evA === prevA.evt;
      if (!prevA || (!mismoLoteA && tsA >= ultTsPorTk[tkIdA])) {
        ultTsPorTk[tkIdA] = tsA;
        ultAsigPorTk[tkIdA] = { evt: evA, ids: new Set(idsA) };
      } else if (mismoLoteA) {
        idsA.forEach(id => prevA.ids.add(id));
      }
    }
    Object.keys(cierreEvsPorTk).forEach(tkIdKey => {
      const listaC = cierreEvsPorTk[tkIdKey];
      const maxTsC = listaC.reduce((m, x) => (x.ts > m ? x.ts : m), 0);
      const rstTs = resetMaxTsPorTk[tkIdKey] || 0;
      if (rstTs > 0 && maxTsC > 0 && rstTs > maxTsC) return;
      const batchC = maxTsC > 0
        ? listaC.filter(x => x.ts > 0 && Math.abs(x.ts - maxTsC) <= 2000)
        : [listaC[listaC.length - 1]];
      const sIds = new Set();
      batchC.forEach(b => b.ids.forEach(id => sIds.add(id)));
      cierreHistPorTk[tkIdKey] = sIds;
    });
    regs = regs.filter(t => {
      const tkIdStr = String(t.ticket_id || '').trim();
      const ult = ultAsigPorTk[tkIdStr];
      if (ult && ult.ids.size > 0) {
        if (ult.ids.has(miTecId)) return true;
      } else {
        const tid = String(t.tecnico_id || '');
        if (tid.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId)) return true;
      }
      const estU = String(t.estado || t.Estado || '').trim().toUpperCase();
      return ['CERRADO', 'AUDITAR', 'REVISOR_SOPORTE'].includes(estU) && cierreHistPorTk[tkIdStr] && cierreHistPorTk[tkIdStr].has(miTecId);
    });
    resumenTecVivo = resumenTickets_(regs, '');
  } else if (u && u.rol === 'BODEGA') {
    regs = regs.filter(t => {
      const mat = String(t.materiales || '').trim();
      const esRet = /RETIRO BODEGA/i.test(String(t.descripcion || '')) || /DESINSTAL/i.test(String(t.actividad_nombre || ''));
      return (mat !== '' && mat !== '[]' && mat !== '{}') || esRet;
    });
  }
  if (f.estado) {
    const normEst = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim().replace(/[\s_-]+/g, '');
    const efNorm = normEst(f.estado);
    if (efNorm === 'TODOS' || efNorm === 'TODAS') {
      // Sin restricción de estado: incluye activos, cerrados y cancelados
    } else if (efNorm === 'ACTIVAS' || efNorm === 'ACTIVOS' || efNorm === 'ABIERTAS' || efNorm === 'ABIERTOS') {
      regs = regs.filter(t => {
        const est = normEst(t.estado || t.Estado);
        return est !== 'CERRADO' && est !== 'CANCELADO';
      });
    } else if (efNorm === 'ASIGNAR' || efNorm === 'PORASIGNAR') {
      regs = regs.filter(t => {
        const est = normEst(t.estado || t.Estado);
        return est === 'CREADO' || est === 'PENDIENTE' || est === 'PENDIENTEREPROGRAMACION' || est === 'ENESPERA' || est === 'POSPONER';
      });
    } else {
      regs = regs.filter(t => normEst(t.estado || t.Estado) === efNorm);
    }
  } else if (!f.incluirCerrados) {
    const normEst = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim().replace(/[\s_-]+/g, '');
    regs = regs.filter(t => {
      const est = normEst(t.estado || t.Estado);
      return est !== 'CERRADO' && est !== 'CANCELADO';
    });
  }
  // Texto libre: SOLO ticket_id + entidad_nombre + actividad_nombre (una sola concatenación por fila)
  if (q) regs = regs.filter(t => (
    String(t.ticket_id || '') + ' ' + String(t.entidad_nombre || '') + ' ' + String(t.actividad_nombre || '')
  ).toLowerCase().indexOf(q) >= 0);
  if (fPrioridad) {
    if (fPrioridad === 'ALTA_CRITICA') {
      regs = regs.filter(t => {
        const pr = normSinTilde(t.prioridad);
        return pr === 'ALTA' || pr === 'CRITICA';
      });
    } else {
      regs = regs.filter(t => normSinTilde(t.prioridad) === fPrioridad);
    }
  }
  if (fTipo) regs = regs.filter(t => tipoTicketInferido_(t) === fTipo);
  if (f.desde || f.hasta) {
    const fechaTicketYmdCol_ = t => {
      const raw = t.fecha_creacion || t.creado_en || t.fecha_programada || '';
      if (!raw) return '';
      if (raw instanceof Date && !isNaN(raw.getTime())) {
        try { return Utilities.formatDate(raw, 'America/Bogota', 'yyyy-MM-dd'); } catch (_) {}
      }
      const s = String(raw).trim();
      const mIso = s.match(/^(\d{4}-\d{2}-\d{2})/);
      if (mIso) {
        if (s.includes('T') && (s.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(s))) {
          const dt = new Date(s);
          if (!isNaN(dt.getTime())) {
            try { return Utilities.formatDate(dt, 'America/Bogota', 'yyyy-MM-dd'); } catch (_) {}
          }
        }
        return mIso[1];
      }
      const mLat = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (mLat) return mLat[3] + '-' + mLat[2].padStart(2, '0') + '-' + mLat[1].padStart(2, '0');
      const dObj = new Date(s);
      if (!isNaN(dObj.getTime())) {
        try { return Utilities.formatDate(dObj, 'America/Bogota', 'yyyy-MM-dd'); } catch (_) {}
      }
      return '';
    };
    const dStr = f.desde ? String(f.desde).slice(0, 10) : '';
    const hStr = f.hasta ? String(f.hasta).slice(0, 10) : '';
    regs = regs.filter(t => {
      const ymd = fechaTicketYmdCol_(t);
      if (!ymd) return false;
      if (dStr && ymd < dStr) return false;
      if (hStr && ymd > hStr) return false;
      return true;
    });
  }

  if (fZona) {
    const mapaZona = maestroEntidades_();
    regs = regs.filter(t => String(asignarZonaTicket_(t, mapaZona) || '').toUpperCase().trim() === fZona);
  }

  // Precomputo único sin mutar objetos cacheados en _memRowsCache_['Tickets']
  const sortItems = regs.map(t => {
    const fc = t.fecha_creacion || t.Fecha_Creacion;
    const ts = parsearFechaTsSafe_(fc);
    const idRaw = String(t.ticket_id || '');
    const mNum = idRaw.match(/\d+/g);
    const numId = mNum ? Number(mNum.join('')) : 0;
    return { t: t, ts: ts, numId: numId };
  });

  if (u && ['NOC', 'JEFE_NOC'].includes(u.rol)) {
    sortItems.sort((a, b) => {
      const ai = String(a.t.tipo_entidad || '').toUpperCase() === 'INFRAESTRUCTURA' ? 0 : 1;
      const bi = String(b.t.tipo_entidad || '').toUpperCase() === 'INFRAESTRUCTURA' ? 0 : 1;
      if (ai !== bi) return ai - bi;
      if (b.ts !== a.ts) return b.ts - a.ts;
      return b.numId - a.numId;
    });
  } else {
    sortItems.sort((a, b) => {
      if (b.ts !== a.ts) return b.ts - a.ts;
      return b.numId - a.numId;
    });
  }

  const total = sortItems.length;
  const paginas = Math.max(1, Math.ceil(total / limite));
  const p = Math.min(pagina, paginas);
  const off = (p - 1) * limite;
  const sub = sortItems.slice(off, off + limite).map(x => Object.assign({}, x.t));

  // Precomputo único de puntos de actividades para evitar lecturas remotas repetitivas
  let mapaPuntosActividades_ = null;
  const obtenerPuntosActividad_ = (actId, actNom) => {
    if (!mapaPuntosActividades_) {
      mapaPuntosActividades_ = {};
      const acts = catalogoActivo_('Actividades') || tableCachedO1_('Actividades', 300);
      acts.forEach(x => {
        if (x.actividad_id) mapaPuntosActividades_[String(x.actividad_id).trim().toLowerCase()] = x;
        if (x.nombre_actividad) mapaPuntosActividades_[String(x.nombre_actividad).trim().toLowerCase()] = x;
        if (x.nombre) mapaPuntosActividades_[String(x.nombre).trim().toLowerCase()] = x;
      });
    }
    const idKey = String(actId || '').trim().toLowerCase();
    const nomKey = String(actNom || '').trim().toLowerCase();
    if (idKey && mapaPuntosActividades_[idKey] !== undefined) return mapaPuntosActividades_[idKey];
    if (nomKey && mapaPuntosActividades_[nomKey] !== undefined) return mapaPuntosActividades_[nomKey];
    return null;
  };

  // Cargar mapa maestro si hay tickets en la página o aún no están cacheadas las zonas
  const mapa = (sub.length > 0 || !_memMaestroZonas || !_memMaestroZonas.length) ? maestroEntidades_() : {};

  // Enriquecer contacto, coordenadas y zona SOLO para la página actual (20 tickets)
  sub.forEach(t => {
    t.estado = String(t.estado || t.Estado || 'Creado').trim();
    t.tipo_ticket = tipoTicketInferido_(t);
    t.evidencias_url = String(t.evidencias_url || t.Evidencias_URL || t.evidencias || '').trim();
    t.zona = asignarZonaTicket_(t, mapa);
    if (tipoTicketInferido_(t) !== 'INTERNO' && t.entidad_id) {
      const tipoInfSub = (tipoTicketInferido_(t) || String(t.tipo_entidad || 'CLIENTE')).toUpperCase().trim();
      const entIdSub = String(t.entidad_id).trim();
      const objC = mapa[tipoInfSub + '_' + entIdSub] || mapa['ID_' + entIdSub];
      if (objC && typeof objC === 'object') {
        t.latitud = objC.latitud || '';
        t.longitud = objC.longitud || '';
      }
    }
    const c = datosContactoTicket_(t, mapa);
    t.telefono_entidad = c.telefono;
    t.telefono_respaldo = c.telefono_respaldo;
    t.contacto_respaldo_nombre = c.contacto_respaldo_nombre;
    t.contacto_respaldo_cargo = c.contacto_respaldo_cargo;

    enriquecerPuntosSiFaltan_(t, () => obtenerPuntosActividad_(t.actividad_id, t.actividad_nombre));
  });

  // Enriquecer tecnico_asignado y agenda usando rows_('Asignaciones') memoizado (sin 4 getRange extra)
  const ticketIdsSub = sub.map(x => String(x.ticket_id || '').trim()).filter(Boolean);
  if (ticketIdsSub.length > 0) {
    try {
      const setTicketIdsSub = new Set(ticketIdsSub);
      const valsAsig = todasAsigsCacheLtp || tableCachedO1_('Asignaciones', 120) || [];
      if (valsAsig.length > 0) {
        const mapaAsig = {};
        const tz = Session.getScriptTimeZone();
        const evIgnorarLtp = { EVIDENCIAS_REEMPLAZADAS: 1, CAMBIO_ESTADO_ADMIN: 1 };
        const normTsLtp = v => parsearFechaTsSafe_(v);
        const sanFProg = fVal => {
          if (!fVal) return '';
          if (fVal instanceof Date) return (fVal.getFullYear() <= 1900) ? '' : Utilities.formatDate(fVal, tz, 'yyyy-MM-dd');
          const s = String(fVal).trim();
          if (s.indexOf('1899-12-30') >= 0) return '';
          if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
            const dIso = new Date(s);
            if (!isNaN(dIso.getTime())) {
              if (dIso.getFullYear() <= 1900) return '';
              return Utilities.formatDate(dIso, tz, 'yyyy-MM-dd');
            }
          }
          return fVal;
        };
        const sanHProg = hVal => {
          if (!hVal) return '';
          if (hVal instanceof Date) return Utilities.formatDate(hVal, tz, 'HH:mm');
          let s = String(hVal).trim();
          if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
            const dIso = new Date(s);
            if (!isNaN(dIso.getTime())) return Utilities.formatDate(dIso, tz, 'HH:mm');
          }
          s = s.replace(/1899-12-30[ T]?/g, '').trim();
          const mR = s.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
          if (mR) return mR[1] + ' - ' + mR[2];
          const m = s.match(/(\d{1,2}:\d{2})/);
          return m ? m[1] : s;
        };
        for (let i = 0; i < valsAsig.length; i++) {
          const row = valsAsig[i];
          const tkId = String(row.ticket_id || '').trim();
          if (!tkId || !setTicketIdsSub.has(tkId)) continue;
          if (!mapaAsig[tkId]) {
            mapaAsig[tkId] = {
              tecnicosNom: [],
              tecnicosId: [],
              tecnico_nombre: '',
              tecnico_id: '',
              fecha_programada: '',
              hora_programada: '',
              estado_visita: '',
              observacion: '',
              evento: '',
              _tsBatch: 0,
              _evtBatch: ''
            };
          }
          const mAsig = mapaAsig[tkId];
          const tecNom = String(row.tecnico_nombre || '').trim();
          const tecIdRow = String(row.tecnico_id || '').trim();
          const evt = String(row.evento || '').trim();
          const fRow = row.fecha_programada ? sanFProg(row.fecha_programada) : '';
          const hRow = row.hora_programada ? sanHProg(row.hora_programada) : '';
          const tsRow = normTsLtp(row.fecha_registro);
          if (tecNom) {
            const esMismoLote = mAsig._evtBatch === evt && Math.abs(tsRow - mAsig._tsBatch) <= 2000 && mAsig.fecha_programada === (fRow || mAsig.fecha_programada) && mAsig.hora_programada === (hRow || mAsig.hora_programada);
            if (!mAsig.tecnicosNom.length || !esMismoLote) {
              mAsig.tecnicosNom = [];
              mAsig.tecnicosId = [];
              mAsig._tsBatch = tsRow;
              mAsig._evtBatch = evt;
              if (fRow) mAsig.fecha_programada = fRow;
              if (hRow) mAsig.hora_programada = hRow;
            }
            tecNom.split(',').map(s => s.trim()).filter(Boolean).forEach(n => {
              if (!mAsig.tecnicosNom.includes(n)) mAsig.tecnicosNom.push(n);
            });
            tecIdRow.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean).forEach(tid => {
              if (!mAsig.tecnicosId.includes(tid)) mAsig.tecnicosId.push(tid);
            });
            mAsig.tecnico_nombre = mAsig.tecnicosNom.join(', ');
            mAsig.tecnico_id = mAsig.tecnicosId.join(', ');
          }
          const estV = String(row.estado_visita || '').trim();
          const obs = String(row.observacion || '').trim();
          if ((estV || evt) && !evIgnorarLtp[evt.toUpperCase()]) {
            mAsig.estado_visita = estV || (evt === 'VISITA_CONFIRMADA' ? 'Confirmada' : (evt === 'VISITA_NOVEDAD' ? 'Por Confirmar' : ''));
            if (obs) mAsig.observacion = obs;
            if (evt) mAsig.evento = evt;
          }
        }
        sub.forEach(t => {
          const a = mapaAsig[String(t.ticket_id || '').trim()];
          if (a) {
            if (a.tecnico_nombre) t.tecnico_asignado = a.tecnico_nombre;
            if (a.tecnico_id) t.tecnico_id = a.tecnico_id;
            if (!t.fecha_programada && a.fecha_programada) t.fecha_programada = a.fecha_programada;
            if (!t.hora_programada && a.hora_programada) t.hora_programada = a.hora_programada;
            t.estado_visita = a.estado_visita;
            t.ultima_observacion_visita = a.observacion;
            t.ultimo_evento = a.evento;
          }
          if (t.estado === 'Programado' && t.estado_visita !== 'Confirmada') {
            t.estado_visita = 'Por Confirmar';
          }
        });
      }
    } catch (eAsig) {
      Logger.log('[-] Error enriqueciendo técnicos en listarTicketsPaginado: ' + eAsig.message);
    }
  }

  const zonas = (_memMaestroZonas && _memMaestroZonas.length) ? _memMaestroZonas : ['CENTRO', 'ESTE', 'NORTE', 'OESTE', 'RURAL', 'SUR', 'URBANA'];
  const resumenVivo = (u && u.rol === 'BODEGA')
    ? undefined
    : (resumenTecVivo || resumenTickets_(todosTickets, verLtp || f._versionHint || ''));
  const resLtp = serializarParaCliente_({ tickets: proyectarTicketsPorRol_(sub, u, rolLtp === 'TECNICO'), total: total, pagina: p, paginas: paginas, zonas: zonas, resumen: resumenVivo });
  if (ltpCacheKey && cacheLtp) {
    try {
      const jLtp = JSON.stringify(resLtp);
      const bLtp = (typeof bytesUtf8Longitud_ === 'function') ? bytesUtf8Longitud_(jLtp) : jLtp.length;
      if (bLtp < 95000) cacheLtp.put(ltpCacheKey, jLtp, 90);
      else if (typeof cachePutGrandes_ === 'function') cachePutGrandes_(ltpCacheKey, resLtp, 90);
    } catch (_) {}
  }
  return resLtp;
}

/**
 * Helper de identidad Usuario <-> Técnico.
 * Resuelve el tecnico_id a partir del email registrado en la hoja Tecnicos.
 */
function tecnicoIdPorEmail_(email) {
  if (!email) return null;
  const e = String(email).toLowerCase().trim();
  const esIdNumerico = /^\d{5,15}(?:@ocatool\.com)?$/.test(e);
  const numCed = esIdNumerico ? e.replace(/\D/g, '') : '';
  const tecs = tableCachedO1_('Tecnicos', 300) || [];
  const t = tecs.find(x => {
    if (!x || String(x.activo || 'SI').trim().toUpperCase() === 'NO') return false;
    const em = String(x.email || '').toLowerCase().trim();
    const ced = String(x.cedula || '').replace(/\D/g, '');
    return (em && em === e) || (numCed && ced && ced === numCed);
  });
  return t ? String(t.tecnico_id || '').trim() : null;
}

function sanitizarTicketPorRol_(tickets, u) {
  return proyectarTicketsPorRol_(tickets, u);
}

/**
 * Proyector central de DTO por rol (Cierra H-02).
 * Aplica vistas restringidas para TECNICO y BODEGA. Para el resto de roles retorna sin restricción.
 */
function proyectarTicketsPorRol_(tickets, u, preFiltradoRolOpt) {
  if (!tickets || !u) return tickets;
  const esArray = Array.isArray(tickets);
  const lista = esArray ? tickets : [tickets];
  const rol = String(u.rol || '').toUpperCase();
  const email = String(u.email || '').toLowerCase().trim();

  if (rol === 'TECNICO') {
    const miTecId = u.tecnico_id || tecnicoIdPorEmail_(email);
    if (!miTecId) return esArray ? [] : null;

    let filtrados = lista;
    if (!preFiltradoRolOpt) {
      const todasAsigs = tableCachedO1_('Asignaciones', 120) || [];
      const ticketsAsignadosIds = new Set();
      todasAsigs.forEach(a => {
        const tecIdStr = String(a.tecnico_id || '');
        if (tecIdStr.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId)) {
          ticketsAsignadosIds.add(String(a.ticket_id || '').trim());
        }
      });

      filtrados = lista.filter(t => {
        const tkId = String(t.ticket_id || '').trim();
        const tecIdTicket = String(t.tecnico_id || '');
        const enTicket = tecIdTicket.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId);
        const enAsig = ticketsAsignadosIds.has(tkId);
        return enTicket || enAsig;
      });
    }

    const proyectados = filtrados.map(t => ({
      ticket_id: t.ticket_id,
      estado: t.estado,
      prioridad: t.prioridad,
      fecha_creacion: t.fecha_creacion,
      tipo_ticket: t.tipo_ticket,
      tipo_entidad: t.tipo_entidad,
      entidad_nombre: t.entidad_nombre,
      actividad_nombre: t.actividad_nombre,
      direccion_servicio: t.direccion_servicio,
      descripcion: t.descripcion,
      materiales: t.materiales,
      telefono_entidad: t.telefono_entidad,
      telefono_respaldo: t.telefono_respaldo,
      contacto_respaldo_nombre: t.contacto_respaldo_nombre,
      contacto_respaldo_cargo: t.contacto_respaldo_cargo,
      latitud: t.latitud,
      longitud: t.longitud,
      zona: t.zona,
      fecha_programada: t.fecha_programada,
      hora_programada: t.hora_programada,
      tecnico_id: t.tecnico_id,
      tecnico_nombre: t.tecnico_nombre || t.tecnico_asignado,
      tecnico_asignado: t.tecnico_asignado || t.tecnico_nombre,
      estado_visita: t.estado_visita,
      puntos_otorgados: t.puntos_otorgados,
      personal_requerido: t.personal_requerido,
      ultima_observacion_visita: t.ultima_observacion_visita,
      ultimo_evento: t.ultimo_evento
    }));

    return esArray ? proyectados : (proyectados[0] || null);
  }

  if (rol === 'BODEGA') {
    const conMaterial = lista.filter(t => {
      const mat = String(t.materiales || '').trim();
      const esRet = /RETIRO BODEGA/i.test(String(t.descripcion || '')) || /DESINSTAL/i.test(String(t.actividad_nombre || ''));
      return (mat !== '' && mat !== '[]' && mat !== '{}') || esRet;
    });

    const sourceList = conMaterial;
    const proyectados = sourceList.map(t => ({
      ticket_id: t.ticket_id,
      estado: t.estado,
      prioridad: t.prioridad,
      tipo_ticket: tipoTicketInferido_(t),
      tipo_entidad: t.tipo_entidad || '',
      entidad_id: t.entidad_id,
      entidad_nombre: t.entidad_nombre,
      actividad_id: t.actividad_id,
      actividad_nombre: t.actividad_nombre,
      direccion_servicio: 'Reservado (Logística Bodega)',
      municipio: t.municipio || '',
      zona: t.zona,
      latitud: '',
      longitud: '',
      telefono_entidad: '',
      telefono_respaldo: '',
      contacto_respaldo_nombre: '',
      contacto_respaldo_cargo: '',
      fecha_creacion: t.fecha_creacion,
      fecha_programada: t.fecha_programada,
      hora_programada: t.hora_programada,
      tecnico_id: t.tecnico_id,
      tecnico_nombre: t.tecnico_nombre || t.tecnico_asignado,
      tecnico_asignado: t.tecnico_asignado || t.tecnico_nombre,
      estado_visita: t.estado_visita,
      puntos_otorgados: t.puntos_otorgados,
      personal_requerido: t.personal_requerido,
      ultima_observacion_visita: t.ultima_observacion_visita,
      ultimo_evento: t.ultimo_evento,
      materiales: t.materiales,
      descripcion: t.descripcion
    }));

    return esArray ? proyectados : (proyectados[0] || null);
  }

  return tickets;
}

/**
 * Busca un ticket por ID en la hoja Tickets_Historico si no se encuentra en Tickets activa.
 */
function buscarTicketEnHistorico_(id) {
  try {
    const shH = ss_().getSheetByName('Tickets_Historico');
    if (!shH || shH.getLastRow() < 2) return null;
    const t = leerFilaPorIdO1_('Tickets_Historico', 'ticket_id', id);
    if (t) t._esHistorico = true;
    return t;
  } catch (err) { Logger.log('Aviso buscando en historico: ' + err); return null; }
}

function buscarHistorialEnHistorico_(id) {
  const historial = [];
  try {
    const shAH = ss_().getSheetByName('Asignaciones_Historico');
    if (!shAH || shAH.getLastRow() < 2) return historial;
    const filas = tableCachedO1_('Asignaciones_Historico', 180);
    const idStr = String(id == null ? '' : id).trim();
    filas.forEach(o => {
      if (o && String(o.ticket_id == null ? '' : o.ticket_id).trim() === idStr) {
        historial.push(o);
      }
    });
  } catch (err) { Logger.log('Aviso buscando historial en historico: ' + err); }
  return historial;
}

/* --- SOURCE: Tickets_Operaciones.gs --- */
/**
 * Tickets_Operaciones.gs — Creación, edición operativa y registro de entidades.
 * Módulo desacoplado de Tickets (SRP). Todas las funciones operan dentro de conLock_.
 */

function buscarEntidadCacheada_(hoja, fnPredicado, soloRows, soloActivas) {
  const predFinal = soloActivas
    ? (x => x && String(x.activo || 'SI').trim().toUpperCase() !== 'NO' && fnPredicado(x))
    : fnPredicado;
  if (!soloRows && typeof catalogoActivo_ === 'function') {
    try {
      const cat = catalogoActivo_(hoja);
      if (Array.isArray(cat) && cat.length) {
        const hit = cat.find(predFinal);
        if (hit) return hit;
      }
    } catch (_) {}
  }
  return (tableCachedO1_(hoja, 300) || []).find(predFinal) || null;
}

function buscarActividadCacheada_(fnPredicado, soloActivas) {
  const predFinal = soloActivas
    ? (x => x && String(x.activo || 'SI').trim().toUpperCase() !== 'NO' && fnPredicado(x))
    : fnPredicado;
  if (typeof catalogoActivo_ === 'function') {
    try {
      const cat = catalogoActivo_('Actividades');
      if (Array.isArray(cat) && cat.length) {
        const hit = cat.find(predFinal);
        if (hit) return hit;
      }
    } catch (_) {}
  }
  return (tableCachedO1_('Actividades', 300) || []).find(predFinal) || null;
}

function validarCompatibilidadActividadEntidad_(act, tipoCategoria) {
  if (!act) return;
  const catNorm = String(tipoCategoria || '').trim().toUpperCase();
  const rawTipoAct = String(act.tipo_entidad || '').trim().toUpperCase();
  const tipoActividad = !rawTipoAct ? ''
    : (rawTipoAct === 'TODAS' || rawTipoAct === 'TODOS' || rawTipoAct === 'ALL') ? 'TODAS'
    : rawTipoAct.startsWith('INTERN') ? 'INTERNO'
    : rawTipoAct.startsWith('CLI') ? 'CLIENTE'
    : rawTipoAct.startsWith('ESC') ? 'ESCUELA'
    : rawTipoAct.startsWith('INFRA') ? 'INFRAESTRUCTURA'
    : rawTipoAct;
  if (tipoActividad && tipoActividad !== 'TODAS' && tipoActividad !== catNorm) {
    throw Error('La actividad seleccionada no aplica a este tipo de ticket (' + catNorm + ').');
  }
}

function validarAislamientoStarlinkBackend_(tipoEntidad, entObj) {
  if (!entObj || typeof entObj !== 'object') return;
  const tipoU = String(tipoEntidad || '').trim().toUpperCase();
  const tecStr = String(entObj.tecnologia || '').trim().toUpperCase();
  if (tipoU !== 'ESCUELA' && tecStr.includes('STARLINK')) {
    throw Error('Regla de aislamiento: La tecnología STARLINK es exclusiva del catálogo de Escuelas.');
  }
}

function crearTicket(d){
   const uPre = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
   if (!d || typeof d !== 'object') throw Error('Datos de ticket inválidos.');
   const esInterno = String(d.tipoTicket).toUpperCase() === 'INTERNO';
   if (!d.actividadId) throw Error('La actividad es obligatoria.');
   if (!esInterno && (!d.entidadId || !d.tipoEntidad)) throw Error('Cliente/Escuela/Infraestructura y actividad son obligatorios.');
   const tipoEntidadNorm = esInterno ? 'INTERNO' : String(d.tipoEntidad || '').trim().toUpperCase();
   if (!esInterno && tipoEntidadNorm === 'INTERNO') throw Error('Un ticket operativo no puede usar tipoEntidad INTERNO.');
   if (!['CLIENTE', 'ESCUELA', 'INFRAESTRUCTURA', 'INTERNO'].includes(tipoEntidadNorm)) {
     throw Error('Tipo de entidad no válido: ' + d.tipoEntidad);
   }
   const PRIO_VALIDAS_CR = new Set(['Crítica', 'Alta', 'Media', 'Baja']);
   const prioFinal = (d.prioridad !== undefined && d.prioridad !== null && String(d.prioridad).trim() !== '')
     ? String(d.prioridad).trim()
     : 'Media';
   if (!PRIO_VALIDAS_CR.has(prioFinal)) {
     throw Error('Prioridad no válida: ' + prioFinal + '. Valores permitidos: Crítica, Alta, Media, Baja.');
   }
   const esRetiro = String(d.modoOperacion || d.modo || '').toUpperCase() === 'RETIRO';
   const causa = String(d.causa || '').trim();
   const obs = String(d.observaciones || '').trim();
   let procedimiento = String(d.procedimiento || '').trim();
   if (!procedimiento) {
     if (esRetiro) {
       procedimiento = 'RETIRO BODEGA: ' + (obs || 'Retiro de materiales en sitio');
     } else {
       procedimiento = obs ? ('Obs: ' + obs) : 'Intervención técnica en sitio';
     }
   }
   const solucion = String(d.solucion || '').trim() || 'Pendiente intervención en sitio';
   const descripcionBreve = String(d.descripcionBreve || '').trim();
   if (esInterno) {
     if (!descripcionBreve) throw Error('La descripción breve es obligatoria.');
   } else if (!causa) {
     throw Error('Debe seleccionar al menos un diagnóstico / causa inicial.');
   }

   const esEscuela = tipoEntidadNorm === 'ESCUELA';
   const esInfra = tipoEntidadNorm === 'INFRAESTRUCTURA';
   const normId = v => String(v == null ? '' : v).trim();
   const entidadBuscada = normId(d.entidadId);
   let c = null;
   if (!esInterno) {
     if (esEscuela) {
       c = buscarEntidadCacheada_('Escuelas', x => normId(x.escuela_id) === entidadBuscada, false, true);
     } else if (esInfra) {
       c = buscarEntidadCacheada_('Infraestructura', x => normId(x.infra_id) === entidadBuscada, false, true);
     } else {
       c = buscarEntidadCacheada_('Clientes', x => normId(x.cliente_id) === entidadBuscada, false, true);
     }
   }

   const t = buscarActividadCacheada_(x => normId(x.actividad_id) === normId(d.actividadId), true);
   if (!t) throw Error('Actividad no válida o inactiva.');
   if (!esInterno && !c) throw Error('Cliente/Escuela/Infraestructura no válidos o inactivos.');
   if (!esInterno) validarAislamientoStarlinkBackend_(tipoEntidadNorm, c);
   validarCompatibilidadActividadEntidad_(t, tipoEntidadNorm);

   // Subir evidencias fuera de conLock_ para evitar contención del ScriptLock por latencia Drive
   const urls = guardarEvidencias_(Array.isArray(d.evidencias) ? d.evidencias : [], entidadBuscada || (uPre.email || 'NUEVO_TICKET'));

   try {
     return conLock_(() => {
       const u = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
       const dir = esInterno ? '' : String(c.municipio || '').trim().toLowerCase();
       if (typeof limpiarMemRowsCache_ === 'function') limpiarMemRowsCache_('Tickets', false, true);
       const ticketsLeidos = rows_('Tickets') || [];
       if (!esInterno) {
         const exactDup = ticketsLeidos.find(x => {
           const estU = String(x.estado || '').trim().toUpperCase();
           return estU !== 'CERRADO' && estU !== 'CANCELADO' && normId(x.entidad_id) === entidadBuscada && normId(x.actividad_id) === normId(t.actividad_id) && String(x.direccion_servicio).trim().toLowerCase() === dir;
         });
         if (exactDup) throw Error('Duplicado activo: Ya existe el ticket ' + exactDup.ticket_id + ' (' + (exactDup.actividad_nombre || '') + ') en estado ' + exactDup.estado + '.');

         const ticketAbierto = ticketsLeidos.find(x => {
           const estU = String(x.estado || '').trim().toUpperCase();
           const tipoEntX = String(x.tipo_entidad || tipoTicketInferido_(x) || '').trim().toUpperCase();
           return estU !== 'CERRADO' && estU !== 'CANCELADO' && normId(x.entidad_id) === entidadBuscada && (!tipoEntX || tipoEntX === tipoEntidadNorm);
         });
         if (ticketAbierto && d.ignorarAlertaAbierto !== true && !d.forzarCreacion) {
           throw Error('ALERTA_TICKET_ABIERTO: El cliente ya cuenta con el ticket ' + ticketAbierto.ticket_id + ' en estado ' + ticketAbierto.estado + ' (' + (ticketAbierto.actividad_nombre || 'Sin tipología') + ').');
         }
       }
       const tipo = esInterno ? 'INTERNO' : 'CLIENTE';
       const ticketId = id_(tipo === 'INTERNO' ? 'INT-' : 'OR-', 'Tickets', 'ticket_id', ticketsLeidos);
       const nombreEntidad = resolverNombreEntidad_(tipoEntidadNorm, c);
       const descripcion = esInterno ? descripcionBreve : ('CAUSA: ' + causa + '\nPROCEDIMIENTO: ' + procedimiento + '\nSOLUCION: ' + solucion);
       const listaMatFinal = esRetiro && (!Array.isArray(d.materiales) || d.materiales.length === 0)
         ? [{ id: 'RETIRO-BODEGA', nombre: 'RETIRO EN SITIO: Materiales / equipos por recibir en Bodega', cantidad: 1, unidad: 'RETIRO', es_retiro: true }]
         : (Array.isArray(d.materiales) ? d.materiales : []);
       const materiales = JSON.stringify(listaMatFinal);

       const personalReq = Math.max(1, Number(d.personalRequerido || 1));
       // Regla #7: Puntos calculados con validación de Fibra Óptica (mantenimiento = 0 pts, instalación = valor)
       const puntosActividad = calcularPuntosTipologia_(t, tipoEntidadNorm, c);

       append_('Tickets', {
         ticket_id: ticketId, tipo_ticket: tipo, fecha_creacion: new Date(),
         tipo_entidad: tipoEntidadNorm,
         entidad_id: esInterno ? '' : d.entidadId, entidad_nombre: nombreEntidad,
         actividad_id: t.actividad_id, actividad_nombre: (t.nombre_actividad || String(t.descripcion || '').slice(0, 80)),
         descripcion: descripcion, direccion_servicio: dir, prioridad: prioFinal, estado: 'Creado',
         puntos_otorgados: puntosActividad,
         personal_requerido: personalReq,
         materiales: materiales, evidencias_url: urls.join('\n'), creado_por: u.email, actualizado_por: u.email, fecha_actualizacion: new Date()
       });
       audit_(u, 'Tickets', ticketId, 'CREACION', '', '', '', 'Ticket creado.');
       sincronizarCacheTicketsMutacion_(true);
       return {
         ok: true, ticketId
       };
     });
   } catch (errCrear) {
     if (urls && urls.length && typeof eliminarEvidenciasDrive_ === 'function') eliminarEvidenciasDrive_(urls);
     throw errCrear;
   }
}

function construirDescYMaterialesEdicion_(p, esInterno) {
  const esRetiro = !esInterno && String(p.modoOperacion || p.modo || '').toUpperCase() === 'RETIRO';
  const tieneCampoTexto = (p.causa !== undefined || p.procedimiento !== undefined || p.solucion !== undefined || p.observaciones !== undefined || p.modoOperacion !== undefined || p.modo !== undefined);
  let nuevaDesc = '';

  if (esInterno) {
    if (p.descripcionBreve !== undefined || p.descripcion !== undefined) {
      nuevaDesc = String(p.descripcionBreve || p.descripcion || '').trim();
    }
  } else if (tieneCampoTexto) {
    const causaTxt = String(p.causa || '').trim();
    const obsTxt = String(p.observaciones || '').trim();
    let procTxt = String(p.procedimiento || '').trim();
    if (!procTxt) {
      if (esRetiro) {
        procTxt = 'RETIRO BODEGA: ' + (obsTxt || 'Retiro de materiales en sitio');
      } else {
        procTxt = obsTxt ? ('Obs: ' + obsTxt) : 'Intervención técnica en sitio';
      }
    }
    const solTxt = String(p.solucion || '').trim() || 'Pendiente intervención en sitio';
    nuevaDesc = 'CAUSA: ' + causaTxt + '\nPROCEDIMIENTO: ' + procTxt + '\nSOLUCION: ' + solTxt;
  } else if (p.descripcion !== undefined) {
    nuevaDesc = String(p.descripcion).trim();
  }

  let matsFinal;
  if (p.materiales !== undefined || p.modoOperacion !== undefined || p.modo !== undefined) {
    const rawArr = Array.isArray(p.materiales) ? p.materiales : [];
    const limpios = rawArr.filter(m => m && !(m.es_retiro || String(m.id || '').toUpperCase() === 'RETIRO-BODEGA'));
    if (esInterno) {
      matsFinal = [];
    } else if (esRetiro && limpios.length === 0) {
      matsFinal = [{ id: 'RETIRO-BODEGA', nombre: 'RETIRO EN SITIO: Materiales / equipos por recibir en Bodega', cantidad: 1, unidad: 'RETIRO', es_retiro: true }];
    } else {
      matsFinal = limpios;
    }
  }

  return { nuevaDesc: nuevaDesc, matsFinal: matsFinal };
}

function sincronizarCacheTicketsMutacion_(incluirIndicesO1) {
  const incIdx = incluirIndicesO1 !== false;
  SpreadsheetApp.flush();
  limpiarMemRowsCache_('Tickets', false, incIdx);
  limpiarMemRowsCache_('Asignaciones', false, incIdx);
  limpiarMemRowsCache_('Registro_Cambios', false, incIdx);
  invalidarPuntajesTecnicos_();
  invalidarCacheProgramacion_();
  invalidarVersionEstado_();
}

function recalcularPuntosEdicionTicket_(ticket, actObj, tipoEntidadFinal, entidadIdFinal, esInternoFinal) {
  const normId = v => String(v == null ? '' : v).trim().toLowerCase();
  const act = actObj || buscarActividadCacheada_(x =>
    normId(x.actividad_id) === normId(ticket.actividad_id) ||
    (x.nombre_actividad && normId(x.nombre_actividad) === normId(ticket.actividad_nombre)) ||
    (x.nombre && normId(x.nombre) === normId(ticket.actividad_nombre))
  );
  if (!act) return Number(ticket.puntos_otorgados || 0);
  if (esInternoFinal) return 0;
  let entObj = null;
  if (tipoEntidadFinal === 'CLIENTE') {
    entObj = buscarEntidadCacheada_('Clientes', x => normId(x.cliente_id) === normId(entidadIdFinal));
  } else if (tipoEntidadFinal === 'ESCUELA') {
    entObj = buscarEntidadCacheada_('Escuelas', x => normId(x.escuela_id) === normId(entidadIdFinal) || normId(x.codigo_dane) === normId(entidadIdFinal));
  }
  const basePts = calcularPuntosTipologia_(act, tipoEntidadFinal || 'CLIENTE', entObj);
  if (String(ticket.estado || '').trim().toUpperCase() === 'CERRADO') {
    let tecIds = [];
    try {
      if (typeof limpiarMemRowsCache_ === 'function') limpiarMemRowsCache_('Asignaciones', false, false);
      const asigsRec = (rows_('Asignaciones') || []).filter(a => a && String(a.ticket_id || '').trim() === String(ticket.ticket_id || '').trim());
      const cierresRec = asigsRec.filter(a => a && ['CIERRE', 'CIERRE_AUDITADO'].includes(String(a.evento || '').trim().toUpperCase()));
      if (cierresRec.length > 0) {
        const conTsR = cierresRec.map(c => ({ row: c, ts: parsearFechaTsSafe_(c.fecha_registro) }));
        const maxTsR = conTsR.reduce((m, x) => (x.ts > m ? x.ts : m), 0);
        const ultBatchR = maxTsR > 0
          ? conTsR.filter(x => x.ts > 0 && Math.abs(x.ts - maxTsR) <= 2000).map(x => x.row)
          : [cierresRec[cierresRec.length - 1]];
        const uniqRec = new Set();
        ultBatchR.forEach(c => {
          String(c.tecnico_id || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean).forEach(id => uniqRec.add(id));
        });
        tecIds = Array.from(uniqRec);
      }
    } catch (_) {}
    if (!tecIds.length) tecIds = resolverTecnicosAsignadosTicketO1_(ticket);
    const mult = Math.max(1, tecIds.length || 1);
    return Number((basePts * mult).toFixed(2));
  }
  return Number(basePts.toFixed ? basePts.toFixed(2) : basePts);
}

function editarTicketAdmin(d) {
  const uPre = permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC']);
  if (!d || typeof d !== 'object' || !d.ticketId) throw new Error('Datos de edición inválidos.');
  const motivoPre = String(d.motivo || '').trim();
  if (!motivoPre) throw new Error('El motivo de la modificación es obligatorio por auditoría.');
  const PRIO_VALIDAS_ED = new Set(['Crítica', 'Alta', 'Media', 'Baja']);
  if (d.prioridad !== undefined && d.prioridad !== null && String(d.prioridad).trim() !== '' && !PRIO_VALIDAS_ED.has(String(d.prioridad).trim())) {
    throw new Error('Prioridad no válida: ' + d.prioridad + '. Valores permitidos: Crítica, Alta, Media, Baja.');
  }
  const tPre = leerFilaPorIdO1_('Tickets', 'ticket_id', d.ticketId);
  if (!tPre) throw new Error('Ticket no encontrado: ' + d.ticketId);
  if (d.estado && String(d.estado).trim().toUpperCase() !== String(tPre.estado || '').trim().toUpperCase()) {
    if (uPre.rol !== 'ADMIN') {
      throw new Error('Solo Administración puede cambiar el estado directamente desde Edición Administrativa.');
    }
    const wfPreMap = {};
    Object.keys(WORKFLOW || {}).forEach(k => { wfPreMap[k.toUpperCase()] = k; });
    const estPreU = String(tPre.estado || '').trim().toUpperCase();
    const destPreU = String(d.estado).trim().toUpperCase();
    const destCanonPre = wfPreMap[destPreU];
    if (!destCanonPre) throw new Error('Estado destino no válido en WORKFLOW: ' + d.estado);
    if (estPreU !== 'CERRADO' && destPreU === 'CERRADO') {
      throw new Error('Para cerrar un ticket debe usar el flujo oficial de Aprobación o Cierre.');
    }
    validarTransicion(tPre.estado, destCanonPre, uPre.rol);
  }

  let nuevasUrlsDrive = [];
  if (Array.isArray(d.evidencias) && d.evidencias.length > 0) {
    nuevasUrlsDrive = guardarEvidencias_(d.evidencias, tPre.ticket_id);
  }

  try {
    return conLock_(() => {
      const u = permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC']);
      const t = leerFilaPorIdO1_('Tickets', 'ticket_id', d.ticketId);
      if (!t) throw new Error('Ticket no encontrado: ' + d.ticketId);
      const motivo = String(d.motivo || '').trim();
      if (!motivo) throw new Error('El motivo de la modificación es obligatorio por auditoría.');

      const esInterno = String(d.tipoTicket || t.tipo_ticket).toUpperCase() === 'INTERNO';
      const nuevoTipoTicketVal = esInterno ? 'INTERNO' : 'CLIENTE';
      const cambios = {
        actualizado_por: u.email,
        fecha_actualizacion: new Date()
      };

      const lotesAudit = [];
      if (String(t.tipo_ticket || '').toUpperCase().trim() !== nuevoTipoTicketVal) {
        lotesAudit.push({ campo: 'tipo_ticket', antes: t.tipo_ticket, despues: nuevoTipoTicketVal });
        cambios.tipo_ticket = nuevoTipoTicketVal;
      }

      // 1. Prioridad
      if (d.prioridad && String(d.prioridad) !== String(t.prioridad)) {
        lotesAudit.push({ campo: 'prioridad', antes: t.prioridad, despues: d.prioridad });
        cambios.prioridad = d.prioridad;
      }

      // 1.b Personal Requerido
      if (d.personalRequerido !== undefined) {
        const nuevoPersonal = Math.max(1, Number(d.personalRequerido || 1));
        const actualPersonal = Math.max(1, Number(t.personal_requerido || 1));
        if (nuevoPersonal !== actualPersonal) {
          lotesAudit.push({ campo: 'personal_requerido', antes: actualPersonal, despues: nuevoPersonal });
          cambios.personal_requerido = nuevoPersonal;
        }
      }

      // 2. Tipo Entidad y Entidad
      const TIPOS_ENT_VALIDOS_ED = new Set(['CLIENTE', 'ESCUELA', 'INFRAESTRUCTURA', 'INTERNO']);
      const nuevoTipoEntidad = esInterno ? 'INTERNO' : String(d.tipoEntidad || t.tipo_entidad || 'CLIENTE').trim().toUpperCase();
      if (!TIPOS_ENT_VALIDOS_ED.has(nuevoTipoEntidad)) {
        throw new Error('Tipo de entidad no válido: ' + nuevoTipoEntidad);
      }
      const nuevoEntidadId = esInterno ? '' : (d.entidadId !== undefined ? d.entidadId : t.entidad_id);
      if (!esInterno && !String(nuevoEntidadId == null ? '' : nuevoEntidadId).trim()) {
        throw new Error('La entidad es obligatoria para tickets operativos.');
      }
      const normId = v => String(v == null ? '' : v).trim();
      const cambioEntidad = normId(nuevoTipoEntidad) !== normId(t.tipo_entidad) || (nuevoEntidadId !== undefined && normId(nuevoEntidadId) !== normId(t.entidad_id));

      if (cambioEntidad) {
        let nuevoNombre = 'INTERNO';
        let dir = '';
        if (!esInterno && nuevoEntidadId) {
          let ent = null;
          if (nuevoTipoEntidad === 'ESCUELA') {
            ent = buscarEntidadCacheada_('Escuelas', x => normId(x.escuela_id) === normId(nuevoEntidadId) || normId(x.codigo_dane) === normId(nuevoEntidadId), false, true);
            if (ent) {
              nuevoNombre = resolverNombreEntidad_('ESCUELA', ent);
              dir = ent.municipio || '';
            }
          } else if (nuevoTipoEntidad === 'INFRAESTRUCTURA') {
            ent = buscarEntidadCacheada_('Infraestructura', x => normId(x.infra_id) === normId(nuevoEntidadId), false, true);
            if (ent) { nuevoNombre = ent.nombre; dir = ent.municipio || ''; }
          } else {
            ent = buscarEntidadCacheada_('Clientes', x => normId(x.cliente_id) === normId(nuevoEntidadId), false, true);
            if (ent) { nuevoNombre = ent.nombre_completo || ent.nombre; dir = ent.municipio || ''; }
          }
          if (!ent) throw new Error('La entidad seleccionada no existe o está inactiva.');
          validarAislamientoStarlinkBackend_(nuevoTipoEntidad, ent);
        }
        if (nuevoTipoEntidad !== t.tipo_entidad) {
          lotesAudit.push({ campo: 'tipo_entidad', antes: t.tipo_entidad, despues: nuevoTipoEntidad });
          cambios.tipo_entidad = nuevoTipoEntidad;
        }
        if (normId(nuevoEntidadId) !== normId(t.entidad_id)) {
          lotesAudit.push({ campo: 'entidad_id', antes: t.entidad_id, despues: nuevoEntidadId });
          cambios.entidad_id = nuevoEntidadId;
        }
        if (nuevoNombre && nuevoNombre !== t.entidad_nombre) {
          lotesAudit.push({ campo: 'entidad_nombre', antes: t.entidad_nombre, despues: nuevoNombre });
          cambios.entidad_nombre = nuevoNombre;
        }
        const nuevaDirLower = esInterno ? '' : String(dir || '').toLowerCase();
        if (esInterno && String(t.direccion_servicio || '') !== '') {
          lotesAudit.push({ campo: 'direccion_servicio', antes: t.direccion_servicio, despues: '' });
          cambios.direccion_servicio = '';
        } else if (nuevaDirLower && nuevaDirLower !== String(t.direccion_servicio || '').toLowerCase()) {
          lotesAudit.push({ campo: 'direccion_servicio', antes: t.direccion_servicio, despues: nuevaDirLower });
          cambios.direccion_servicio = nuevaDirLower;
        }
      }

      // 3. Actividad
      let actSeleccionada = null;
      const cambioActividad = Boolean(d.actividadId && normId(d.actividadId) !== normId(t.actividad_id));
      if (cambioActividad) {
        const act = buscarActividadCacheada_(x => normId(x.actividad_id).toLowerCase() === normId(d.actividadId).toLowerCase() || (x.nombre_actividad && normId(x.nombre_actividad).toLowerCase() === normId(d.actividadId).toLowerCase()), true);
        if (!act) throw new Error('La actividad seleccionada no existe o está inactiva.');
        validarCompatibilidadActividadEntidad_(act, nuevoTipoEntidad);
        actSeleccionada = act;
        const nomAct = act.nombre_actividad || String(act.descripcion || '').slice(0, 80);
        lotesAudit.push({ campo: 'actividad_id', antes: t.actividad_id, despues: act.actividad_id });
        lotesAudit.push({ campo: 'actividad_nombre', antes: t.actividad_nombre, despues: nomAct });
        cambios.actividad_id = act.actividad_id;
        cambios.actividad_nombre = nomAct;
      } else if (cambioEntidad) {
        const actActual = buscarActividadCacheada_(x => normId(x.actividad_id) === normId(t.actividad_id));
        if (actActual) validarCompatibilidadActividadEntidad_(actActual, nuevoTipoEntidad);
      }

      if ((cambioEntidad || cambioActividad) && String(d.estado || t.estado).trim().toUpperCase() !== 'CANCELADO') {
        const nuevosPuntos = recalcularPuntosEdicionTicket_(t, actSeleccionada, nuevoTipoEntidad, nuevoEntidadId, esInterno);
        if (Number(t.puntos_otorgados || 0) !== Number(nuevosPuntos || 0)) {
          lotesAudit.push({ campo: 'puntos_otorgados', antes: t.puntos_otorgados, despues: nuevosPuntos });
          cambios.puntos_otorgados = nuevosPuntos;
        }
      }

      // 4. Descripción y 5. Materiales (unificado con Stitch Operativo / Retiro / Interno)
      const { nuevaDesc, matsFinal } = construirDescYMaterialesEdicion_(d, esInterno);
      if (nuevaDesc && nuevaDesc !== String(t.descripcion || '').trim()) {
        lotesAudit.push({ campo: 'descripcion', antes: t.descripcion, despues: nuevaDesc });
        cambios.descripcion = nuevaDesc;
      }

      if (matsFinal !== undefined) {
        const strMat = JSON.stringify(matsFinal);
        if (strMat !== String(t.materiales || '')) {
          lotesAudit.push({ campo: 'materiales', antes: t.materiales, despues: strMat });
          cambios.materiales = strMat;
        }
      }

      // 6. Estado (validar transición ANTES de mutar Asignaciones)
      let salioDeCerradoEd = false;
      if (d.estado && String(d.estado).trim().toUpperCase() !== String(t.estado || '').trim().toUpperCase()) {
        if (u.rol !== 'ADMIN') {
          throw new Error('Solo Administración puede cambiar el estado directamente desde Edición Administrativa.');
        }
        const wfMapEd = {};
        Object.keys(WORKFLOW || {}).forEach(k => { wfMapEd[k.toUpperCase()] = k; });
        const estBeforeU = String(t.estado || '').trim().toUpperCase();
        const destUpper = String(d.estado).trim().toUpperCase();
        const destCanon = wfMapEd[destUpper];
        if (!destCanon) throw new Error('Estado destino no válido en WORKFLOW: ' + d.estado);
        if (estBeforeU !== 'CERRADO' && destUpper === 'CERRADO') {
          throw new Error('Para cerrar un ticket debe usar el flujo oficial de Aprobación o Cierre.');
        }
        validarTransicion(t.estado, destCanon, u.rol);
        lotesAudit.push({ campo: 'estado', antes: t.estado, despues: destCanon });
        cambios.estado = destCanon;
        if (estBeforeU === 'CERRADO' && destUpper !== 'CERRADO') salioDeCerradoEd = true;
        if (destUpper === 'CANCELADO') {
          if (Number(t.puntos_otorgados || 0) !== 0) {
            lotesAudit.push({ campo: 'puntos_otorgados', antes: t.puntos_otorgados, despues: 0 });
          }
          cambios.puntos_otorgados = 0;
        } else if (estBeforeU === 'CANCELADO' && !esInterno && cambios.puntos_otorgados === undefined) {
          const ptsRestaurados = recalcularPuntosEdicionTicket_(t, actSeleccionada, nuevoTipoEntidad, nuevoEntidadId, esInterno);
          if (ptsRestaurados > 0) {
            lotesAudit.push({ campo: 'puntos_otorgados', antes: t.puntos_otorgados, despues: ptsRestaurados });
            cambios.puntos_otorgados = ptsRestaurados;
          }
        }
        append_('Asignaciones', {
          asignacion_id: Utilities.getUuid(),
          ticket_id: t.ticket_id,
          evento: 'CAMBIO_ESTADO_ADMIN',
          fecha_programada: '',
          hora_programada: '',
          tecnico_id: '',
          tecnico_nombre: '',
          estado_visita: destCanon,
          observacion: motivo,
          puntos_otorgados: 0,
          evidencias_url: '',
          creado_por: u.email,
          fecha_registro: new Date()
        });
      }

      // 7. Evidencias (ya subidas a Drive fuera de lock)
      if (nuevasUrlsDrive.length > 0) {
        const urlPrev = String(t.evidencias_url || '').trim();
        const prevListEd = urlPrev ? urlPrev.split(/[\n,]+/).map(x => x.trim()).filter(Boolean) : [];
        const urlFinal = (d.reemplazarEvidencias === true)
          ? nuevasUrlsDrive.join('\n')
          : Array.from(new Set(prevListEd.concat(nuevasUrlsDrive))).join('\n');
        lotesAudit.push({ campo: 'evidencias_url', antes: urlPrev, despues: urlFinal });
        cambios.evidencias_url = urlFinal;
        append_('Asignaciones', {
          asignacion_id: Utilities.getUuid(),
          ticket_id: t.ticket_id,
          evento: 'EVIDENCIAS_REEMPLAZADAS',
          fecha_programada: '',
          hora_programada: '',
          tecnico_id: '',
          tecnico_nombre: '',
          estado_visita: cambios.estado || t.estado,
          observacion: motivo,
          puntos_otorgados: 0,
          evidencias_url: urlFinal,
          creado_por: u.email,
          fecha_registro: new Date()
        });
      }

      // 7.b Ajuste manual directo de puntos (solo ADMIN en edición administrativa; INTERNO siempre 0 pts)
      if (u.rol === 'ADMIN' && (d.puntosOtorgados !== undefined || d.puntos_otorgados !== undefined)) {
        const rawManual = d.puntosOtorgados !== undefined ? d.puntosOtorgados : d.puntos_otorgados;
        if (rawManual !== '' && rawManual !== null && String(d.estado || t.estado).trim().toUpperCase() !== 'CANCELADO') {
          const numManual = Math.max(0, Number(String(rawManual).replace(',', '.')) || 0);
          if (esInterno && numManual > 0) {
            throw new Error('Regla de negocio: Los tickets INTERNO siempre tienen 0 puntos.');
          }
          if (Number(t.puntos_otorgados || 0) !== numManual || String(t.puntos_otorgados === undefined ? '' : t.puntos_otorgados).trim() === '') {
            lotesAudit.push({ campo: 'puntos_otorgados', antes: t.puntos_otorgados, despues: numManual });
            cambios.puntos_otorgados = numManual;
          }
        }
      }

      if (lotesAudit.length > 0) {
        auditLote_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', lotesAudit, motivo);
      }

      update_('Tickets', t._row, cambios);
      if (salioDeCerradoEd) {
        sincronizarPuntosCierreAsignaciones_(t.ticket_id, 0);
      } else if (cambios.puntos_otorgados !== undefined && String(cambios.estado || t.estado || '').trim().toUpperCase() === 'CERRADO') {
        sincronizarPuntosCierreAsignaciones_(t.ticket_id, cambios.puntos_otorgados);
      }
      sincronizarCacheTicketsMutacion_(true);
      try {
        const estAntesU = String(t.estado || '').trim().toUpperCase();
        const estDespU = String(cambios.estado || t.estado || '').trim().toUpperCase();
        if ((estAntesU === 'CERRADO' || estDespU === 'CERRADO') && typeof sincronizarLedgerBonificacionTicket_ === 'function') {
          sincronizarLedgerBonificacionTicket_(t.ticket_id);
        }
      } catch (_) {}
      return { ok: true, ticketId: t.ticket_id };
    });
  } catch (errLockAdm) {
    if (nuevasUrlsDrive.length && typeof eliminarEvidenciasDrive_ === 'function') {
      try { eliminarEvidenciasDrive_(nuevasUrlsDrive); } catch (_) {}
    }
    throw errLockAdm;
  }
}


function editarTicket(ticketIdOObjeto, datos, motivo) {
  let ticketId = '';
  let payload = {};
  if (typeof ticketIdOObjeto === 'object' && ticketIdOObjeto !== null) {
    ticketId = ticketIdOObjeto.ticketId || ticketIdOObjeto.ticket_id || '';
    payload = ticketIdOObjeto;
  } else {
    ticketId = String(ticketIdOObjeto || '').trim();
    payload = (datos && typeof datos === 'object') ? datos : {};
  }
  if (!ticketId) throw new Error('El ID de ticket es obligatorio.');

  const uPre = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
  const tPre = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
  if (!tPre) throw new Error('Ticket no encontrado: ' + ticketId);
  const estPreEditU = String(tPre.estado || '').trim().toUpperCase();
  if (estPreEditU === 'CANCELADO') throw new Error('El ticket está Cancelado y no puede editarse.');
  if (estPreEditU === 'AUDITAR' && ['SOPORTE', 'NOC'].includes(uPre.rol)) {
    throw new Error('El ticket está en proceso de Auditoría y solo puede ser modificado por la Jefatura o un Administrador.');
  }
  if (estPreEditU === 'CERRADO' && !['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(uPre.rol)) {
    throw new Error('El ticket está Cerrado y bloqueado. Solo Jefatura o un Administrador pueden modificar un ticket cerrado.');
  }

  let urlsNuevasDrive = [];
  if (uPre.rol !== 'PROGRAMACION' && Array.isArray(payload.evidencias) && payload.evidencias.length > 0) {
    const nuevasFiles = payload.evidencias.filter(e => e && e.base64);
    if (nuevasFiles.length > 0) {
      urlsNuevasDrive = guardarEvidencias_(nuevasFiles, tPre.ticket_id);
    }
  }

  try {
    return conLock_(() => {
      const u = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
      const t = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
      if (!t) throw new Error('Ticket no encontrado: ' + ticketId);
      const estActEditU = String(t.estado || '').trim().toUpperCase();
      if (estActEditU === 'CANCELADO') {
        throw new Error('El ticket está Cancelado y no puede editarse.');
      }

      // Regla de Negocio: En estado Auditar, Soporte y NOC ya no pueden editar (solo Jefaturas y Admin).
      if (estActEditU === 'AUDITAR' && ['SOPORTE', 'NOC'].includes(u.rol)) {
        throw new Error('El ticket está en proceso de Auditoría y solo puede ser modificado por la Jefatura o un Administrador.');
      }

      // Regla de Negocio: Si el ticket está Cerrado, solo ADMIN y Jefaturas pueden modificarlo.
      if (estActEditU === 'CERRADO' && !['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(u.rol)) {
        throw new Error('El ticket está Cerrado y bloqueado. Solo Jefatura o un Administrador pueden modificar un ticket cerrado.');
      }
      // F2.2: Blindaje de rol - Programación solo puede modificar personalRequerido (logística)
      if (u.rol === 'PROGRAMACION') {
        payload = {
          ticketId: ticketId,
          motivo: payload.motivo,
          personalRequerido: payload.personalRequerido
        };
      }

      const normId = v => String(v == null ? '' : v).trim();
      const cambios = {
        actualizado_por: u.email,
        fecha_actualizacion: new Date()
      };
      let huboCambios = false;
      const lotesAudit = [];
      const motivoAudit = motivo || payload.motivo || 'Actualización de ticket';

      // 0. Tipo Entidad y Entidad
      const TIPOS_ENT_EDIT = new Set(['CLIENTE', 'ESCUELA', 'INFRAESTRUCTURA', 'INTERNO']);
      const esInternoTarget = String(payload.tipoTicket || '').toUpperCase() === 'INTERNO'
        || String(payload.tipoEntidad || '').toUpperCase() === 'INTERNO'
        || (!payload.tipoTicket && !payload.tipoEntidad && (String(t.tipo_ticket || '').toUpperCase() === 'INTERNO' || String(t.ticket_id || '').toUpperCase().startsWith('INT-')));
      const tipoEntActual = String(t.tipo_entidad || tipoTicketInferido_(t) || 'CLIENTE').trim().toUpperCase();
      const nuevoTipoEntidad = esInternoTarget ? 'INTERNO' : String(payload.tipoEntidad || tipoEntActual).trim().toUpperCase();
      if (!TIPOS_ENT_EDIT.has(nuevoTipoEntidad)) {
        throw new Error('Tipo de entidad no válido: ' + nuevoTipoEntidad);
      }
      const nuevoEntidadId = esInternoTarget ? '' : (payload.entidadId !== undefined ? payload.entidadId : t.entidad_id);
      const nuevoTipoTicket = esInternoTarget ? 'INTERNO' : 'CLIENTE';
      if (String(t.tipo_ticket || '').toUpperCase().trim() !== nuevoTipoTicket) {
        lotesAudit.push({ campo: 'tipo_ticket', antes: t.tipo_ticket, despues: nuevoTipoTicket });
        cambios.tipo_ticket = nuevoTipoTicket;
        huboCambios = true;
      }

      const cambioEntEdit = (nuevoTipoEntidad !== tipoEntActual || (nuevoEntidadId !== undefined && normId(nuevoEntidadId) !== normId(t.entidad_id)));
      if (cambioEntEdit) {
        let nuevoNombre = 'INTERNO';
        let dir = '';
        if (nuevoTipoEntidad !== 'INTERNO') {
          if (!normId(nuevoEntidadId)) throw new Error('Debe seleccionar una entidad válida.');
          let ent = null;
          if (nuevoTipoEntidad === 'ESCUELA') {
            ent = buscarEntidadCacheada_('Escuelas', x => normId(x.escuela_id) === normId(nuevoEntidadId) || normId(x.codigo_dane) === normId(nuevoEntidadId), false, true);
            if (ent) {
              nuevoNombre = resolverNombreEntidad_('ESCUELA', ent);
              dir = ent.municipio || '';
            }
          } else if (nuevoTipoEntidad === 'INFRAESTRUCTURA') {
            ent = buscarEntidadCacheada_('Infraestructura', x => normId(x.infra_id) === normId(nuevoEntidadId), false, true);
            if (ent) {
              nuevoNombre = ent.nombre;
              dir = ent.municipio || '';
            }
          } else {
            ent = buscarEntidadCacheada_('Clientes', x => normId(x.cliente_id) === normId(nuevoEntidadId), false, true);
            if (ent) {
              nuevoNombre = ent.nombre_completo || ent.nombre;
              dir = ent.municipio || '';
            }
          }
          if (!ent) throw new Error('La entidad seleccionada no existe o está inactiva.');
          validarAislamientoStarlinkBackend_(nuevoTipoEntidad, ent);
        }
        if (nuevoTipoEntidad !== t.tipo_entidad) {
          lotesAudit.push({ campo: 'tipo_entidad', antes: t.tipo_entidad, despues: nuevoTipoEntidad });
          cambios.tipo_entidad = nuevoTipoEntidad;
          huboCambios = true;
        }
        if (normId(nuevoEntidadId) !== normId(t.entidad_id)) {
          lotesAudit.push({ campo: 'entidad_id', antes: t.entidad_id, despues: nuevoEntidadId });
          cambios.entidad_id = nuevoEntidadId;
          huboCambios = true;
        }
        if (nuevoNombre && nuevoNombre !== t.entidad_nombre) {
          lotesAudit.push({ campo: 'entidad_nombre', antes: t.entidad_nombre, despues: nuevoNombre });
          cambios.entidad_nombre = nuevoNombre;
          huboCambios = true;
        }
        if (esInternoTarget && String(t.direccion_servicio || '') !== '') {
          cambios.direccion_servicio = '';
          huboCambios = true;
        } else if (dir && dir.toLowerCase() !== String(t.direccion_servicio || '').toLowerCase()) {
          cambios.direccion_servicio = dir.toLowerCase();
          huboCambios = true;
        }
      }

      // 1. Tipología / Actividad (SOPORTE puede modificar antes del cierre)
      let actEditObj = null;
      const nuevaActId = payload.actividadId || payload.actividad_id;
      const cambioActEdit = Boolean(nuevaActId && normId(nuevaActId) !== normId(t.actividad_id));
      if (cambioActEdit) {
        const act = buscarActividadCacheada_(x => normId(x.actividad_id).toLowerCase() === normId(nuevaActId).toLowerCase() || (x.nombre_actividad && normId(x.nombre_actividad).toLowerCase() === normId(nuevaActId).toLowerCase()), true);
        if (!act) throw new Error('La actividad/tipología seleccionada no existe o está inactiva: ' + nuevaActId);
        validarCompatibilidadActividadEntidad_(act, nuevoTipoEntidad);
        actEditObj = act;
        const nomAct = act.nombre_actividad || String(act.descripcion || '').slice(0, 80);
        lotesAudit.push({ campo: 'actividad_id', antes: t.actividad_id, despues: act.actividad_id });
        lotesAudit.push({ campo: 'actividad_nombre', antes: t.actividad_nombre, despues: nomAct });
        cambios.actividad_id = act.actividad_id;
        cambios.actividad_nombre = nomAct;
        huboCambios = true;
      } else if (cambioEntEdit) {
        const actActual = buscarActividadCacheada_(x => normId(x.actividad_id) === normId(t.actividad_id));
        if (actActual) validarCompatibilidadActividadEntidad_(actActual, nuevoTipoEntidad);
      }

      if (cambioEntEdit || cambioActEdit) {
        const nuevosPuntos = recalcularPuntosEdicionTicket_(t, actEditObj, nuevoTipoEntidad, nuevoEntidadId, esInternoTarget);
        if (Number(t.puntos_otorgados || 0) !== Number(nuevosPuntos || 0)) {
          lotesAudit.push({ campo: 'puntos_otorgados', antes: t.puntos_otorgados, despues: nuevosPuntos });
          cambios.puntos_otorgados = nuevosPuntos;
          huboCambios = true;
        }
      }

      // 2. Prioridad
      const PRIO_VALIDAS_EDIT = new Set(['Crítica', 'Alta', 'Media', 'Baja']);
      if (payload.prioridad !== undefined && payload.prioridad !== null && String(payload.prioridad).trim() !== '') {
        const prioReqEdit = String(payload.prioridad).trim();
        if (!PRIO_VALIDAS_EDIT.has(prioReqEdit)) {
          throw new Error('Prioridad no válida: ' + prioReqEdit + '. Valores permitidos: Crítica, Alta, Media, Baja.');
        }
        if (prioReqEdit !== String(t.prioridad || '').trim()) {
          lotesAudit.push({ campo: 'prioridad', antes: t.prioridad, despues: prioReqEdit });
          cambios.prioridad = prioReqEdit;
          huboCambios = true;
        }
      }

      // 3. Personal Requerido
      if (payload.personalRequerido !== undefined) {
        const nuevoP = Math.max(1, Number(payload.personalRequerido || 1));
        if (nuevoP !== Math.max(1, Number(t.personal_requerido || 1))) {
          lotesAudit.push({ campo: 'personal_requerido', antes: t.personal_requerido, despues: nuevoP });
          cambios.personal_requerido = nuevoP;
          huboCambios = true;
        }
      }

      // 4. Materiales y 5. Diagnóstico / Descripción (unificado con Stitch)
      const { nuevaDesc, matsFinal } = construirDescYMaterialesEdicion_(payload, esInternoTarget);

      if (matsFinal !== undefined) {
        const strMat = JSON.stringify(matsFinal);
        if (strMat !== String(t.materiales || '')) {
          lotesAudit.push({ campo: 'materiales', antes: t.materiales, despues: strMat });
          cambios.materiales = strMat;
          huboCambios = true;
        }
      }

      if (nuevaDesc && nuevaDesc !== String(t.descripcion || '').trim()) {
        lotesAudit.push({ campo: 'descripcion', antes: t.descripcion, despues: nuevaDesc });
        cambios.descripcion = nuevaDesc;
        huboCambios = true;
      }

      // 6. Evidencias fotográficas (subidas fuera de lock; solo agregar nuevas)
      if (urlsNuevasDrive.length > 0) {
        const prevList = String(t.evidencias_url || '').split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
        const urlFinal = prevList.concat(urlsNuevasDrive).join('\n');
        const urlPrev = String(t.evidencias_url || '').trim();
        if (urlFinal !== urlPrev) {
          lotesAudit.push({ campo: 'evidencias_url', antes: urlPrev, despues: urlFinal });
          cambios.evidencias_url = urlFinal;
          huboCambios = true;
        }
      }

      if (lotesAudit.length > 0) {
        auditLote_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', lotesAudit, motivoAudit);
      }

      if (huboCambios) {
        update_('Tickets', t._row, cambios);
        if (cambios.puntos_otorgados !== undefined) {
          sincronizarPuntosCierreAsignaciones_(t.ticket_id, cambios.puntos_otorgados);
        }
        sincronizarCacheTicketsMutacion_(true);
        try {
          if (estActEditU === 'CERRADO' && typeof sincronizarLedgerBonificacionTicket_ === 'function') {
            sincronizarLedgerBonificacionTicket_(t.ticket_id);
          }
        } catch (_) {}
      }

      return { ok: true, ticketId: t.ticket_id };
    });
  } catch (errLockEdit) {
    if (urlsNuevasDrive.length && typeof eliminarEvidenciasDrive_ === 'function') {
      try { eliminarEvidenciasDrive_(urlsNuevasDrive); } catch (_) {}
    }
    throw errLockEdit;
  }
}

/**
 * Registra un nuevo cliente desde el formulario operativo de tickets ("Alta de Cliente").
 * Roles autorizados: ADMIN, SOPORTE.
 */

function altaRapidaCliente(datos) {
  return registrarNuevoCliente(datos);
}

function registrarNuevoCliente(datos) {
  return conLock_(() => {
    const usuario = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
    if (!datos || typeof datos !== 'object') throw new Error('Datos de cliente inválidos.');
    const nombre = String(datos.nombre_completo || datos.nombre || '').trim();
    if (!nombre) throw new Error('El nombre del cliente es obligatorio.');
    const tecCliente = String(datos.tecnologia || '').trim();
    if (tecCliente.toUpperCase().includes('STARLINK')) {
      throw new Error('Regla de aislamiento: La tecnología STARLINK es exclusiva para Escuelas.');
    }

    const docClean = String(datos.documento || datos.identificacion || '').trim();
    const abonadoClean = String(datos.numero_abonado || '').trim();
    if (docClean || abonadoClean) {
      limpiarMemRowsCache_('Clientes', false, true);
      const cliExistentes = rows_('Clientes') || [];
      const dupCli = cliExistentes.find(c => {
        if (!c || String(c.activo || 'SI').trim().toUpperCase() === 'NO') return false;
        const cDoc = String(c.documento || '').trim();
        const cAbo = String(c.numero_abonado || '').trim();
        return (docClean && cDoc && cDoc === docClean) || (abonadoClean && cAbo && cAbo === abonadoClean);
      });
      if (dupCli) {
        throw new Error('Ya existe un cliente activo registrado con el mismo documento o número de abonado (' + (dupCli.nombre_completo || dupCli.cliente_id) + ').');
      }
    }

    const id = id_('CLI-', 'Clientes', 'cliente_id');

    const nuevoCliente = {
      cliente_id: id,
      nombre_completo: nombre,
      documento: docClean,
      direccion: String(datos.direccion || '').trim(),
      municipio: String(datos.municipio || '').trim(),
      zona: String(datos.zona || '').trim(),
      telefono: String(datos.telefono || datos.celular || '').trim(),
      telefono_respaldo: String(datos.telefono_respaldo || '').trim(),
      contacto_respaldo_nombre: String(datos.contacto_respaldo_nombre || '').trim(),
      contacto_respaldo_cargo: String(datos.contacto_respaldo_cargo || '').trim(),
      latitud: String(datos.latitud || '').trim(),
      longitud: String(datos.longitud || '').trim(),
      nodo: String(datos.nodo || '').trim(),
      tecnologia: tecCliente,
      ancho_banda: String(datos.ancho_banda || '').trim(),
      numero_abonado: abonadoClean,
      ip_wan: String(datos.ip_wan || '').trim(),
      fallas: String(datos.fallas !== undefined && datos.fallas !== null ? datos.fallas : '').trim(),
      activo: String(datos.activo || 'SI').toUpperCase() === 'NO' ? 'NO' : 'SI',
      fecha_creacion: new Date()
    };

    append_('Clientes', nuevoCliente);
    audit_(usuario, 'Clientes', id, 'ALTA_CLIENTE', '', '', '', String(datos.motivo || 'Alta de cliente desde creación de ticket'));
    invalidarCacheEntidad_('Clientes');

    return serializarParaCliente_({
      ok: true,
      cliente: nuevoCliente,
      clienteId: id
    });
  });
}

// ============================================================
// ALMACENAMIENTO Y GESTIÓN DE EVIDENCIAS EN GOOGLE DRIVE
// ============================================================

function guardarEvidencias_(files, ticket, fechaRef) {
  if (!files || !files.length) return [];
  if (files.length > 12) {
    throw Error('Máximo 12 archivos adjuntos permitidos por operación.');
  }
  const MIMES_PERMITIDOS_EVID = new Set([
    'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'
  ]);
  const MAX_BYTES_EVIDENCIA = 25 * 1024 * 1024;
  const preparados = files.map(f => {
    if (!f || !f.base64) throw Error('Archivo de evidencia inválido o vacío.');
    const mimeNorm = String(f.mimeType || 'image/jpeg').trim().toLowerCase().split(';')[0];
    if (!MIMES_PERMITIDOS_EVID.has(mimeNorm)) {
      throw Error('Tipo de archivo no permitido (' + mimeNorm + '). Solo se aceptan imágenes (JPG/PNG/WEBP/GIF) o PDF.');
    }
    const bytes = Utilities.base64Decode(f.base64);
    if (bytes.length > MAX_BYTES_EVIDENCIA) {
      throw Error('El archivo "' + String(f.nombre || 'adjunto') + '" supera el límite máximo permitido de 25 MB.');
    }
    const nombreSeguro = String(f.nombre || 'evidencia').replace(/[\\/:*?"<>|]/g, '_');
    return { bytes: bytes, mimeNorm: mimeNorm, nombreSeguro: nombreSeguro };
  });

  const now = (fechaRef instanceof Date && !isNaN(fechaRef)) ? fechaRef : new Date();
  const anio = String(now.getFullYear());
  const numMes = String(now.getMonth() + 1).padStart(2, '0');
  const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const mes = numMes + ' - ' + meses[now.getMonth()];

  const root = folder_(DriveApp.getRootFolder(), ROOT_EVIDENCIAS);
  const fAnio = folder_(root, anio);
  const fMes = folder_(fAnio, mes);
  const dest = folder_(fMes, ticket);

  const archivosCreados = [];
  const urlsSalida = [];
  try {
    for (let i = 0; i < preparados.length; i++) {
      const p = preparados[i];
      const file = dest.createFile(Utilities.newBlob(p.bytes, p.mimeNorm, p.nombreSeguro));
      archivosCreados.push(file);
      try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); }
      catch (e1) {
        try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
        catch (e2) { /* si no se puede compartir, se conserva el archivo igual */ }
      }
      urlsSalida.push(file.getUrl());
    }
    return urlsSalida;
  } catch (errSubida) {
    archivosCreados.forEach(f => { try { f.setTrashed(true); } catch (_) {} });
    throw errSubida;
  }
}

function folder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/**
 * Envía a la PAPELERA de Drive los archivos de evidencia referenciados por URL.
  * No borra físicamente: setTrashed(true) permite restauración.
 * @param {string|string[]} urls URL única, texto con varias URL (separadas por salto de línea)
 *   o array de URL de Google Drive.
 */
function eliminarEvidenciasDrive_(urls) {
  const texto = Array.isArray(urls) ? urls.join('\n') : String(urls || '');
  if (!texto.trim()) return { ok: true, movidos: 0, omitidos: 0 };
  const ids = [];
  texto.split(/[\n]+/).forEach(parte => {
    const url = String(parte || '').trim();
    if (!url) return;
    let m = url.match(/[?&]id=([^&]+)/);
    if (!m) m = url.match(/\/d\/([^/]+)/);
    if (m && m[1] && !ids.includes(m[1])) ids.push(m[1]);
  });
  let movidos = 0, omitidos = 0;
  ids.forEach(id => {
    try {
      DriveApp.getFileById(id).setTrashed(true);
      movidos++;
    } catch (e) {
      // Archivo ya eliminado, sin permiso o ID inválido: se ignora para no romper la edición.
      omitidos++;
    }
  });
  return { ok: true, movidos: movidos, omitidos: omitidos };
}

/* --- SOURCE: Tickets_CicloVida.gs --- */
/**
 * Tickets_CicloVida.gs — Máquina de estados, auditoría, cierres y aprobaciones de tickets.
 * Módulo desacoplado de Tickets (SRP). Transiciones auditadas y consistentes con WORKFLOW.
 */

function resolverCuadrillaCompletaTicket_(ticket, asigsPreloaded) {
  const tidTarget = String((ticket && ticket.ticket_id) || ticket || '').trim();
  const baseAsigs = Array.isArray(asigsPreloaded)
    ? asigsPreloaded.filter(x => x && String(x.ticket_id || '').trim() === tidTarget)
    : (tableCachedO1_('Asignaciones', 120) || []).filter(x => x && String(x.ticket_id || '').trim() === tidTarget);

  const parseTsAsig = v => {
    if (!v) return 0;
    if (v instanceof Date) return isNaN(v.getTime()) ? 0 : v.getTime();
    const t = new Date(v).getTime();
    return isNaN(t) ? 0 : t;
  };
  const normFechaC = v => (typeof sanearFechaProgramadaBackend_ === 'function') ? sanearFechaProgramadaBackend_(v) : String(v || '').trim();
  const normHoraC = v => (typeof sanearHoraProgramadaBackend_ === 'function') ? sanearHoraProgramadaBackend_(v) : String(v || '').trim();

  const extraerLote = lista => {
    if (!lista || !lista.length) return null;
    const conTs = lista.map((x, idx) => ({ row: x, ts: parseTsAsig(x.fecha_registro), idx: idx }));
    conTs.sort((a, b) => (b.ts - a.ts) || (b.idx - a.idx));
    const head = conTs[0];
    const headEvt = String(head.row.evento || '').trim().toUpperCase();
    const headFecha = normFechaC(head.row.fecha_programada);
    const headHora = normHoraC(head.row.hora_programada);
    const lote = conTs.filter(item => {
      if (Math.abs(item.ts - head.ts) > 2000) return false;
      if (String(item.row.evento || '').trim().toUpperCase() !== headEvt) return false;
      if (normFechaC(item.row.fecha_programada) !== headFecha) return false;
      if (normHoraC(item.row.hora_programada) !== headHora) return false;
      return !!(item.row.tecnico_id || item.row.tecnico_nombre);
    });
    const ids = [];
    const nombres = [];
    lote.forEach(item => {
      String(item.row.tecnico_id || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean).forEach(id => {
        if (!ids.includes(id)) ids.push(id);
      });
      String(item.row.tecnico_nombre || '').split(',').map(s => s.trim()).filter(Boolean).forEach(nom => {
        if (!nombres.includes(nom)) nombres.push(nom);
      });
    });
    if (!ids.length && !nombres.length) return null;
    return {
      ids: ids,
      nombres: nombres,
      idStr: ids.join(', '),
      nombreStr: nombres.join(', '),
      fechaProgramada: headFecha,
      horaProgramada: headHora
    };
  };

  // Priorizar siempre los lotes reales de PROGRAMADO/REPROGRAMADO antes que eventos derivados de 1 sola fila
  const progs = baseAsigs.filter(x => ['PROGRAMADO', 'REPROGRAMADO'].includes(String(x.evento || '').trim().toUpperCase()) && (x.tecnico_id || x.tecnico_nombre));
  let res = extraerLote(progs);
  if (!res) {
    const secundarios = baseAsigs.filter(x => ['VISITA_CONFIRMADA', 'AUDITORIA_SOLICITADA', 'CIERRE', 'CIERRE_AUDITADO', 'ATENCION_EN_SITIO', 'EN_SITIO'].includes(String(x.evento || '').trim().toUpperCase()) && (x.tecnico_id || x.tecnico_nombre));
    res = extraerLote(secundarios);
  }
  if (!res) {
    const cualquiera = baseAsigs.filter(x => x.tecnico_id || x.tecnico_nombre);
    res = extraerLote(cualquiera);
  }
  if (!res) {
    const tkIds = (ticket && ticket.tecnico_id) ? String(ticket.tecnico_id).split(/[,;\s]+/).map(s => s.trim()).filter(Boolean) : [];
    const tkNoms = (ticket && (ticket.tecnico_asignado || ticket.tecnico_nombre)) ? String(ticket.tecnico_asignado || ticket.tecnico_nombre).split(',').map(s => s.trim()).filter(Boolean) : [];
    return {
      ids: tkIds,
      nombres: tkNoms,
      idStr: tkIds.join(', '),
      nombreStr: tkNoms.join(', '),
      fechaProgramada: '',
      horaProgramada: ''
    };
  }
  return res;
}

function resolverTecnicosAsignadosTicketO1_(ticket, explicitIds) {
  let rawTecIds = Array.isArray(explicitIds) ? explicitIds.filter(Boolean) : (explicitIds ? [explicitIds] : []);
  let tecIds = [...new Set(rawTecIds.flatMap(x => String(x || '').split(/[,;\s]+/)).map(s => s.trim()).filter(Boolean))];
  if (!tecIds.length) {
    const tidTarget = String(ticket.ticket_id || '').trim();
    const asigs = (tableCachedO1_('Asignaciones', 120) || []).filter(x => String(x.ticket_id || '').trim() === tidTarget);
    const cuad = resolverCuadrillaCompletaTicket_(ticket, asigs);
    if (cuad && cuad.ids.length) {
      tecIds = cuad.ids.slice();
    }
    if (!tecIds.length) {
      const activos = asigs.filter(x => (x.estado_visita === 'Programado' || x.estado_visita === 'Por Confirmar' || x.estado_visita === 'Confirmada' || x.estado_visita === 'Auditar') && x.tecnico_id);
      tecIds = [...new Set(activos.flatMap(x => String(x.tecnico_id || '').split(/[,;\s]+/)).map(s => s.trim()).filter(Boolean))];
    }
    if (!tecIds.length && ticket.tecnico_id) {
      tecIds = [...new Set(String(ticket.tecnico_id || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean))];
    }
    // Respaldo por coincidencia de nombre de técnico si el ID no vino registrado en la asignación
    if (!tecIds.length) {
      const tecsList = tableCachedO1_('Tecnicos', 300) || [];
      const nomBuscado = String(ticket.tecnico_asignado || ticket.tecnico_nombre || '').trim().toLowerCase();
      if (nomBuscado) {
        const match = tecsList.find(tc => String(tc.nombre || '').trim().toLowerCase() === nomBuscado || String(tc.cedula || '').trim() === nomBuscado);
        if (match && match.tecnico_id) tecIds.push(match.tecnico_id);
      }
      if (!tecIds.length && asigs.length > 0) {
        const ultConNom = asigs.slice().reverse().find(a => a.tecnico_nombre);
        if (ultConNom) {
          const matchAsig = tecsList.find(tc => String(tc.nombre || '').trim().toLowerCase() === String(ultConNom.tecnico_nombre || '').trim().toLowerCase());
          if (matchAsig && matchAsig.tecnico_id) tecIds.push(matchAsig.tecnico_id);
          else if (ultConNom.tecnico_nombre) tecIds.push(ultConNom.tecnico_nombre);
        }
      }
    }
  }
  return tecIds;
}

function resolverTipologiaYEntidadTicketO1_(ticket) {
  const normId = v => String(v == null ? '' : v).trim().toLowerCase();
  const tip = buscarActividadCacheada_(x => normId(x.actividad_id) === normId(ticket.actividad_id) || (x.nombre_actividad && normId(x.nombre_actividad) === normId(ticket.actividad_nombre)) || (x.nombre && normId(x.nombre) === normId(ticket.actividad_nombre)));
  let entidadObj = null;
  if (ticket.tipo_entidad === 'CLIENTE') {
    entidadObj = leerFilaPorIdO1_('Clientes', 'cliente_id', ticket.entidad_id)
      || buscarEntidadCacheada_('Clientes', c => normId(c.cliente_id) === normId(ticket.entidad_id));
  } else if (ticket.tipo_entidad === 'ESCUELA') {
    entidadObj = leerFilaPorIdO1_('Escuelas', 'escuela_id', ticket.entidad_id)
      || buscarEntidadCacheada_('Escuelas', e => normId(e.escuela_id) === normId(ticket.entidad_id) || normId(e.codigo_dane) === normId(ticket.entidad_id));
  }
  return { tip, entidadObj };
}

function cerrarTicket(d) {
  const u = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
  if (!d || !d.ticketId) throw Error('Ticket no cerrable.');
  const ticketPre = leerFilaPorIdO1_('Tickets', 'ticket_id', d.ticketId);
  if (!ticketPre) throw Error('Ticket no cerrable.');
  const estPreU = String(ticketPre.estado || '').trim().toUpperCase();
  if (estPreU === 'CERRADO' || estPreU === 'CANCELADO') {
    throw Error('El ticket ya se encuentra en estado terminal (' + ticketPre.estado + ').');
  }
  if (u.rol !== 'ADMIN' && estPreU !== 'AUDITAR') throw Error('Solo se puede cerrar un ticket en estado Auditar. Estado actual: ' + ticketPre.estado);
  validarTransicion(ticketPre.estado, 'Cerrado', u.rol);

  const tecIdsOverride = (u.rol === 'ADMIN') ? d.tecnicoIds : null;
  let tecIdsPre = resolverTecnicosAsignadosTicketO1_(ticketPre, tecIdsOverride);
  const tipoPreU = String(ticketPre.tipo_ticket || '').trim().toUpperCase();
  if (!tecIdsPre.length && (tipoPreU === 'INTERNO' || tipoPreU.startsWith('INT'))) {
    tecIdsPre = ['SISTEMA'];
  }
  if (!tecIdsPre.length) throw Error('El ticket no tiene técnicos asignados para registrar el cierre.');

  // Subir evidencias fuera del lock global para evitar contención
  const urls = guardarEvidencias_(d.evidencias || [], ticketPre.ticket_id);
  try {
    return conLock_(() => {
      const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', d.ticketId);
      if (!ticket) throw Error('Ticket no cerrable.');
      const estActualU = String(ticket.estado || '').trim().toUpperCase();
      if (estActualU === 'CERRADO' || estActualU === 'CANCELADO') {
        throw Error('El ticket ya se encuentra en estado terminal (' + ticket.estado + ').');
      }
      // B1.4: el flujo obliga a pasar por 'Auditar' antes de 'Cerrado' (solo ADMIN exenta).
      if (u.rol !== 'ADMIN' && estActualU !== 'AUDITAR') throw Error('Solo se puede cerrar un ticket en estado Auditar. Estado actual: ' + ticket.estado);
      validarTransicion(ticket.estado, 'Cerrado', u.rol);

      // 1. Obtener técnicos asignados (forzando RAM cache limpia de Asignaciones)
      if (typeof limpiarMemRowsCache_ === 'function') limpiarMemRowsCache_('Asignaciones', false, false);
      let tecIds = resolverTecnicosAsignadosTicketO1_(ticket, tecIdsOverride);
      const tipoCierreU = String(ticket.tipo_ticket || '').trim().toUpperCase();
      if (!tecIds.length && (tipoCierreU === 'INTERNO' || tipoCierreU.startsWith('INT'))) {
        tecIds = ['SISTEMA'];
      }
      if (!tecIds.length) throw Error('El ticket no tiene técnicos asignados para registrar el cierre.');

      // 2. Cálculo de puntos por actividad (usando reglas de negocio centralizadas en O(1))
      const { tip, entidadObj } = resolverTipologiaYEntidadTicketO1_(ticket);
      const puntos = calcularPuntosTipologia_(tip, ticket.tipo_ticket === 'INTERNO' ? 'INTERNO' : (ticket.tipo_entidad || ticket.tipo_ticket), entidadObj);

      const tecs = tableCachedO1_('Tecnicos', 300) || [];

      // 3. Formatear fecha de actividad y rango horario de ejecución en hora Bogotá
      const fechaRaw = d.fechaActividad || d.fechaVisita;
      const fechaAct = fechaRaw
        ? (typeof sanearFechaProgramadaBackend_ === 'function' ? (sanearFechaProgramadaBackend_(fechaRaw) || String(fechaRaw).trim()) : String(fechaRaw).trim())
        : Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
      let horaRango = '';
      if (d.horaLlegada && d.horaFin) {
        horaRango = String(d.horaLlegada).trim() + ' - ' + String(d.horaFin).trim();
      } else {
        horaRango = String(d.horaFin || d.horaLlegada || d.horaVisita || '').trim();
      }

      // 4. Registrar evento de CIERRE en Asignaciones en un solo lote (inmutable, append-only)
      const filasAsigCierre = [];
      tecIds.forEach(id => {
        const tec = (id === 'SISTEMA')
          ? { tecnico_id: 'SISTEMA', nombre: ticket.tecnico_asignado || u.nombre || 'SISTEMA', activo: 'SI' }
          : tecs.find(x => x.tecnico_id === id);
        if (!tec) throw Error('Técnico inválido: ' + id);
        if (u.rol !== 'ADMIN' && String(tec.activo || 'SI').trim().toUpperCase() === 'NO') {
          throw Error('El técnico asignado (' + (tec.nombre || id) + ') se encuentra inactivo.');
        }
        filasAsigCierre.push({
          asignacion_id: Utilities.getUuid(),
          ticket_id: ticket.ticket_id,
          evento: 'CIERRE',
          fecha_programada: fechaAct,
          hora_programada: horaRango,
          tecnico_id: tec.tecnico_id,
          tecnico_nombre: tec.nombre,
          estado_visita: 'Cerrado',
          observacion: d.observacionCierre || '',
          puntos_otorgados: puntos,
          evidencias_url: urls.join('\n'),
          creado_por: u.email,
          fecha_registro: new Date()
        });
      });
      appendLote_('Asignaciones', filasAsigCierre);

      // 5. Actualizar estado y puntos en Tickets preservando evidencias existentes
      const prevEvCierre = String(ticket.evidencias_url || '').trim();
      const evFinalCierre = urls.length ? (prevEvCierre ? (prevEvCierre + '\n' + urls.join('\n')) : urls.join('\n')) : prevEvCierre;
      const ptsTotalCierre = Math.round(Number((puntos * tecIds.length) || 0) * 100) / 100;
      update_('Tickets', ticket._row, {
        estado: 'Cerrado',
        puntos_otorgados: ptsTotalCierre,
        evidencias_url: evFinalCierre,
        actualizado_por: u.email,
        fecha_actualizacion: new Date()
      });

      audit_(u, 'Tickets', ticket.ticket_id, 'CIERRE', 'estado', ticket.estado, 'Cerrado', 'Puntos por técnico: ' + puntos + (horaRango ? ' (' + horaRango + ')' : ''));
      sincronizarCacheTicketsMutacion_(true);
      try { if (typeof sincronizarLedgerBonificacionTicket_ === 'function') sincronizarLedgerBonificacionTicket_(ticket.ticket_id); } catch (_) {}
      return {
        ok: true,
        puntosPorTecnico: puntos,
        urls: urls
      };
    });
  } catch (errCierre) {
    if (urls && urls.length && typeof eliminarEvidenciasDrive_ === 'function') eliminarEvidenciasDrive_(urls);
    throw errCierre;
  }
}

function cancelarTicketAdmin(ticketId, motivo, evidencias) {
  const usuario = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','SOPORTE','NOC']);
  const motivoTxt = String(motivo || '').trim();
  if (!motivoTxt) throw new Error('El motivo de cancelación es obligatorio.');
  const ticketPre = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
  if (!ticketPre) throw new Error('Ticket no encontrado.');
  const estPre = String(ticketPre.estado || '').trim();
  const estPreCanU = estPre.toUpperCase();
  if (estPreCanU === 'CANCELADO') throw new Error('El ticket ya se encuentra Cancelado.');
  if (estPreCanU === 'CERRADO' && !['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(usuario.rol)) {
    throw new Error('Solo Jefatura o Administrador puede anular un ticket ya Cerrado.');
  }
  if (estPreCanU === 'AUDITAR' && !['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(usuario.rol)) {
    throw new Error('El ticket está en Auditoría; solo Jefatura o Administrador puede cancelarlo.');
  }

  const urls = guardarEvidencias_(Array.isArray(evidencias) ? evidencias : [], ticketPre.ticket_id);
  try {
    return conLock_(() => {
      const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
      if (!ticket) throw new Error('Ticket no encontrado.');
      const estAct = String(ticket.estado || '').trim();
      const estActCanU = estAct.toUpperCase();
      if (estActCanU === 'CANCELADO') throw new Error('El ticket ya se encuentra Cancelado.');
      if (estActCanU === 'CERRADO' && !['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(usuario.rol)) {
        throw new Error('Solo Jefatura o Administrador puede anular un ticket ya Cerrado.');
      }
      if (estActCanU === 'AUDITAR' && !['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(usuario.rol)) {
        throw new Error('El ticket está en Auditoría; solo Jefatura o Administrador puede cancelarlo.');
      }
      update_('Tickets', ticket._row, { estado: 'Cancelado', puntos_otorgados: 0, actualizado_por: usuario.email, fecha_actualizacion: new Date() });
      if (estAct.toUpperCase() === 'CERRADO') {
        try { sincronizarPuntosCierreAsignaciones_(ticket.ticket_id, 0); } catch (_) {}
      }
      append_('Asignaciones', { asignacion_id: Utilities.getUuid(), ticket_id: ticket.ticket_id, evento: 'CANCELACION_ADMIN', fecha_programada: '', hora_programada: '', tecnico_id: '', tecnico_nombre: '', estado_visita: 'Cancelado', observacion: motivoTxt, puntos_otorgados: 0, evidencias_url: urls.join('\n'), creado_por: usuario.email, fecha_registro: new Date() });
      audit_(usuario, 'Tickets', ticket.ticket_id, 'CANCELACION_ADMIN', 'estado', ticket.estado, 'Cancelado', motivoTxt);
      sincronizarCacheTicketsMutacion_(true);
      try { if (estAct.toUpperCase() === 'CERRADO' && typeof sincronizarLedgerBonificacionTicket_ === 'function') sincronizarLedgerBonificacionTicket_(ticket.ticket_id); } catch (_) {}
      return { ok: true };
    });
  } catch (errCancel) {
    if (urls && urls.length && typeof eliminarEvidenciasDrive_ === 'function') eliminarEvidenciasDrive_(urls);
    throw errCancel;
  }
}

// ===== BLOQUE B2 — Flujo de auditoría (estado: Programado -> Auditar -> Cerrado/Programado) =====

// 2.1 El técnico marca el ticket como atendido y lo envía a auditoría.
function marcarComoAuditar(ticketId, datos) {
  const u = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','TECNICO']);
  // Retrocompatible: string = comentario (firma antigua); objeto = payload del
  // formulario de cierre-para-auditar (fechaActividad, horaLlegada, horaFin,
  // observacionCierre, evidencias).
  const d = (datos && typeof datos === 'object') ? datos : { observacionCierre: String(datos || '') };
  const ticketPre = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
  if (!ticketPre) throw new Error('Ticket no encontrado: ' + ticketId);
  const estAudPreU = String(ticketPre.estado || '').trim().toUpperCase();
  if (['AUDITAR', 'CERRADO', 'CANCELADO'].includes(estAudPreU)) {
    throw new Error('El ticket ya no puede enviarse a auditoría en su estado actual (' + ticketPre.estado + ').');
  }
  if (u.rol === 'TECNICO' && estAudPreU === 'REVISOR_SOPORTE') {
    throw new Error('Este ticket requiere subsanación documental por parte de Soporte/Admin antes de regresar a Auditoría.');
  }
  validarTransicion(ticketPre.estado, 'Auditar', u.rol);

  const tidPre = String(ticketPre.ticket_id || '').trim();
  const asigsPre = (tableCachedO1_('Asignaciones', 120) || []).filter(x => String(x.ticket_id || '').trim() === tidPre);
  const cuadPre = resolverCuadrillaCompletaTicket_(ticketPre, asigsPre);
  if (u.rol === 'TECNICO') {
    const miTecPre = String(u.tecnico_id || tecnicoIdPorEmail_(u.email) || '').trim();
    const idsPermitidosPre = cuadPre.ids.length ? cuadPre.ids : resolverTecnicosAsignadosTicketO1_(ticketPre);
    if (!miTecPre || !idsPermitidosPre.includes(miTecPre)) {
      throw new Error('No tiene permisos para reportar atención en un ticket que no está asignado a su cuadrilla.');
    }
  }

  // Evidencias del formulario -> Drive fuera del lock para evitar contención
  const urls = guardarEvidencias_(Array.isArray(d.evidencias) ? d.evidencias : [], tidPre);
  const evidenciasNuevas = urls.join('\n');

  try {
    return conLock_(() => {
      const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
      if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
      const estAudU = String(ticket.estado || '').trim().toUpperCase();
      if (['AUDITAR', 'CERRADO', 'CANCELADO'].includes(estAudU)) {
        throw new Error('El ticket ya no puede enviarse a auditoría en su estado actual (' + ticket.estado + ').');
      }
      if (u.rol === 'TECNICO' && estAudU === 'REVISOR_SOPORTE') {
        throw new Error('Este ticket requiere subsanación documental por parte de Soporte/Admin antes de regresar a Auditoría.');
      }
      validarTransicion(ticket.estado, 'Auditar', u.rol);

      const tidTargetAud = String(ticket.ticket_id || '').trim();
      if (typeof limpiarMemRowsCache_ === 'function') limpiarMemRowsCache_('Asignaciones', false, false);
      const asigsPrevias = (rows_('Asignaciones') || []).filter(x => x && String(x.ticket_id || '').trim() === tidTargetAud);
      const cuadAud = resolverCuadrillaCompletaTicket_(ticket, asigsPrevias);
      if (u.rol === 'TECNICO') {
        const miTecId = String(u.tecnico_id || tecnicoIdPorEmail_(u.email) || '').trim();
        const idsPermitidos = cuadAud.ids.length ? cuadAud.ids : resolverTecnicosAsignadosTicketO1_(ticket);
        if (!miTecId || !idsPermitidos.includes(miTecId)) {
          throw new Error('No tiene permisos para reportar atención en un ticket que no está asignado a su cuadrilla.');
        }
      }

      // Rango "HH:MM - HH:MM" (mismo formato que formatearFechaHoraHist_).
      const horaLlegada = String(d.horaLlegada || '').trim();
      const horaFin = String(d.horaFin || '').trim();
      const rangoHora = (horaLlegada && horaFin) ? (horaLlegada + ' - ' + horaFin) : (horaLlegada || horaFin || '');
      const fechaActAud = d.fechaActividad
        ? (typeof sanearFechaProgramadaBackend_ === 'function' ? (sanearFechaProgramadaBackend_(d.fechaActividad) || String(d.fechaActividad).trim()) : String(d.fechaActividad).trim())
        : '';

      const prevEvAudList = String(ticket.evidencias_url || '').split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
      const evFinalAud = urls.length ? Array.from(new Set(prevEvAudList.concat(urls))).join('\n') : String(ticket.evidencias_url || '');
      update_('Tickets', ticket._row, {
        estado: 'Auditar',
        evidencias_url: evFinalAud,
        actualizado_por: u.email,
        fecha_actualizacion: new Date()
      });

      // Preservar cuadrilla completa asignada previamente para registrar en la trazabilidad
      const tecIdAud = cuadAud.idStr || String(ticket.tecnico_id || '').trim();
      const tecNomAud = cuadAud.nombreStr || String(ticket.tecnico_nombre || ticket.tecnico_asignado || '').trim();

      // Historial inmutable (append-only) en Asignaciones
      append_('Asignaciones', {
        asignacion_id: Utilities.getUuid(),
        ticket_id: ticket.ticket_id,
        evento: 'AUDITORIA_SOLICITADA',
        fecha_programada: fechaActAud,
        hora_programada: rangoHora,
        tecnico_id: tecIdAud,
        tecnico_nombre: tecNomAud,
        estado_visita: 'Auditar',
        observacion: String(d.observacionCierre || '').trim() || 'Tecnico marco como atendido.',
        puntos_otorgados: 0,
        evidencias_url: evidenciasNuevas,
        creado_por: u.email,
        fecha_registro: new Date()
      });

      audit_(u, 'Tickets', ticket.ticket_id, 'AUDITORIA_SOLICITADA', 'estado', ticket.estado, 'Auditar', String(d.observacionCierre || '').trim() || 'Atendido por tecnico.');
      sincronizarCacheTicketsMutacion_(true);
      return { ok: true };
    });
  } catch (errAud) {
    if (urls && urls.length && typeof eliminarEvidenciasDrive_ === 'function') eliminarEvidenciasDrive_(urls);
    throw errAud;
  }
}

// 2.2 El jefe o programación aprueba la auditoría: cierra el ticket y liquida los puntos preestablecidos.
function aprobarTicketJefe(ticketId, puntos, feedback) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    const estActAprob = String(ticket.estado || '').trim().toUpperCase();
    if (estActAprob !== 'AUDITAR') {
      throw new Error('Solo se pueden aprobar tickets en estado Auditar. Estado actual: ' + ticket.estado);
    }
    validarTransicion(ticket.estado, 'Cerrado', u.rol);

    // 1. Técnicos asignados en O(1) (misma lógica centralizada que cerrarTicket)
    if (typeof limpiarMemRowsCache_ === 'function') limpiarMemRowsCache_('Asignaciones', false, false);
    let tecIds = resolverTecnicosAsignadosTicketO1_(ticket);
    const tipoU = String(ticket.tipo_ticket || '').toUpperCase();
    if (!tecIds.length) {
      if (tipoU === 'INTERNO' || tipoU.startsWith('INT')) {
        tecIds = ['SISTEMA'];
      } else {
        throw Error('El ticket no tiene técnicos asignados para la aprobación.');
      }
    }

    // 2. Puntos por actividad en O(1)
    const { tip, entidadObj } = resolverTipologiaYEntidadTicketO1_(ticket);
    const ptsOficial = calcularPuntosTipologia_(tip, ticket.tipo_ticket === 'INTERNO' ? 'INTERNO' : (ticket.tipo_entidad || ticket.tipo_ticket), entidadObj);
    let pts = ptsOficial;
    if (ptsOficial > 0 && puntos !== undefined && puntos !== null && puntos !== '') {
      const ptsReq = Number(puntos);
      if (!Number.isFinite(ptsReq) || ptsReq < 0) {
        throw new Error('El valor de puntos ingresado no es válido.');
      }
      if (u.rol !== 'ADMIN' && ptsReq > ptsOficial) {
        throw new Error('Solo Administración puede asignar puntos superiores al baremo oficial (' + ptsOficial + ').');
      }
      pts = ptsReq;
    }
    pts = Math.round(Number(pts || 0) * 100) / 100;

    // 3. Evento inmutable por cada técnico en un solo lote (append-only)
    const tecs = tableCachedO1_('Tecnicos', 300) || [];
    const fechaHoyAprob = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
    const ahoraAprob = new Date();
    const filasAsigAprob = [];
    tecIds.forEach(id => {
      let tec = tecs.find(x => x.tecnico_id === id || String(x.nombre || '').toLowerCase() === String(id).toLowerCase() || String(x.cedula || '') === String(id));
      if (!tec && id !== 'SISTEMA') {
        throw new Error('Técnico asignado no encontrado en catálogo para aprobación: ' + id);
      }
      const tecIdVal = tec ? tec.tecnico_id : id;
      const tecNomVal = tec ? tec.nombre : (id === 'SISTEMA' ? (ticket.tecnico_asignado || u.nombre || 'SISTEMA') : id);
      filasAsigAprob.push({
        asignacion_id: Utilities.getUuid(),
        ticket_id: ticket.ticket_id,
        evento: 'CIERRE_AUDITADO',
        fecha_programada: fechaHoyAprob,
        hora_programada: '',
        tecnico_id: tecIdVal,
        tecnico_nombre: tecNomVal,
        estado_visita: 'Cerrado',
        observacion: feedback || 'Cierre auditado y aprobado.',
        puntos_otorgados: pts,
        evidencias_url: '',
        creado_por: u.email,
        fecha_registro: ahoraAprob
      });
    });
    appendLote_('Asignaciones', filasAsigAprob);

    // 4. Cierre del ticket
    const ptsTotalAprob = Math.round(Number((pts * tecIds.length) || 0) * 100) / 100;
    update_('Tickets', ticket._row, {
      estado: 'Cerrado',
      puntos_otorgados: ptsTotalAprob,
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    });

    const detalleAprob = 'Puntos por técnico: ' + pts + (pts !== ptsOficial ? (' (baremo oficial: ' + ptsOficial + ')') : '') + (feedback ? ' | ' + feedback : '');
    audit_(u, 'Tickets', ticket.ticket_id, 'CIERRE_AUDITADO', 'estado', ticket.estado, 'Cerrado', detalleAprob);
    sincronizarCacheTicketsMutacion_(false);
    try { if (typeof sincronizarLedgerBonificacionTicket_ === 'function') sincronizarLedgerBonificacionTicket_(ticket.ticket_id); } catch (_) {}
    return { ok: true, puntosPorTecnico: pts };
  });
}

// 2.3 El auditor / jefe rechaza la auditoría:
// - Caso DOCUMENTAL (falta de evidencias o soporte incompleto):
//   El ticket pasa a estado REVISOR_SOPORTE. La actividad técnica sí se ejecutó en campo.
//   No requiere reprogramación técnica. Soporte complementa fotos/datos y reenvía a auditoría.
// - Caso ACTIVIDAD INCOMPLETA EN TERRENO:
//   El ticket pasa a estado PENDIENTE_REPROGRAMACION.
//   Se congela/preserva el intento previo en Asignaciones con la fecha, técnico asignado y motivo.
//   Al reprogramar, se genera un NUEVO registro de asignación sin sobreescribir ni borrar los anteriores.
function rechazarTicketJefe(ticketId, motivo, evidenciasUrl, tipoRechazo, archivos) {
  const u = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
  const ticketPre = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
  if (!ticketPre) throw new Error('Ticket no encontrado: ' + ticketId);
  if (String(ticketPre.estado || '').trim().toUpperCase() !== 'AUDITAR') {
    throw new Error('Solo se pueden rechazar tickets en estado Auditar. Estado actual: ' + ticketPre.estado);
  }

  const tipo = String(tipoRechazo || '').toUpperCase().trim();
  const esDocumental = (tipo === 'DOCUMENTAL' || tipo === 'EVIDENCIAS' || tipo === 'FALTA_EVIDENCIA' || tipo === 'REVISOR_SOPORTE');
  const estadoDestino = esDocumental ? 'REVISOR_SOPORTE' : 'PENDIENTE_REPROGRAMACION';
  validarTransicion(ticketPre.estado, estadoDestino, u.rol);

  // Subida opcional de archivos de soporte del rechazo fuera del lock global
  let urlsGuardadas = [];
  let urlsArchivos = '';
  if (Array.isArray(archivos) && archivos.length > 0) {
    urlsGuardadas = guardarEvidencias_(archivos, ticketPre.ticket_id);
    if (urlsGuardadas && urlsGuardadas.length) {
      urlsArchivos = urlsGuardadas.join('\n');
    }
  }

  try {
    return conLock_(() => {
      const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
      if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
      if (String(ticket.estado || '').trim().toUpperCase() !== 'AUDITAR') {
        throw new Error('Solo se pueden rechazar tickets en estado Auditar. Estado actual: ' + ticket.estado);
      }
      validarTransicion(ticket.estado, estadoDestino, u.rol);

      // Preservar la cuadrilla completa asignada para que quede registro histórico inmutable
      const tidTargetRech = String(ticket.ticket_id || '').trim();
      const asigs = (tableCachedO1_('Asignaciones', 120) || []).filter(x => String(x.ticket_id || '').trim() === tidTargetRech);
      const cuadRech = resolverCuadrillaCompletaTicket_(ticket, asigs);
      const tecId = cuadRech.idStr || String(ticket.tecnico_id || '').trim();
      const tecNom = cuadRech.nombreStr || String(ticket.tecnico_nombre || ticket.tecnico_asignado || '').trim();

      const evento = esDocumental ? 'RECHAZO_DOCUMENTAL' : 'RECHAZO_ACTIVIDAD_INCOMPLETA';
      const prefijoObs = esDocumental
        ? '[RECHAZO DOCUMENTAL / FALTA EVIDENCIA - DEVOLUCIÓN A SOPORTE]: '
        : '[ACTIVIDAD INCOMPLETA EN TERRENO - REQUIERE REPROGRAMACIÓN]: ';
      const obsFinal = prefijoObs + (motivo || 'Auditoría no aprobada.');

      // Actualizar estado del ticket sin mezclar los adjuntos de rechazo del auditor con las fotos de campo del técnico
      update_('Tickets', ticket._row, {
        estado: estadoDestino,
        actualizado_por: u.email,
        fecha_actualizacion: new Date()
      });

      // Registrar evento inmutable en Asignaciones congelando el intento previo
      const fechaHoy = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
      append_('Asignaciones', {
        asignacion_id: Utilities.getUuid(),
        ticket_id: ticket.ticket_id,
        evento: evento,
        fecha_programada: fechaHoy,
        hora_programada: '',
        tecnico_id: tecId,
        tecnico_nombre: tecNom,
        estado_visita: estadoDestino,
        observacion: obsFinal,
        puntos_otorgados: 0,
        evidencias_url: [evidenciasUrl, urlsArchivos].filter(Boolean).join('\n'),
        creado_por: u.email,
        fecha_registro: new Date()
      });

      audit_(u, 'Tickets', ticket.ticket_id, evento, 'estado', ticket.estado, estadoDestino, obsFinal);
      sincronizarCacheTicketsMutacion_(true);
      return { ok: true, tipoRechazo: esDocumental ? 'DOCUMENTAL' : 'TERRENO', estado: estadoDestino };
    });
  } catch (errRech) {
    if (urlsGuardadas && urlsGuardadas.length && typeof eliminarEvidenciasDrive_ === 'function') eliminarEvidenciasDrive_(urlsGuardadas);
    throw errRech;
  }
}

// 2.4 Subsanación documental por parte de Soporte tras rechazo de evidencias:
// Permite cargar fotos y notas aclaratorias para reenviar directamente a Auditoría sin alterar visitas a campo.
function subsanarEvidenciasTicket(ticketId, datos) {
  const u = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']);
  const ticketPre = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
  if (!ticketPre) throw new Error('Ticket no encontrado: ' + ticketId);
  const estSubPreU = String(ticketPre.estado || '').trim().toUpperCase();
  if (['CERRADO', 'CANCELADO'].includes(estSubPreU)) throw new Error('El ticket no puede ser subsanado en su estado actual.');
  if (u.rol !== 'ADMIN' && !['REVISOR_SOPORTE', 'DEBUILT_PENDIENTE'].includes(estSubPreU)) {
    throw new Error('Solo se pueden subsanar evidencias de tickets en estado REVISOR_SOPORTE o DEBUILT_PENDIENTE. Estado actual: ' + ticketPre.estado);
  }
  validarTransicion(ticketPre.estado, 'Auditar', u.rol);

  const d = (datos && typeof datos === 'object') ? datos : { notas: String(datos || '') };
  let nuevasUrls = [];
  let subidasDrive = [];
  const urlsDirectas = [];
  if (typeof d.evidenciasUrl === 'string' && d.evidenciasUrl.trim()) {
    const lineasUrl = d.evidenciasUrl.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    for (let i = 0; i < lineasUrl.length; i++) {
      if (!/^https:\/\//i.test(lineasUrl[i])) {
        throw new Error('La URL de evidencia debe iniciar con https://.');
      }
      urlsDirectas.push(lineasUrl[i]);
    }
  }
  if (Array.isArray(d.evidencias) && d.evidencias.length) {
    subidasDrive = guardarEvidencias_(d.evidencias, ticketPre.ticket_id);
  }
  nuevasUrls = subidasDrive.concat(urlsDirectas);

  try {
    return conLock_(() => {
      const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
      if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
      const estSubU = String(ticket.estado || '').trim().toUpperCase();
      if (['CERRADO', 'CANCELADO'].includes(estSubU)) throw new Error('El ticket no puede ser subsanado en su estado actual.');
      if (u.rol !== 'ADMIN' && !['REVISOR_SOPORTE', 'DEBUILT_PENDIENTE'].includes(estSubU)) {
        throw new Error('Solo se pueden subsanar evidencias de tickets en estado REVISOR_SOPORTE o DEBUILT_PENDIENTE. Estado actual: ' + ticket.estado);
      }
      validarTransicion(ticket.estado, 'Auditar', u.rol);

      const prevEv = String(ticket.evidencias_url || '').trim();
      const evNuevasStr = nuevasUrls.join('\n');
      const evActualizadas = (prevEv && evNuevasStr) ? (prevEv + '\n' + evNuevasStr) : (evNuevasStr || prevEv);

      update_('Tickets', ticket._row, {
        estado: 'Auditar',
        evidencias_url: evActualizadas,
        actualizado_por: u.email,
        fecha_actualizacion: new Date()
      });

      const tidTargetSubs = String(ticket.ticket_id || '').trim();
      const asigs = (tableCachedO1_('Asignaciones', 120) || []).filter(x => String(x.ticket_id || '').trim() === tidTargetSubs);
      const cuadSubs = resolverCuadrillaCompletaTicket_(ticket, asigs);
      const tecId = cuadSubs.idStr || String(ticket.tecnico_id || '').trim();
      const tecNom = cuadSubs.nombreStr || String(ticket.tecnico_nombre || ticket.tecnico_asignado || '').trim();

      const obsSub = '[SUBSANACIÓN DOCUMENTAL SOPORTE]: ' + (d.notas || 'Evidencias completadas y reenviadas a auditoría.');
      const fechaHoy = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
      append_('Asignaciones', {
        asignacion_id: Utilities.getUuid(),
        ticket_id: ticket.ticket_id,
        evento: 'SUBSANACION_EVIDENCIAS',
        fecha_programada: fechaHoy,
        hora_programada: '',
        tecnico_id: tecId,
        tecnico_nombre: tecNom,
        estado_visita: 'Auditar',
        observacion: obsSub,
        puntos_otorgados: 0,
        evidencias_url: evNuevasStr,
        creado_por: u.email,
        fecha_registro: new Date()
      });

      audit_(u, 'Tickets', ticket.ticket_id, 'SUBSANACION_EVIDENCIAS', 'estado', ticket.estado, 'Auditar', obsSub);
      sincronizarCacheTicketsMutacion_(true);
      return { ok: true };
    });
  } catch (errSubs) {
    if (subidasDrive && subidasDrive.length && typeof eliminarEvidenciasDrive_ === 'function') eliminarEvidenciasDrive_(subidasDrive);
    throw errSubs;
  }
}

// ===== BLOQUE B3 — Administración =====

// 3.1 Cambio de estado libre restringido a ADMIN, con motivo obligatorio y WORKFLOW.
function cambiarEstadoTicketAdmin(ticketId, nuevoEstado, motivo) {
  return conLock_(() => {
    const u = permitir_(['ADMIN']);
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    const motivoTxt = String(motivo || '').trim();
    if (!motivoTxt) throw new Error('El motivo del cambio de estado es obligatorio por auditoría.');
    const rawEst = String(nuevoEstado || '').trim();
    if (!rawEst) throw new Error('El nuevo estado es obligatorio.');
    const keyMatch = (typeof WORKFLOW === 'object' && WORKFLOW)
      ? Object.keys(WORKFLOW).find(k => k.toUpperCase() === rawEst.toUpperCase())
      : null;
    if (!keyMatch) throw new Error('Estado destino no válido: ' + rawEst);
    const estadoCanon = keyMatch;
    validarTransicion(ticket.estado, estadoCanon, 'ADMIN');

    const estPrevU = String(ticket.estado || '').trim().toUpperCase();
    const estNewU = estadoCanon.toUpperCase();
    if (estPrevU !== 'CERRADO' && estNewU === 'CERRADO') {
      throw new Error('Para cerrar un ticket debe usar el flujo oficial de Aprobación o Cierre.');
    }
    const cambiosEst = {
      estado: estadoCanon,
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    };
    if (estNewU === 'CANCELADO') {
      cambiosEst.puntos_otorgados = 0;
    } else if (estPrevU === 'CANCELADO' && estNewU !== 'CANCELADO') {
      const esIntRec = String(ticket.tipo_ticket || '').trim().toUpperCase() === 'INTERNO';
      const ticketParaRec = Object.assign({}, ticket, { estado: estadoCanon });
      cambiosEst.puntos_otorgados = recalcularPuntosEdicionTicket_(ticketParaRec, null, ticket.tipo_entidad, ticket.entidad_id, esIntRec);
    }
    update_('Tickets', ticket._row, cambiosEst);
    if (estNewU === 'CANCELADO' || (estPrevU === 'CERRADO' && estNewU !== 'CERRADO')) {
      try { sincronizarPuntosCierreAsignaciones_(ticket.ticket_id, 0); } catch (_) {}
    }

    append_('Asignaciones', {
      asignacion_id: Utilities.getUuid(),
      ticket_id: ticket.ticket_id,
      evento: 'CAMBIO_ESTADO_ADMIN',
      fecha_programada: '',
      hora_programada: '',
      tecnico_id: '',
      tecnico_nombre: '',
      estado_visita: estadoCanon,
      observacion: motivoTxt,
      puntos_otorgados: 0,
      evidencias_url: '',
      creado_por: u.email,
      fecha_registro: new Date()
    });

    audit_(u, 'Tickets', ticket.ticket_id, 'CAMBIO_ESTADO_ADMIN', 'estado', ticket.estado, estadoCanon, motivoTxt);
    sincronizarCacheTicketsMutacion_(false);
    try {
      if ((estPrevU === 'CERRADO' || estNewU === 'CERRADO') && typeof sincronizarLedgerBonificacionTicket_ === 'function') {
        sincronizarLedgerBonificacionTicket_(ticket.ticket_id);
      }
    } catch (_) {}
    return { ok: true, estado: estadoCanon };
  });
}

/**
 * Actualiza la prioridad de un lote de tickets en una sola transacción atómica bajo LockService.
 * Reemplaza llamadas secuenciales lentas desde el Dashboard (M-01).
 */
function actualizarPrioridadTicketsLote(ticketIds, nuevaPrioridad, motivo) {
  return conLock_(() => {
    const u = permitir_(['ADMIN']);
    if (!Array.isArray(ticketIds) || !ticketIds.length) throw new Error('No se especificaron tickets para actualizar.');
    const idsUniq = Array.from(new Set(ticketIds.map(x => String(x == null ? '' : x).trim()).filter(Boolean)));
    if (!idsUniq.length) throw new Error('No se especificaron tickets válidos para actualizar.');
    const normP = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const prioValida = ['Crítica', 'Alta', 'Media', 'Baja'].find(p => normP(p) === normP(nuevaPrioridad));
    if (!prioValida) throw new Error('Prioridad no válida: ' + nuevaPrioridad);

    const mapaTickets = {};
    if (idsUniq.length <= 10) {
      idsUniq.forEach(key => {
        const found = leerFilaPorIdO1_('Tickets', 'ticket_id', key);
        if (found) mapaTickets[key] = found;
      });
    } else {
      limpiarMemRowsCache_('Tickets', false, true);
      const todosTickets = rows_('Tickets') || [];
      todosTickets.forEach(t => { mapaTickets[String(t.ticket_id).trim()] = t; });
    }

    const ahora = new Date();
    const motivoAudit = String(motivo || '').trim() || 'Cambio masivo de prioridad desde Dashboard';
    const lotesUpd = [];
    const lotesAudit = [];

    idsUniq.forEach(idKey => {
      const t = mapaTickets[idKey];
      if (t && String(t.prioridad) !== prioValida) {
        lotesUpd.push({
          row: t._row,
          pkField: 'ticket_id',
          pkValue: t.ticket_id,
          updates: {
            prioridad: prioValida,
            actualizado_por: u.email,
            fecha_actualizacion: ahora
          }
        });
        lotesAudit.push({
          cambio_id: Utilities.getUuid(),
          fecha: ahora,
          usuario_email: u.email,
          entidad: 'Tickets',
          entidad_id: t.ticket_id,
          accion: 'CAMBIO_PRIORIDAD_LOTE',
          campo: 'prioridad',
          valor_anterior: t.prioridad,
          valor_nuevo: prioValida,
          detalle: motivoAudit
        });
      }
    });

    if (lotesUpd.length > 0) {
      if (typeof actualizarFilasEnBloqueO1_ === 'function') {
        actualizarFilasEnBloqueO1_('Tickets', lotesUpd);
      } else {
        lotesUpd.forEach(item => update_('Tickets', item.row, item.updates));
      }
      if (lotesAudit.length) appendLote_('Registro_Cambios', lotesAudit);
      limpiarMemRowsCache_('Tickets', false, true);
      sincronizarCacheTicketsMutacion_(true);
    }

    return { ok: true, actualizados: lotesUpd.length, prioridad: prioValida };
  });
}

// =========================================================================
// ARCHIVADO TRANSACCIONAL AUTOMÁTICO (HOT vs COLD STORAGE)
// =========================================================================

/**
 * Ejecuta el archivado atómico de tickets cerrados o cancelados con más de 90 días de antigüedad.
 * Transfiere en bloque: Tickets -> Tickets_Historico, Asignaciones -> Asignaciones_Historico, Registro_Cambios -> Registro_Cambios_Historico.
 * 
 * Regla Inmutable: NUNCA se archivan tickets vivos (Creado, Programado, Pendiente, Auditar, PENDIENTE_REPROGRAMACION, etc.).
 * @param {Object} opts { diasAntiguedad: 90, soloSimular: false }
 */
function archivarTicketsHistoricos(opts = {}) {
  return conLock_(() => {
    const u = permitir_(['ADMIN']);
    return ejecutarArchivadoTrimestral_interno_(opts, u);
  });
}

function ejecutarArchivadoTrimestral_() {
  return conLock_(() => {
    const u = { email: 'SISTEMA_CRON_MENSUAL', rol: 'ADMIN' };
    return ejecutarArchivadoTrimestral_interno_({ diasAntiguedad: 90, soloSimular: false }, u);
  });
}

function ejecutarArchivadoTrimestral_interno_(opts, u) {
  const diasLimite = Math.max(30, Number(opts.diasAntiguedad) || 90);
  const soloSimular = !!opts.soloSimular;
  const hoyMs = new Date().getTime();
  const msPorDia = 86400000;
  const ESTADOS_ARCHIVABLES = ['CERRADO', 'CANCELADO'];

  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const shTickets = ss.getSheetByName('Tickets');
  if (!shTickets) throw new Error('No existe la hoja Tickets.');

  // Asegurar hojas históricas
  const shTicketsHist = ss.getSheetByName('Tickets_Historico') || ss.insertSheet('Tickets_Historico');
  const shAsigHist = ss.getSheetByName('Asignaciones_Historico') || ss.insertSheet('Asignaciones_Historico');
  const shCambiosHist = ss.getSheetByName('Registro_Cambios_Historico') || ss.insertSheet('Registro_Cambios_Historico');

  limpiarMemRowsCache_('Tickets', false, true);
  limpiarMemRowsCache_('Asignaciones', false, true);
  limpiarMemRowsCache_('Registro_Cambios', false, true);
  limpiarMemRowsCache_('Notificaciones_Log', false, true);

  const tickets = rows_('Tickets') || [];
  const ticketsCandidatos = [];
  const idsCandidatos = new Set();

  tickets.forEach(t => {
    const est = String(t.estado || '').trim().toUpperCase();
    if (!ESTADOS_ARCHIVABLES.includes(est)) return; // Tickets vivos intocables

    const tsRef = parsearFechaTsSafe_(t.fecha_actualizacion || t.fecha_creacion);
    if (!tsRef) return;

    const diffDias = (hoyMs - tsRef) / msPorDia;
    if (diffDias >= diasLimite) {
      ticketsCandidatos.push(t);
      idsCandidatos.add(String(t.ticket_id).trim());
    }
  });

  // Buscar hijas en Asignaciones y Registro_Cambios (Tickets archivados + logs de Flota > diasLimite)
  const asigs = rows_('Asignaciones') || [];
  const asigsCandidatas = idsCandidatos.size > 0
    ? asigs.filter(a => idsCandidatos.has(String(a.ticket_id || '').trim()))
    : [];

  const ENTIDADES_FLOTA_LOG_ = ['CONTROL_KILOMETRAJE', 'CONTROL_COMBUSTIBLE'];
  const cambios = rows_('Registro_Cambios') || [];
  let cambiosFlotaCount = 0;
  const cambiosCandidatos = [];
  cambios.forEach(c => {
    const entU = String(c.entidad || '').trim().toUpperCase();
    if (entU === 'TICKETS' && idsCandidatos.has(String(c.entidad_id || '').trim())) {
      cambiosCandidatos.push(c);
      return;
    }
    if (ENTIDADES_FLOTA_LOG_.includes(entU)) {
      const tsLog = parsearFechaTsSafe_(c.fecha);
      if (tsLog && ((hoyMs - tsLog) / msPorDia) >= diasLimite) {
        cambiosCandidatos.push(c);
        cambiosFlotaCount++;
      }
    }
  });

  // Purga de Notificaciones_Log > 60 días
  const diasLimiteNotif = 60;
  const notifsLog = rows_('Notificaciones_Log') || [];
  const notifsPurgar = notifsLog.filter(n => {
    const tsNotif = parsearFechaTsSafe_(n.fecha_registro);
    return !!(tsNotif && ((hoyMs - tsNotif) / msPorDia) >= diasLimiteNotif);
  });

  if (soloSimular) {
    return serializarParaCliente_({
      ok: true,
      simulacion: true,
      diasLimite,
      ticketsCandidatos: ticketsCandidatos.length,
      cambiosFlotaCandidatos: cambiosFlotaCount,
      notifsLogPurgar: notifsPurgar.length,
      ejemplos: ticketsCandidatos.slice(0, 5).map(t => ({ id: t.ticket_id, estado: t.estado, f: t.fecha_actualizacion }))
    });
  }

  if (ticketsCandidatos.length === 0 && cambiosCandidatos.length === 0 && notifsPurgar.length === 0) {
    return {
      ok: true,
      ticketsArchivados: 0,
      asignacionesArchivadas: 0,
      cambiosArchivados: 0,
      cambiosFlotaArchivados: 0,
      notifsLogPurgadas: 0
    };
  }

  // 1. Escribir en lotes a las hojas históricas (alineado a encabezados reales y deduplicado por PK)
  const volcarLote_ = (shDestino, nombreHoja, items, pkCol) => {
    if (!items.length) return;
    let cols = HEADERS[nombreHoja] || Object.keys(items[0]).filter(k => !k.startsWith('_'));
    const ultRowDest = shDestino.getLastRow();
    const existentes = new Set();
    if (ultRowDest === 0) {
      shDestino.appendRow(cols);
      try { shDestino.setFrozenRows(1); } catch (_) {}
    } else {
      const ultColDest = Math.max(1, typeof shDestino.getLastColumn === 'function' ? shDestino.getLastColumn() : cols.length);
      const hdrsReales = shDestino.getRange(1, 1, 1, ultColDest).getValues()[0].map(h => String(h || '').trim()).filter(Boolean);
      if (hdrsReales.length) cols = hdrsReales;
      if (pkCol && ultRowDest > 1) {
        const pkIdx = cols.indexOf(pkCol);
        if (pkIdx >= 0) {
          const valsPk = shDestino.getRange(2, pkIdx + 1, ultRowDest - 1, 1).getValues();
          for (let i = 0; i < valsPk.length; i++) {
            const vPk = String(valsPk[i][0] || '').trim();
            if (vPk) existentes.add(vPk);
          }
        }
      }
    }
    const itemsNuevos = pkCol
      ? items.filter(it => {
          const vPk = String(it[pkCol] || '').trim();
          if (!vPk) return true;
          if (existentes.has(vPk)) return false;
          existentes.add(vPk);
          return true;
        })
      : items;
    if (!itemsNuevos.length) return;
    const matriz = itemsNuevos.map(item => cols.map(c => {
      const val = item[c] !== undefined ? item[c] : '';
      return typeof sanitizarCeldaSheet_ === 'function' ? sanitizarCeldaSheet_(val) : val;
    }));
    shDestino.getRange(shDestino.getLastRow() + 1, 1, matriz.length, cols.length).setValues(matriz);
  };

  volcarLote_(shTicketsHist, 'Tickets_Historico', ticketsCandidatos, 'ticket_id');
  volcarLote_(shAsigHist, 'Asignaciones_Historico', asigsCandidatas, 'asignacion_id');
  volcarLote_(shCambiosHist, 'Registro_Cambios_Historico', cambiosCandidatos, 'cambio_id');

  // 2. Eliminar filas de las hojas activas agrupando rangos contiguos en orden descendente
  const eliminarFilasDesc_ = (shActiva, itemsEliminar) => {
    const filasDesc = itemsEliminar.map(x => x._row).filter(r => typeof r === 'number' && r >= 2).sort((a, b) => b - a);
    if (!filasDesc.length) return;

    const totalDataRows = Math.max(0, (typeof shActiva.getLastRow === 'function' ? shActiva.getLastRow() : 1) - 1);
    if (totalDataRows > 0 && filasDesc.length >= totalDataRows && typeof shActiva.getLastColumn === 'function') {
      const ultCol = Math.max(1, shActiva.getLastColumn());
      shActiva.getRange(2, 1, 1, ultCol).clearContent();
      if (totalDataRows > 1) {
        const restCount = totalDataRows - 1;
        if (restCount > 1 && typeof shActiva.deleteRows === 'function') {
          shActiva.deleteRows(3, restCount);
        } else {
          for (let r = totalDataRows + 1; r >= 3; r--) {
            shActiva.deleteRow(r);
          }
        }
      }
      return;
    }

    const bloques = [];
    let blkEnd = filasDesc[0];
    let blkStart = filasDesc[0];
    for (let i = 1; i < filasDesc.length; i++) {
      const r = filasDesc[i];
      if (r === blkStart - 1) {
        blkStart = r;
      } else {
        bloques.push({ start: blkStart, count: (blkEnd - blkStart) + 1 });
        blkEnd = r;
        blkStart = r;
      }
    }
    bloques.push({ start: blkStart, count: (blkEnd - blkStart) + 1 });
    if (bloques.length > 15 && typeof shActiva.getLastColumn === 'function') {
      const ultColComp = Math.max(1, shActiva.getLastColumn());
      const rowsDelSet = new Set(filasDesc);
      const allDataComp = shActiva.getRange(2, 1, totalDataRows, ultColComp).getValues();
      const keptComp = [];
      for (let i = 0; i < allDataComp.length; i++) {
        if (!rowsDelSet.has(i + 2)) keptComp.push(allDataComp[i]);
      }
      if (keptComp.length > 0) {
        shActiva.getRange(2, 1, keptComp.length, ultColComp).setValues(keptComp);
      }
      const delStartRow = 2 + keptComp.length;
      const delCount = totalDataRows - keptComp.length;
      if (delCount > 0) {
        if (keptComp.length === 0) {
          shActiva.getRange(2, 1, 1, ultColComp).clearContent();
          if (delCount > 1) {
            if (typeof shActiva.deleteRows === 'function') shActiva.deleteRows(3, delCount - 1);
            else for (let r = totalDataRows + 1; r >= 3; r--) shActiva.deleteRow(r);
          }
        } else if (delCount > 1 && typeof shActiva.deleteRows === 'function') {
          shActiva.deleteRows(delStartRow, delCount);
        } else {
          for (let r = totalDataRows + 1; r >= delStartRow; r--) shActiva.deleteRow(r);
        }
      }
      return;
    }
    bloques.forEach(blk => {
      if (blk.count > 1 && typeof shActiva.deleteRows === 'function') {
        shActiva.deleteRows(blk.start, blk.count);
      } else {
        for (let r = blk.start + blk.count - 1; r >= blk.start; r--) {
          shActiva.deleteRow(r);
        }
      }
    });
  };

  // Preservar consecutivos máximos antes de purgar Tickets hacia histórico frío
  try {
    const propsSeqArch = PropertiesService.getScriptProperties();
    ['OR-', 'INT-'].forEach(pref => {
      const rxPref = new RegExp('^' + pref.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '(\\d+)$', 'i');
      let maxPref = Number(propsSeqArch.getProperty('SEQ_MAX_Tickets_' + pref) || 0) || 0;
      for (let i = 0; i < tickets.length; i++) {
        const mPref = String(tickets[i].ticket_id || '').trim().match(rxPref);
        if (mPref) {
          const nP = parseInt(mPref[1], 10);
          if (Number.isFinite(nP) && nP > maxPref) maxPref = nP;
        }
      }
      if (maxPref > 0) propsSeqArch.setProperty('SEQ_MAX_Tickets_' + pref, String(maxPref));
    });
  } catch (_) {}

  eliminarFilasDesc_(shTickets, ticketsCandidatos);
  const shAsig = ss.getSheetByName('Asignaciones');
  if (shAsig && asigsCandidatas.length) eliminarFilasDesc_(shAsig, asigsCandidatas);
  const shCambios = ss.getSheetByName('Registro_Cambios');
  if (shCambios && cambiosCandidatos.length) eliminarFilasDesc_(shCambios, cambiosCandidatos);
  const shNotifLog = ss.getSheetByName('Notificaciones_Log');
  if (shNotifLog && notifsPurgar.length) eliminarFilasDesc_(shNotifLog, notifsPurgar);

  // 3. Registrar auditoría en Notificaciones_Log
  try {
    append_('Notificaciones_Log', {
      notif_id: 'ARCHIVADO_' + Date.now(),
      tipo: 'ARCHIVADO_HISTORICO',
      clave: 'TRIMESTRAL',
      ticket_id: 'LOTE_' + ticketsCandidatos.length,
      destinatarios: u.email,
      estado: 'COMPLETADO',
      detalle: `Archivados: ${ticketsCandidatos.length} tickets, ${asigsCandidatas.length} asignaciones, ${cambiosCandidatos.length} cambios (flota=${cambiosFlotaCount}, > ${diasLimite}d); purgados ${notifsPurgar.length} logs de notificaciones (> ${diasLimiteNotif}d).`,
      fecha_registro: new Date()
    });
  } catch (_) {}

  SpreadsheetApp.flush();
  limpiarMemRowsCache_('Tickets', false, true);
  limpiarMemRowsCache_('Asignaciones', false, true);
  limpiarMemRowsCache_('Registro_Cambios', false, true);
  limpiarMemRowsCache_('Notificaciones_Log', false, true);
  limpiarMemRowsCache_('Tickets_Historico', false, true);
  limpiarMemRowsCache_('Asignaciones_Historico', false, true);
  limpiarMemRowsCache_('Registro_Cambios_Historico', false, true);
  invalidarPuntajesTecnicos_();
  invalidarCacheProgramacion_();
  if (typeof invalidarVersionBonificaciones_ === 'function') invalidarVersionBonificaciones_(false);
  invalidarVersionEstado_();
  return {
    ok: true,
    ticketsArchivados: ticketsCandidatos.length,
    asignacionesArchivadas: asigsCandidatas.length,
    cambiosArchivados: cambiosCandidatos.length,
    cambiosFlotaArchivados: cambiosFlotaCount,
    notifsLogPurgadas: notifsPurgar.length
  };
}

// =========================================================================
// CIERRE AUTOMÁTICO DE JORNADA A LAS 7:00 PM (PENDIENTE_REPROGRAMACION)
// =========================================================================

function normalizarFechaCierre7PM_(rawVal, tz) {
  if (!rawVal) return '';
  if (typeof sanearFechaProgramadaBackend_ === 'function') {
    const s = sanearFechaProgramadaBackend_(rawVal);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  }
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    if (rawVal.getFullYear() <= 1900) return '';
    return Utilities.formatDate(rawVal, tz || 'America/Bogota', 'yyyy-MM-dd');
  }
  const str = String(rawVal || '').trim();
  const mIso = str.match(/(\d{4}-\d{2}-\d{2})/);
  if (mIso) return mIso[1];
  const mDmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (mDmy) {
    return mDmy[3] + '-' + mDmy[2].padStart(2, '0') + '-' + mDmy[1].padStart(2, '0');
  }
  return '';
}

/**
 * Evalúa las órdenes en estado 'Programado' cuya fecha sea hoy o anterior (o estrictamente
 * días anteriores si opts.soloAnteriores === true) y no hayan sido atendidas en campo.
 * Pasa a 'PENDIENTE_REPROGRAMACION' para que Programación las reagende.
 */
function construirMapaUltimaFechaProg7PM_(asignaciones, tz) {
  const mapaAsig = {};
  const mapaAsigTs = {};
  const list = asignaciones || [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a || !a.ticket_id) continue;
    const ev7pm = String(a.evento || '').trim().toUpperCase();
    if (!['PROGRAMADO', 'REPROGRAMADO'].includes(ev7pm)) continue;
    const fValida = normalizarFechaCierre7PM_(a.fecha_programada, tz);
    if (!fValida) continue; // Ignorar eventos sin fecha programada válida
    const tid = String(a.ticket_id).trim();
    const tsA = parsearFechaTsSafe_(a.fecha_registro);
    const mismoLote7 = mapaAsig[tid] &&
      Math.abs(tsA - mapaAsigTs[tid]) <= 2000 &&
      ev7pm === String(mapaAsig[tid].evento || '').trim().toUpperCase() &&
      fValida === mapaAsig[tid]._fProgNorm;
    if (mapaAsigTs[tid] === undefined || (!mismoLote7 && tsA >= mapaAsigTs[tid])) {
      mapaAsigTs[tid] = tsA;
      mapaAsig[tid] = Object.assign({}, a, {
        _fProgNorm: fValida,
        _tecIds: a.tecnico_id ? [String(a.tecnico_id).trim()] : [],
        _tecNoms: a.tecnico_nombre ? [String(a.tecnico_nombre).trim()] : []
      });
    } else if (mismoLote7) {
      const idT = String(a.tecnico_id || '').trim();
      const nomT = String(a.tecnico_nombre || '').trim();
      if (idT && !mapaAsig[tid]._tecIds.includes(idT)) mapaAsig[tid]._tecIds.push(idT);
      if (nomT && !mapaAsig[tid]._tecNoms.includes(nomT)) mapaAsig[tid]._tecNoms.push(nomT);
    }
  }
  Object.keys(mapaAsig).forEach(tid => {
    mapaAsig[tid].tecnico_id = mapaAsig[tid]._tecIds.join(', ');
    mapaAsig[tid].tecnico_nombre = mapaAsig[tid]._tecNoms.join(', ');
  });
  return mapaAsig;
}

function ejecutarCierreJornada7PM_(opts) {
  const soloAnteriores = !!(opts && opts.soloAnteriores === true);
  return conLock_(() => {
    const tz = 'America/Bogota';
    const hoyStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    const uSistema = {
      email: soloAnteriores ? 'SISTEMA_RESCATE_AUTO' : 'SISTEMA_7PM_AUTO',
      rol: 'ADMIN'
    };

    limpiarMemRowsCache_('Tickets', false, true);
    limpiarMemRowsCache_('Asignaciones', false, true);
    const tickets = tableCachedO1_('Tickets', 120) || [];
    const asignaciones = tableCachedO1_('Asignaciones', 120) || [];
    const mapaAsig = construirMapaUltimaFechaProg7PM_(asignaciones, tz);

    let reasignados = 0;
    const ticketsProcesados = [];
    const ahora = new Date();
    const obsAuto = soloAnteriores
      ? 'Rescate automático de jornada vencida: Orden programada de fecha anterior no culminada en campo. Retornada automáticamente a Programación.'
      : 'Cierre de jornada 7:00 PM: Orden no culminada en campo en la fecha prevista. Retornada automáticamente a Programación.';
    const detalleAudit = soloAnteriores
      ? 'Rescate automático de orden vencida (día anterior) hacia PENDIENTE_REPROGRAMACION'
      : 'Cierre automático fin de turno 7:00 PM';

    const lotesUpdTickets7pm = [];
    const filasAsig7pm = [];
    const filasAudit7pm = [];
    const filasNotif7pm = [];
    const tsBase7pm = Date.now();

    tickets.forEach(t => {
      if (!t || String(t.estado || '').trim() !== 'Programado') return;

      const tid = String(t.ticket_id || '').trim();
      const asig = mapaAsig[tid] || {};
      const fProg = asig._fProgNorm || normalizarFechaCierre7PM_(t.fecha_programada, tz);
      if (!fProg || !/^\d{4}-\d{2}-\d{2}$/.test(fProg)) return;

      const estaVencida = soloAnteriores ? (fProg < hoyStr) : (fProg <= hoyStr);
      if (estaVencida) {
        lotesUpdTickets7pm.push({
          row: t._row,
          pkField: 'ticket_id',
          pkValue: tid,
          updates: {
            estado: 'PENDIENTE_REPROGRAMACION',
            actualizado_por: uSistema.email,
            fecha_actualizacion: ahora
          }
        });

        filasAsig7pm.push({
          asignacion_id: 'ASIG-' + tsBase7pm + '-' + Math.floor(Math.random() * 1000) + '-' + reasignados,
          ticket_id: t.ticket_id,
          evento: 'CIERRE_JORNADA_7PM',
          fecha_programada: fProg,
          hora_programada: '19:00',
          tecnico_id: asig.tecnico_id || '',
          tecnico_nombre: asig.tecnico_nombre || '',
          estado_visita: 'PENDIENTE_REPROGRAMACION',
          observacion: obsAuto,
          puntos_otorgados: 0,
          evidencias_url: '',
          creado_por: uSistema.email,
          fecha_registro: ahora
        });

        filasAudit7pm.push({
          cambio_id: Utilities.getUuid(),
          fecha: ahora,
          usuario_email: uSistema.email,
          entidad: 'Tickets',
          entidad_id: t.ticket_id,
          accion: 'CIERRE_JORNADA_7PM',
          campo: 'estado',
          valor_anterior: 'Programado',
          valor_nuevo: 'PENDIENTE_REPROGRAMACION',
          detalle: detalleAudit
        });

        filasNotif7pm.push({
          notif_id: 'NOTIF_7PM_' + t.ticket_id + '_' + tsBase7pm,
          tipo: 'ALERTA_REPROGRAMACION_7PM',
          clave: 'REPROG_AUTO_' + fProg,
          ticket_id: t.ticket_id,
          destinatarios: 'PROGRAMACION,ADMIN,JEFE_SOPORTE,JEFE_NOC',
          estado: 'REGISTRADO_IN_APP',
          detalle: `Ticket ${t.ticket_id} (${fProg}) no culminado por ${asig.tecnico_nombre || 'cuadrilla'}. Retornado a reprogramación.`,
          fecha_registro: ahora
        });

        reasignados++;
        ticketsProcesados.push(t.ticket_id);
      }
    });

    if (lotesUpdTickets7pm.length) {
      if (typeof actualizarFilasEnBloqueO1_ === 'function') {
        actualizarFilasEnBloqueO1_('Tickets', lotesUpdTickets7pm);
      } else {
        lotesUpdTickets7pm.forEach(it => update_('Tickets', it.row, it.updates));
      }
    }
    if (filasAsig7pm.length) appendLote_('Asignaciones', filasAsig7pm);
    if (filasAudit7pm.length) appendLote_('Registro_Cambios', filasAudit7pm);
    if (filasNotif7pm.length) { try { appendLote_('Notificaciones_Log', filasNotif7pm); } catch (_) {} }

    if (reasignados > 0) {
      limpiarMemRowsCache_('Tickets', false, true);
      limpiarMemRowsCache_('Asignaciones', false, true);
      sincronizarCacheTicketsMutacion_(true);
      invalidarVersionEstado_();
    }

    return { ok: true, reasignados, tickets: ticketsProcesados };
  });
}

/**
 * Rescate automático silencioso al abrir SmartHub / Programación / Arranque:
 * Detecta sin locks ni lecturas pesadas si existen órdenes 'Programado' de días anteriores
 * (fProg < hoyStr) y las retorna automáticamente a 'PENDIENTE_REPROGRAMACION'.
 */
let _memRescateCleanKey = '';

function rescatarTicketsVencidosAuto_(versionHint) {
  try {
    try {
      const uAct = usuario_();
      if (uAct && ['TECNICO', 'BODEGA'].includes(String(uAct.rol || '').toUpperCase())) {
        return { ok: true, omitido_rol: true };
      }
    } catch (_) {}
    const tz = 'America/Bogota';
    const hoyStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    const cache = CacheService.getScriptCache();
    if (cache && cache.get('rescate_7pm_running_' + hoyStr)) {
      return { ok: true, omitido: true };
    }
    const cleanKey = hoyStr;
    if (_memRescateCleanKey === cleanKey || (cache && cache.get('rescate_clean_' + cleanKey))) {
      return { ok: true, cached: true, reasignados: 0 };
    }

    const tickets = tableCachedO1_('Tickets', 120) || [];
    const programados = tickets.filter(t => t && String(t.estado || '').trim() === 'Programado');
    if (!programados.length) {
      _memRescateCleanKey = cleanKey;
      if (cache) cache.put('rescate_clean_' + cleanKey, '1', 900);
      return { ok: true, reasignados: 0 };
    }

    const asignaciones = tableCachedO1_('Asignaciones', 120) || [];
    const mapaAsig = construirMapaUltimaFechaProg7PM_(asignaciones, tz);

    let hayVencidos = false;
    for (let i = 0; i < programados.length; i++) {
      const t = programados[i];
      const tid = String(t.ticket_id || '').trim();
      const asig = mapaAsig[tid] || {};
      const fProg = asig._fProgNorm || normalizarFechaCierre7PM_(t.fecha_programada, tz);
      if (fProg && fProg < hoyStr) {
        hayVencidos = true;
        break;
      }
    }

    if (!hayVencidos) {
      _memRescateCleanKey = cleanKey;
      if (cache) cache.put('rescate_clean_' + cleanKey, '1', 900);
      return { ok: true, reasignados: 0 };
    }

    if (cache) cache.put('rescate_7pm_running_' + hoyStr, '1', 30);
    try {
      return ejecutarCierreJornada7PM_({ soloAnteriores: true });
    } finally {
      if (cache) { try { cache.remove('rescate_7pm_running_' + hoyStr); } catch (_) {} }
    }
  } catch (e) {
    Logger.log('Aviso rescateTicketsVencidosAuto_: ' + e);
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
}

/**
 * Asegura de forma idempotente la instalación del trigger diario de las 7:00 PM
 * y el archivado mensual, eliminando triggers legados de digest de correo.
 */
function asegurarTriggerCierre7PM_(forzarVerificacion) {
  const ejecutarAsegurar = () => {
    try {
      const cache = CacheService.getScriptCache();
      if (!forzarVerificacion && cache && cache.get('triggers_desatendidos_ok_v2')) {
        return { ok: true, cached: true };
      }

      const triggersExistentes = ScriptApp.getProjectTriggers();
      let tiene7PM = false;
      let tieneArch = false;

      triggersExistentes.forEach(tr => {
        const fn = tr.getHandlerFunction();
        if (fn === 'digestMaterialesBodega_' || fn === 'rescateDigestMaterialesBodega_') {
          try { ScriptApp.deleteTrigger(tr); } catch (_) {}
        } else if (fn === 'ejecutarCierreJornada7PM_') {
          if (tiene7PM || forzarVerificacion) {
            try { ScriptApp.deleteTrigger(tr); } catch (_) {}
          } else {
            tiene7PM = true;
          }
        } else if (fn === 'ejecutarArchivadoTrimestral_') {
          if (tieneArch || forzarVerificacion) {
            try { ScriptApp.deleteTrigger(tr); } catch (_) {}
          } else {
            tieneArch = true;
          }
        }
      });

      if (!tiene7PM || forzarVerificacion) {
        ScriptApp.newTrigger('ejecutarCierreJornada7PM_')
          .timeBased()
          .atHour(19)
          .everyDays(1)
          .create();
      }

      if (!tieneArch || forzarVerificacion) {
        ScriptApp.newTrigger('ejecutarArchivadoTrimestral_')
          .timeBased()
          .onMonthDay(1)
          .atHour(3)
          .create();
      }

      if (cache) cache.put('triggers_desatendidos_ok_v2', '1', 21600);
      return { ok: true, mensaje: 'Triggers desatendidos activos (7:00 PM diario y día 1 mensual).' };
    } catch (e) {
      Logger.log('Aviso asegurarTriggerCierre7PM_: ' + e);
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  };
  if (forzarVerificacion) {
    return conLock_(ejecutarAsegurar);
  }
  return ejecutarAsegurar();
}

/**
 * Instala o reinstala los triggers automáticos desatendidos del sistema:
 * 1. Cierre diario a las 7:00 PM (19:00 horas).
 * 2. Archivado mensual el día 1 a las 3:00 AM.
 */
function instalarTriggersDesatendidos() {
  permitir_(['ADMIN']);
  return asegurarTriggerCierre7PM_(true);
}
