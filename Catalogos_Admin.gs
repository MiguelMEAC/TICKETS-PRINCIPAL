/**
 * Catalogos_Admin.gs — Servicio Consolidado de Administración CRUD, Liquidaciones y Catálogos.
 * Consolidado desde Admin.gs y Consultas_Catalogos.gs.
 */

/* --- SOURCE: Admin.gs --- */
function autorizarTodo() {
  permitir_(['ADMIN']);
  SpreadsheetApp.openById(SPREADSHEET_ID);
  try { MailApp.getRemainingDailyQuota(); } catch (_) {}
  try { DriveApp.getRootFolder(); } catch (_) {}
  try { ScriptApp.getProjectTriggers(); } catch (_) {}
  Logger.log('Autorizado con éxito total!');
}

/**
 * Normalización de textos de búsqueda (BLOQUE A1).
 * DEBE ser idéntica, byte a byte, a normalizarBusquedaCliente() de Admin.js.html:
 * si difieren, el badge local del frontend dejará de cuadrar con el conteo del servidor.
 */
function normalizarBusqueda_(texto){
  return String(texto == null ? '' : texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

// ---------------------------------------------------------------------------
// Whitelists compartidos por INDICE (obtenerIndiceEntidadAdmin) y PAGINADO
// (listarEntidadAdminPaginado). La misma constante se usa en ambos lugares
// para que la búsqueda local del frontend y la del servidor cuadren SIEMPRE.
// ---------------------------------------------------------------------------

// Campos de ID + nombre concatenados para el texto de búsqueda (i/t del índice).
const MAPA_TEXTO_ENTIDAD_ = {
  Usuarios: ['email', 'nombre'],
  Clientes: ['cliente_id', 'nombre_completo'],
  Escuelas: ['escuela_id', 'establecimiento', 'sede', 'codigo_dane'],
  Infraestructura: ['infra_id', 'nombre'],
  Actividades: ['actividad_id', 'nombre_actividad'],
  Materiales: ['material_id', 'nombre'],
  Tecnicos: ['tecnico_id', 'nombre', 'cedula'],
  Frecuencias_Nodos: ['frecuencia_id', 'nodo_nombre', 'ap_nombre', 'frecuencia_mhz', 'ip_antena']
};

// Campo del filtro "específico" (f del índice) por entidad.
const MAPA_FILTROS_ENTIDAD_ = {
  Clientes: 'tecnologia',
  Escuelas: 'tecnologia',
  Actividades: 'tipo_entidad',
  Infraestructura: 'infraestructura',
  Materiales: 'unidad',
  Tecnicos: 'especialidad',
  Usuarios: 'rol',
  Frecuencias_Nodos: 'nodo_nombre'
};

// Zona por entidad (z del índice). Escuelas: zona y, si está vacía, zona_sede.
function valorZonaEntidad_(entidad, r) {
  if (entidad === 'Escuelas') return String(r.zona == null ? '' : r.zona).trim() || String(r.zona_sede == null ? '' : r.zona_sede).trim();
  if (entidad === 'Tecnicos') return String(r.zona_cobertura == null ? '' : r.zona_cobertura).trim();
  if (entidad === 'Clientes' || entidad === 'Infraestructura') return String(r.zona == null ? '' : r.zona).trim();
  return '';
}

function entidadTieneMunicipio_(entidad) {
  return (HEADERS[entidad] || []).indexOf('municipio') >= 0;
}

// Texto concatenado SOLO con la whitelist de ID+nombre (sin fechas ni extras).
function textoBusquedaFila_(entidad, r) {
  const cols = MAPA_TEXTO_ENTIDAD_[entidad] || [];
  let txt = '';
  for (let i = 0; i < cols.length; i++) txt += String(r[cols[i]] == null ? '' : r[cols[i]]) + ' ';
  return txt;
}

// Metadatos (zonas / municipios / específicos) derivados del índice ya construido.
function metadatosDeIndices_(indices) {
  const z = {}, m = {}, e = {};
  for (let i = 0; i < indices.length; i++) {
    const it = indices[i];
    const zv = String(it.z == null ? '' : it.z).trim().toUpperCase();
    if (zv && zv !== 'N/A' && zv !== 'SIN ZONA') z[zv] = 1;
    const mv = String(it.m == null ? '' : it.m).trim();
    if (mv) m[mv] = 1;
    const ev = String(it.f == null ? '' : it.f).trim();
    if (ev) e[ev] = 1;
  }
  return { zonas: Object.keys(z).sort(), municipios: Object.keys(m).sort(), especificos: Object.keys(e).sort() };
}

// Mismas reglas, aplicadas directamente sobre las filas en memoria (usado por el paginado).
function metadatosDeFilas_(entidad, registros) {
  const campoF = MAPA_FILTROS_ENTIDAD_[entidad] || '';
  const conMunicipio = entidadTieneMunicipio_(entidad);
  const z = {}, m = {}, e = {};
  for (let i = 0; i < registros.length; i++) {
    const r = registros[i];
    const zv = String(valorZonaEntidad_(entidad, r) || '').trim().toUpperCase();
    if (zv && zv !== 'N/A' && zv !== 'SIN ZONA') z[zv] = 1;
    const mv = conMunicipio ? String(r.municipio == null ? '' : r.municipio).trim() : '';
    if (mv) m[mv] = 1;
    const ev = campoF ? String(r[campoF] == null ? '' : r[campoF]).trim() : '';
    if (ev) e[ev] = 1;
  }
  return { zonas: Object.keys(z).sort(), municipios: Object.keys(m).sort(), especificos: Object.keys(e).sort() };
}

/**
 * Matriz de catálogos permitidos por rol según contexto_global_de_roles.md §2.1 y rol_*.md
 */
function entidadesPermitidasPorRol_(rol) {
  const r = String(rol || '').toUpperCase().trim();
  if (r === 'ADMIN') return ['Clientes', 'Escuelas', 'Infraestructura', 'Actividades', 'Materiales', 'Tecnicos', 'Usuarios', 'Frecuencias_Nodos'];
  if (['JEFE_SOPORTE', 'JEFE_NOC'].includes(r)) return ['Clientes', 'Escuelas', 'Infraestructura', 'Actividades', 'Materiales', 'Tecnicos', 'Frecuencias_Nodos'];
  if (r === 'PROGRAMACION') return ['Clientes', 'Escuelas', 'Infraestructura', 'Actividades', 'Materiales', 'Tecnicos'];
  if (r === 'NOC') return ['Clientes', 'Escuelas', 'Infraestructura', 'Materiales', 'Frecuencias_Nodos'];
  if (r === 'SOPORTE') return ['Clientes', 'Escuelas', 'Infraestructura', 'Materiales', 'Frecuencias_Nodos'];
  return [];
}

function validarAccesoEntidadAdmin_(entidad) {
  const u = permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION', 'SOPORTE', 'NOC']);
  const permitidas = entidadesPermitidasPorRol_(u.rol);
  if (!permitidas.includes(entidad)) {
    throw new Error('Su rol (' + u.rol + ') no tiene permisos sobre el catálogo ' + entidad + '.');
  }
  return u;
}

/**
 * BLOQUE A2 — Índice ligero en memoria para que el frontend filtre a 0 ms.
 * Devuelve { indices:[{i,t,z,m,e,f}], metadatos:{zonas,municipios,especificos} }.
 * NO contiene fechas, IDs de hoja, tokens ni credenciales.
 */
function obtenerIndiceEntidadAdmin(entidad) {
  validarAccesoEntidadAdmin_(entidad);
  const config = ENTIDADES_ADMIN[entidad];
  if (!config) throw new Error('Entidad administrativa inválida.');

  const cacheKey = 'indice_' + entidad;
  try {
    if (typeof cacheGetGrandes_ === 'function') {
      const hit = cacheGetGrandes_(cacheKey);
      if (hit && Array.isArray(hit.indices)) return serializarParaCliente_(hit);
    } else {
      const cache = CacheService.getScriptCache();
      const hit = cache ? cache.get(cacheKey) : null;
      if (hit) {
        const parsed = JSON.parse(hit);
        if (parsed && Array.isArray(parsed.indices)) return serializarParaCliente_(parsed);
      }
    }
  } catch (e) {}

  // Construcción del índice en UNA sola pasada sobre tabla cacheada O(1).
  const registros = tableCachedO1_(entidad, 300);
  const clave = config.clave;
  const campoF = MAPA_FILTROS_ENTIDAD_[entidad] || '';
  const conMunicipio = entidadTieneMunicipio_(entidad);
  const indices = [];
  for (let i = 0; i < registros.length; i++) {
    const r = registros[i];
    indices.push({
      i: String(r[clave] == null ? '' : r[clave]).trim(),
      t: normalizarBusqueda_(textoBusquedaFila_(entidad, r)),
      z: valorZonaEntidad_(entidad, r),
      m: conMunicipio ? String(r.municipio == null ? '' : r.municipio).trim() : '',
      e: String(r.activo == null ? '' : r.activo).trim().toUpperCase() === 'SI' ? 1 : 0,
      f: campoF ? String(r[campoF] == null ? '' : r[campoF]).trim() : ''
    });
  }

  const salida = { indices: indices, metadatos: metadatosDeIndices_(indices) };

  try {
    if (typeof cachePutGrandes_ === 'function') {
      cachePutGrandes_(cacheKey, salida, 1800);
    }
  } catch (e) {}

  return serializarParaCliente_(salida);
}


const BONIF_META_PUNTOS_ = 30;
const BONIF_BASE_COP_ = 200000;
const BONIF_EXTRA_PUNTO_COP_ = 40000;

function esPeriodoMensualBonificacion_(desdeStr, hastaStr) {
  const d = String(desdeStr || '').trim();
  const h = String(hastaStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{4}-\d{2}-\d{2}$/.test(h)) return false;
  return d.slice(0, 7) === h.slice(0, 7) && d <= h;
}

function calcularBonificacionMensualCOP_(puntos, esCorteMensual) {
  const pts = Number(Number(puntos || 0).toFixed(1));
  const mensual = Boolean(esCorteMensual);
  const califica = mensual && pts >= BONIF_META_PUNTOS_;
  const puntosExtra = califica ? Number((pts - BONIF_META_PUNTOS_).toFixed(1)) : 0;
  const bonoBaseCop = califica ? BONIF_BASE_COP_ : 0;
  const bonoExtraCop = califica ? Math.round(puntosExtra * BONIF_EXTRA_PUNTO_COP_) : 0;
  return {
    esCorteMensual: mensual,
    metaPuntos: BONIF_META_PUNTOS_,
    calificaBonificacion: califica,
    faltantesMeta: mensual && !califica ? Number((BONIF_META_PUNTOS_ - pts).toFixed(1)) : 0,
    puntosExtra: puntosExtra,
    bonoBaseCop: bonoBaseCop,
    bonoExtraCop: bonoExtraCop,
    totalBonificacionCop: bonoBaseCop + bonoExtraCop
  };
}

function parsearNumeroReporte_(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const s = String(val == null ? '' : val).trim().replace(',', '.').replace(/[^\d.-]/g, '');
  if (!s || s === '-' || s === '.') return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function normalizarNombreTecReporte_(val) {
  return normalizarBusqueda_(val).replace(/\s+/g, ' ').trim();
}

function coincideTecnicoReporte_(rowId, rowNom, tecIdStr, tecNomNorm, tecCedula) {
  const idClean = String(tecIdStr || '').trim().toUpperCase();
  const cedClean = String(tecCedula || '').trim().toUpperCase();
  const ids = String(rowId || '').split(/[,;|]+/).map(x => x.trim().toUpperCase()).filter(Boolean);
  if (idClean && ids.includes(idClean)) return true;
  if (cedClean && ids.includes(cedClean)) return true;
  const nomNorm = normalizarNombreTecReporte_(rowNom);
  if (tecNomNorm && nomNorm && nomNorm === tecNomNorm) return true;
  return false;
}

function construirMapaActividadesReporte_() {
  const mapa = {};
  let acts = [];
  try {
    if (typeof catalogoActivo_ === 'function') acts = catalogoActivo_('Actividades') || [];
  } catch (_) {}
  if (!acts.length) acts = tableCachedO1_('Actividades', 300) || [];
  (acts || []).forEach(a => {
    if (!a) return;
    if (a.actividad_id) mapa[normalizarNombreTecReporte_(a.actividad_id)] = a;
    if (a.nombre_actividad) mapa[normalizarNombreTecReporte_(a.nombre_actividad)] = a;
    if (a.nombre) mapa[normalizarNombreTecReporte_(a.nombre)] = a;
  });
  return mapa;
}

function resolverPuntosTicketCerradoReporte_(tk, mapaActs) {
  if (!tk) return 0;
  const tipoU = String(tk.tipo_ticket || tk.tipo_entidad || '').trim().toUpperCase();
  const idStr = String(tk.ticket_id || '').trim().toUpperCase();
  if (tipoU === 'INTERNO' || idStr.startsWith('INT')) return 0;
  const estU = String(tk.estado || tk.Estado || '').trim().toUpperCase();
  if (estU === 'CANCELADO') return 0;
  const rawStr = (tk.puntos_otorgados === undefined || tk.puntos_otorgados === null) ? '' : String(tk.puntos_otorgados).trim();
  if (rawStr !== '') return Math.max(0, parsearNumeroReporte_(tk.puntos_otorgados));
  if (!mapaActs) return 0;
  const idK = normalizarNombreTecReporte_(tk.actividad_id);
  const nomK = normalizarNombreTecReporte_(tk.actividad_nombre);
  const actObj = (idK && mapaActs[idK]) || (nomK && mapaActs[nomK]) || null;
  if (!actObj) return 0;
  if (typeof calcularPuntosTipologia_ === 'function') {
    return parsearNumeroReporte_(calcularPuntosTipologia_(actObj, tk.tipo_entidad || tk.tipo_ticket, null));
  }
  return parsearNumeroReporte_(actObj.valor);
}

function resolverPuntosDesdeFilaCierre_(tkObj, a, numCierres, mapaActs) {
  if (!tkObj) return 0;
  const estU = String(tkObj.estado || tkObj.Estado || '').trim().toUpperCase();
  if (estU === 'CANCELADO') return 0;
  const rawStr = (tkObj.puntos_otorgados === undefined || tkObj.puntos_otorgados === null) ? '' : String(tkObj.puntos_otorgados).trim();
  const tkPtsDefinido = rawStr !== '';
  const tkPtsManual = parsearNumeroReporte_(tkObj.puntos_otorgados);
  let pto = parsearNumeroReporte_(a && a.puntos_otorgados);
  if ((numCierres || 1) === 1 && tkPtsDefinido) {
    pto = tkPtsManual;
  } else if (pto <= 0 && !tkPtsDefinido) {
    pto = resolverPuntosTicketCerradoReporte_(tkObj, mapaActs);
  }
  return pto > 0 ? pto : 0;
}

function parsearFechaSeguraReporte_(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const s = String(val).trim();
  if (!s) return null;
  const mLat = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (mLat) {
    const d = new Date(Number(mLat[3]), Number(mLat[2]) - 1, Number(mLat[1]), Number(mLat[4] || 0), Number(mLat[5] || 0), Number(mLat[6] || 0));
    return isNaN(d.getTime()) ? null : d;
  }
  const isoLike = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(s) ? s.replace(' ', 'T') : s;
  const d = new Date(isoLike);
  return isNaN(d.getTime()) ? null : d;
}

let _memReportePuntosCache = {};
let _memDetalleLiqCache = {};
let _memVerBonif_ = '';
let _memBonifLedgerReady_ = false;

function obtenerVersionBonificaciones_() {
  if (_memVerBonif_) return _memVerBonif_;
  try {
    const c = CacheService.getScriptCache();
    const hit = c ? c.get('version_bonificaciones') : '';
    if (hit) {
      _memVerBonif_ = String(hit).trim();
      return _memVerBonif_;
    }
  } catch (_) {}
  try {
    const p = PropertiesService.getScriptProperties().getProperty('version_bonificaciones');
    if (p) {
      _memVerBonif_ = String(p).trim();
      try { CacheService.getScriptCache().put('version_bonificaciones', _memVerBonif_, 21600); } catch (_) {}
      return _memVerBonif_;
    }
  } catch (_) {}
  _memVerBonif_ = 'vb1';
  return _memVerBonif_;
}

function invalidarVersionBonificaciones_(resetLedgerReady) {
  const nuevaVer = 'vb_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  _memReportePuntosCache = {};
  _memDetalleLiqCache = {};
  _memVerBonif_ = nuevaVer;
  if (resetLedgerReady === true) _memBonifLedgerReady_ = false;
  try {
    const c = CacheService.getScriptCache();
    if (c) {
      c.put('version_bonificaciones', nuevaVer, 21600);
      if (resetLedgerReady === true) c.remove('bonif_ledger_v1_ready');
    }
  } catch (_) {}
  try {
    const props = PropertiesService.getScriptProperties();
    props.setProperty('version_bonificaciones', nuevaVer);
    if (resetLedgerReady === true) props.deleteProperty('bonif_ledger_v1_ready');
  } catch (_) {}
  return nuevaVer;
}

function formatearFechaLedgerBonif_(rawVal) {
  if (!rawVal) return '';
  if (rawVal instanceof Date) {
    if (isNaN(rawVal.getTime())) return '';
    try {
      if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
        return Utilities.formatDate(rawVal, 'America/Bogota', 'yyyy-MM-dd HH:mm:ss');
      }
      return new Date(rawVal.getTime() - 5 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
    } catch (_) {}
  }
  const s = String(rawVal || '').trim();
  if (!s) return '';
  // Evaluar YYYY-MM-DD [HH:mm[:ss]] local ANTES de new Date() para evitar desplazamiento -1 día por UTC
  const mIsoLocal = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?))?$/);
  if (mIsoLocal) {
    return mIsoLocal[1] + ' ' + (mIsoLocal[2] ? (mIsoLocal[2].length === 5 ? mIsoLocal[2] + ':00' : mIsoLocal[2]) : '00:00:00');
  }
  const d = parsearFechaSeguraReporte_(s);
  if (d) {
    try {
      if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
        return Utilities.formatDate(d, 'America/Bogota', 'yyyy-MM-dd HH:mm:ss');
      }
      return new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
    } catch (_) {}
  }
  return s.slice(0, 19);
}

function normalizarFechaHoraBogota_(val) {
  return formatearFechaLedgerBonif_(val);
}

function cargarTicketsYAsigsConHistorico_(desde) {
  const hotTickets = tableCachedO1_('Tickets', 120) || [];
  const hotAsigs = tableCachedO1_('Asignaciones', 120) || [];
  const incluirHist = !desde || ((Date.now() - desde.getTime()) > (60 * 86400000));
  if (!incluirHist) {
    return { tickets: hotTickets.slice(), asigs: hotAsigs.slice() };
  }
  let histTickets = [];
  let histAsigs = [];
  try {
    const ss = ss_();
    const shTH = ss.getSheetByName('Tickets_Historico');
    if (shTH && shTH.getLastRow() > 1) {
      histTickets = tableCachedO1_('Tickets_Historico', 300) || [];
    }
    const shAH = ss.getSheetByName('Asignaciones_Historico');
    if (shAH && shAH.getLastRow() > 1) {
      histAsigs = tableCachedO1_('Asignaciones_Historico', 300) || [];
    }
  } catch (_) {}

  // Orden cronológico histórico -> vivo, deduplicado por PK (la hoja viva prevalece sobre histórico)
  const seenTk = new Set();
  const ticketsOut = [];
  for (let i = 0; i < hotTickets.length; i++) {
    const t = hotTickets[i];
    const id = String(t && t.ticket_id || '').trim();
    if (id && seenTk.has(id)) continue;
    if (id) seenTk.add(id);
    ticketsOut.push(t);
  }
  for (let i = 0; i < histTickets.length; i++) {
    const t = histTickets[i];
    const id = String(t && t.ticket_id || '').trim();
    if (id && seenTk.has(id)) continue;
    if (id) seenTk.add(id);
    ticketsOut.push(t);
  }

  const seenAsig = new Set();
  const asigsOut = [];
  const hotAsigIds = new Set();
  for (let i = 0; i < hotAsigs.length; i++) {
    const a = hotAsigs[i];
    const aid = String(a && a.asignacion_id || '').trim();
    if (aid) hotAsigIds.add(aid);
  }
  for (let i = 0; i < histAsigs.length; i++) {
    const a = histAsigs[i];
    const aid = String(a && a.asignacion_id || '').trim();
    if (aid && (hotAsigIds.has(aid) || seenAsig.has(aid))) continue;
    if (aid) seenAsig.add(aid);
    asigsOut.push(a);
  }
  for (let i = 0; i < hotAsigs.length; i++) {
    const a = hotAsigs[i];
    const aid = String(a && a.asignacion_id || '').trim();
    if (aid && seenAsig.has(aid)) continue;
    if (aid) seenAsig.add(aid);
    asigsOut.push(a);
  }
  return { tickets: ticketsOut, asigs: asigsOut };
}

function construirFilasLedgerDesdeFuentes_(tickets, asigs, mapaActs) {
  const ticketsCerradosMap = {};
  for (let i = 0; i < (tickets || []).length; i++) {
    const tk = tickets[i];
    if (!tk || !tk.ticket_id) continue;
    const estU = String(tk.estado || tk.Estado || '').trim().toUpperCase();
    const tipoU = String(tk.tipo_ticket || '').trim().toUpperCase();
    const idStr = String(tk.ticket_id).trim();
    if (estU === 'CERRADO' && tipoU !== 'INTERNO' && !idStr.toUpperCase().startsWith('INT')) {
      ticketsCerradosMap[idStr] = tk;
    }
  }

  // Seleccionar SOLO el último lote de cierre por ticket (deteniéndose ante cualquier reapertura/rechazo previo o lote anterior)
  const EV_CIERRE = ['CIERRE', 'CIERRE_AUDITADO'];
  const EV_REAPERTURA = ['RECHAZO_DOCUMENTAL', 'RECHAZO_ACTIVIDAD_INCOMPLETA', 'REPROGRAMADO', 'PROGRAMADO', 'CAMBIO_ESTADO_ADMIN', 'SUBSANACION_EVIDENCIAS', 'AUDITORIA_SOLICITADA'];
  const cierreHeadTsPorTicket = {};
  const cierreHeadFechaPorTicket = {};
  const ticketBloqueCerradoAntiguo = {};
  const lotesCierrePorTicket = {};

  for (let i = (asigs || []).length - 1; i >= 0; i--) {
    const a = asigs[i];
    const tkId = String(a && a.ticket_id || '').trim();
    if (!tkId || !ticketsCerradosMap[tkId] || ticketBloqueCerradoAntiguo[tkId]) continue;
    const evNorm = String(a.evento || '').trim().toUpperCase();
    if (EV_CIERRE.includes(evNorm)) {
      const tsA = a.fecha_registro ? new Date(a.fecha_registro).getTime() : NaN;
      const fA = String(a.fecha_programada || '').trim();
      if (!lotesCierrePorTicket[tkId]) {
        lotesCierrePorTicket[tkId] = [a];
        cierreHeadTsPorTicket[tkId] = Number.isFinite(tsA) ? tsA : NaN;
        cierreHeadFechaPorTicket[tkId] = fA;
      } else {
        const tsHead = cierreHeadTsPorTicket[tkId];
        const mismoLote = (Number.isFinite(tsHead) && Number.isFinite(tsA))
          ? (Math.abs(tsHead - tsA) <= 10000)
          : (fA === cierreHeadFechaPorTicket[tkId]);
        if (mismoLote) {
          lotesCierrePorTicket[tkId].push(a);
        } else {
          ticketBloqueCerradoAntiguo[tkId] = true;
        }
      }
    } else if (lotesCierrePorTicket[tkId] && EV_REAPERTURA.includes(evNorm)) {
      ticketBloqueCerradoAntiguo[tkId] = true;
    }
  }

  const cierresPorTicket = {};
  Object.keys(lotesCierrePorTicket).forEach(tkId => {
    const dedupTec = {};
    let cnt = 0;
    lotesCierrePorTicket[tkId].forEach(a => {
      const cl = String(a.tecnico_id || '').trim() || normalizarNombreTecReporte_(a.tecnico_nombre || '');
      if (dedupTec[cl]) return;
      dedupTec[cl] = true;
      cnt++;
    });
    cierresPorTicket[tkId] = cnt;
  });

  const filas = [];
  const ticketsContados = {};
  const ultimaAsigPorTicket = {};

  for (let i = (asigs || []).length - 1; i >= 0; i--) {
    const a = asigs[i];
    const tkId = String(a && a.ticket_id || '').trim();
    if (!tkId || !ticketsCerradosMap[tkId]) continue;
    const aIdRaw = String(a.tecnico_id || '').trim();
    const aNomRaw = String(a.tecnico_nombre || '').trim();
    if (!ultimaAsigPorTicket[tkId] && (aIdRaw || aNomRaw)) {
      ultimaAsigPorTicket[tkId] = a;
    }
  }

  const mapaZ = (typeof mapaZonasEntidades_ === 'function') ? mapaZonasEntidades_() : {};
  const sanitL = (typeof sanitizarCeldaSheet_ === 'function') ? sanitizarCeldaSheet_ : (v => v);

  Object.keys(lotesCierrePorTicket).forEach(tkId => {
    const tkObj = ticketsCerradosMap[tkId];
    const lote = lotesCierrePorTicket[tkId];
    const seenTec = {};
    // Regla #7: si ya existe un evento de CIERRE registrado para este ticket, NUNCA caer al fallback aunque pto <= 0
    ticketsContados[tkId] = true;
    const zonaTk = String(tkObj.zona || (typeof asignarZonaTicket_ === 'function' ? asignarZonaTicket_(tkObj, mapaZ) : '') || '—').trim() || '—';

    for (let i = 0; i < lote.length; i++) {
      const a = lote[i];
      const aIdRaw = String(a.tecnico_id || '').trim();
      const aNomRaw = String(a.tecnico_nombre || '').trim();
      const claveDedup = aIdRaw || normalizarNombreTecReporte_(aNomRaw);
      if (seenTec[claveDedup]) continue;
      seenTec[claveDedup] = true;

      const pto = resolverPuntosDesdeFilaCierre_(tkObj, a, cierresPorTicket[tkId], mapaActs);
      if (pto <= 0) continue;

      const fechaIso = formatearFechaLedgerBonif_(a.fecha_registro || tkObj.fecha_actualizacion || a.fecha_programada || tkObj.fecha_creacion);
      const mesStr = fechaIso.slice(0, 7);
      filas.push([
        a.asignacion_id || ('LIQ-' + tkId + '-' + (aIdRaw || filas.length + 1)),
        tkId,
        fechaIso,
        mesStr,
        aIdRaw,
        sanitL(aNomRaw),
        Number(pto),
        sanitL(String(tkObj.actividad_nombre || a.actividad_nombre || 'Mantenimiento / Cierre Operativo')),
        sanitL(String(tkObj.tipo_ticket || 'CLIENTE')),
        sanitL(String(tkObj.entidad_nombre || 'Cliente General')),
        sanitL(zonaTk),
        sanitL(String(a.creado_por || tkObj.actualizado_por || 'Sistema'))
      ]);
    }
  });

  Object.keys(ticketsCerradosMap).forEach((tkId, idx) => {
    if (ticketsContados[tkId]) return;
    const tk = ticketsCerradosMap[tkId];
    const ptsTk = resolverPuntosTicketCerradoReporte_(tk, mapaActs);
    if (ptsTk <= 0) return;
    const asigRef = ultimaAsigPorTicket[tkId] || {};
    const rawIdsStr = String(asigRef.tecnico_id || tk.tecnico_id || '').trim();
    const rawNomsStr = String(asigRef.tecnico_nombre || tk.tecnico_asignado || tk.tecnico_nombre || '').trim();
    if (!rawIdsStr && !rawNomsStr) return;

    const idsArr = rawIdsStr ? rawIdsStr.split(/[;,]+/).map(s => s.trim()).filter(Boolean) : [];
    const nomsArr = rawNomsStr ? rawNomsStr.split(/[;,]+/).map(s => s.trim()).filter(Boolean) : [];
    const tecsUniq = [];
    const seenFb = new Set();
    const totalSlots = Math.max(idsArr.length, nomsArr.length, 1);
    for (let i = 0; i < totalSlots; i++) {
      const tId = idsArr[i] || '';
      const tNom = nomsArr[i] || (idsArr.length === 0 ? rawNomsStr : '');
      const kFb = tId || normalizarNombreTecReporte_(tNom);
      if (!kFb || seenFb.has(kFb)) continue;
      seenFb.add(kFb);
      tecsUniq.push({ id: tId, nom: tNom });
    }
    if (!tecsUniq.length) return;

    const fechaIso = formatearFechaLedgerBonif_(tk.fecha_actualizacion || tk.fecha_creacion);
    const mesStr = fechaIso.slice(0, 7);
    const zonaTkFb = String(tk.zona || (typeof asignarZonaTicket_ === 'function' ? asignarZonaTicket_(tk, mapaZ) : '') || '—').trim() || '—';
    const ptsPorTec = tecsUniq.length > 1
      ? Math.round((Number(ptsTk) / tecsUniq.length) * 100) / 100
      : Number(ptsTk);

    tecsUniq.forEach((tu, tIdx) => {
      filas.push([
        (asigRef.asignacion_id ? (asigRef.asignacion_id + (tecsUniq.length > 1 ? '-' + (tIdx + 1) : '')) : ('TK-' + tkId + '-' + (idx + 1) + (tecsUniq.length > 1 ? '-' + (tIdx + 1) : ''))),
        tkId,
        fechaIso,
        mesStr,
        tu.id,
        sanitL(tu.nom),
        ptsPorTec,
        sanitL(String(tk.actividad_nombre || 'Mantenimiento / Cierre Operativo')),
        sanitL(String(tk.tipo_ticket || 'CLIENTE')),
        sanitL(String(tk.entidad_nombre || 'Cliente General')),
        sanitL(zonaTkFb),
        sanitL(String(tk.actualizado_por || 'Sistema'))
      ]);
    });
  });

  return filas;
}

function asegurarHojaLedgerBonificaciones_() {
  const ss = ss_();
  let sh = ss.getSheetByName('Liquidacion_Puntos');
  const hdr = HEADERS.Liquidacion_Puntos || ['liquidacion_id', 'ticket_id', 'fecha_cierre', 'mes', 'tecnico_id', 'tecnico_nombre', 'puntos', 'actividad_nombre', 'tipo_ticket', 'entidad_nombre', 'zona', 'operador'];
  if (!sh) {
    sh = ss.insertSheet('Liquidacion_Puntos');
    sh.getRange(1, 1, 1, hdr.length).setValues([hdr]).setFontWeight('bold');
    sh.setFrozenRows(1);
    limpiarMemRowsCache_('Liquidacion_Puntos', true, true);
  } else if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, hdr.length).setValues([hdr]).setFontWeight('bold');
    sh.setFrozenRows(1);
    limpiarMemRowsCache_('Liquidacion_Puntos', true, true);
  }
  return { sh: sh, hdr: hdr };
}

function reconstruirLedgerBonificaciones_(omitirSiListo) {
  return conLock_(() => {
    if (omitirSiListo) {
      let yaListo = false;
      try { yaListo = CacheService.getScriptCache().get('bonif_ledger_v1_ready') === '1'; } catch (_) {}
      if (!yaListo) {
        try { yaListo = PropertiesService.getScriptProperties().getProperty('bonif_ledger_v1_ready') === '1'; } catch (_) {}
      }
      if (yaListo && ss_().getSheetByName('Liquidacion_Puntos')) {
        _memBonifLedgerReady_ = true;
        return 0;
      }
    }
    const info = asegurarHojaLedgerBonificaciones_();
    const sh = info.sh;
    const numCols = info.hdr.length;
    const fuente = cargarTicketsYAsigsConHistorico_(null);
    const mapaActs = construirMapaActividadesReporte_();
    const filas = construirFilasLedgerDesdeFuentes_(fuente.tickets, fuente.asigs, mapaActs);

    const lr = sh.getLastRow();
    if (lr > 1) {
      sh.getRange(2, 1, lr - 1, Math.max(sh.getLastColumn(), numCols)).clearContent();
      if (lr > 2) {
        try {
          if (typeof sh.deleteRows === 'function') sh.deleteRows(3, lr - 2);
          else { for (let r = lr; r >= 3; r--) sh.deleteRow(r); }
        } catch (_) {
          for (let r = lr; r >= 3; r--) { try { sh.deleteRow(r); } catch (_e) { break; } }
        }
      }
    }
    if (filas.length > 0) {
      const rngFechaMes = sh.getRange(2, 3, filas.length, 2);
      if (typeof rngFechaMes.setNumberFormat === 'function') rngFechaMes.setNumberFormat('@');
      sh.getRange(2, 1, filas.length, numCols).setValues(filas);
    }
    _memBonifLedgerReady_ = true;
    try { CacheService.getScriptCache().put('bonif_ledger_v1_ready', '1', 21600); } catch (_) {}
    try { PropertiesService.getScriptProperties().setProperty('bonif_ledger_v1_ready', '1'); } catch (_) {}
    limpiarMemRowsCache_('Liquidacion_Puntos', false, true);
    invalidarVersionBonificaciones_(false);
    return filas.length;
  });
}

function asegurarLedgerBonificaciones_(forzarReconstruccion) {
  if (forzarReconstruccion) {
    reconstruirLedgerBonificaciones_(false);
    return;
  }
  if (_memBonifLedgerReady_) {
    try {
      if (ss_().getSheetByName('Liquidacion_Puntos')) return;
    } catch (_) {}
  }
  let listo = false;
  try {
    if (CacheService.getScriptCache().get('bonif_ledger_v1_ready') === '1') listo = true;
  } catch (_) {}
  if (!listo) {
    try {
      if (PropertiesService.getScriptProperties().getProperty('bonif_ledger_v1_ready') === '1') {
        listo = true;
        try { CacheService.getScriptCache().put('bonif_ledger_v1_ready', '1', 21600); } catch (_) {}
      }
    } catch (_) {}
  }
  if (listo) {
    try {
      if (ss_().getSheetByName('Liquidacion_Puntos')) {
        _memBonifLedgerReady_ = true;
        return;
      }
    } catch (_) {}
  }
  reconstruirLedgerBonificaciones_(true);
}

function sincronizarLedgerBonificacionTicket_(ticketId) {
  const tkId = String(ticketId || '').trim();
  if (!tkId) return;
  let listo = _memBonifLedgerReady_;
  if (!listo) {
    try { listo = PropertiesService.getScriptProperties().getProperty('bonif_ledger_v1_ready') === '1'; } catch (_) {}
  }
  if (!listo || !ss_().getSheetByName('Liquidacion_Puntos')) {
    invalidarVersionBonificaciones_(false);
    return;
  }

  const info = asegurarHojaLedgerBonificaciones_();
  const sh = info.sh;
  const numCols = info.hdr.length;
  let lr = sh.getLastRow();
  if (lr >= 2) {
    const idsCol = sh.getRange(2, 2, lr - 1, 1).getValues();
    for (let i = idsCol.length - 1; i >= 0; i--) {
      if (String(idsCol[i][0] == null ? '' : idsCol[i][0]).trim() === tkId) {
        const filaAbs = i + 2;
        if (sh.getLastRow() <= 2 && filaAbs === 2) {
          sh.getRange(2, 1, 1, Math.max(sh.getLastColumn(), numCols)).clearContent();
        } else {
          sh.deleteRow(filaAbs);
        }
      }
    }
  }

  const tk = typeof leerFilaPorIdO1_ === 'function' ? leerFilaPorIdO1_('Tickets', 'ticket_id', tkId) : null;
  if (tk) {
    const estU = String(tk.estado || tk.Estado || '').trim().toUpperCase();
    const tipoU = String(tk.tipo_ticket || '').trim().toUpperCase();
    if (estU === 'CERRADO' && tipoU !== 'INTERNO' && !tkId.toUpperCase().startsWith('INT')) {
      if (typeof limpiarMemRowsCache_ === 'function') limpiarMemRowsCache_('Asignaciones', false, false);
      const asigsTk = (rows_('Asignaciones') || []).filter(a => String(a && a.ticket_id || '').trim() === tkId);
      const nuevasFilas = construirFilasLedgerDesdeFuentes_([tk], asigsTk, construirMapaActividadesReporte_());
      if (nuevasFilas.length > 0) {
        const curLr = sh.getLastRow();
        const row2Vacia = curLr >= 2 && !String(sh.getRange(2, 2).getValue() || '').trim() && !String(sh.getRange(2, 1).getValue() || '').trim();
        const startRow = (curLr <= 1 || (curLr === 2 && row2Vacia)) ? 2 : (curLr + 1);
        const rngFechaMesSync = sh.getRange(startRow, 3, nuevasFilas.length, 2);
        if (typeof rngFechaMesSync.setNumberFormat === 'function') rngFechaMesSync.setNumberFormat('@');
        sh.getRange(startRow, 1, nuevasFilas.length, numCols).setValues(nuevasFilas);
      }
    }
  }
  limpiarMemRowsCache_('Liquidacion_Puntos', false, true);
  invalidarVersionBonificaciones_(false);
}

function normalizarClaveCacheBonif_(clave) {
  const s = String(clave || '').trim();
  if (s.length <= 200) return s;
  if (typeof hashCortoCache_ === 'function') return s.slice(0, 120) + '_' + hashCortoCache_(s);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return s.slice(0, 120) + '_' + (h >>> 0).toString(36);
}

function reportePuntosTecnicos(filtros) {
  permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION']);
  filtros = filtros || {};
  if (filtros.forceRefresh) {
    if (typeof limpiarMemRowsCache_ === 'function') {
      limpiarMemRowsCache_('Tickets', false, false);
      limpiarMemRowsCache_('Asignaciones', false, false);
    }
    reconstruirLedgerBonificaciones_(false);
  }
  const ver = obtenerVersionBonificaciones_();
  const cacheKey = normalizarClaveCacheBonif_('rep_pts_v2_' + ver + '_' + String(filtros.desde || '') + '_' + String(filtros.hasta || ''));
  if (!filtros.forceRefresh) {
    if (_memReportePuntosCache[cacheKey]) {
      return serializarParaCliente_(_memReportePuntosCache[cacheKey]);
    }
    try {
      const c = CacheService.getScriptCache();
      const raw = c ? c.get(cacheKey) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          _memReportePuntosCache[cacheKey] = parsed;
          return parsed;
        }
      }
    } catch (_) {}
  }
  const res = serializarParaCliente_(calcularAcumuladoPuntosReporte_(filtros));
  if (Array.isArray(res)) {
    _memReportePuntosCache[cacheKey] = res;
    try {
      const c = CacheService.getScriptCache();
      if (c) {
        const j = JSON.stringify(res);
        if (j.length < 90000) c.put(cacheKey, j, 21600);
      }
    } catch (_) {}
  }
  return res;
}

function calcularAcumuladoPuntosReporte_(filtros) {
  filtros = filtros || {};
  asegurarLedgerBonificaciones_(false);

  const desdeStr = filtros.desde ? String(filtros.desde).trim().slice(0, 10) : '';
  const hastaStr = filtros.hasta ? String(filtros.hasta).trim().slice(0, 10) : '';
  const esCorteMensual = esPeriodoMensualBonificacion_(filtros.desde, filtros.hasta);
  const acumulado = {};
  const acumuladoPorId = {};
  const acumuladoPorNom = {};
  const acumuladoPorCed = {};

  // Leer TODOS los técnicos (activos e inactivos) para conservar nombre oficial y flag real `activo` en históricos
  const tecnicosLista = tableCachedO1_('Tecnicos', 300) || [];

  (tecnicosLista || []).forEach(t => {
    const id = String(t.tecnico_id || '').trim();
    const nom = String(t.nombre || '').trim();
    const ced = String(t.cedula || '').trim().toUpperCase();
    if (!id && !nom) return;
    const clave = id || nom;
    const obj = {
      tecnicoId: id,
      tecnico: nom || 'Técnico Desconocido',
      zona: t.zona_cobertura || t.zona || 'SANTANDER',
      especialidad: t.especialidad || 'SOPORTE',
      activo: String(t.activo == null ? 'SI' : t.activo).trim().toUpperCase() === 'SI',
      ticketsCerrados: 0,
      puntosCent: 0,
      puntos: 0
    };
    acumulado[clave] = obj;
    if (id) acumuladoPorId[id.toUpperCase()] = obj;
    if (ced) acumuladoPorCed[ced] = obj;
    const nomNorm = normalizarNombreTecReporte_(nom);
    if (nomNorm && !acumuladoPorNom[nomNorm]) acumuladoPorNom[nomNorm] = obj;
  });

  const ledgerRows = tableCachedO1_('Liquidacion_Puntos', 600) || [];
  const mesObjetivo = (desdeStr && hastaStr && desdeStr.slice(0, 7) === hastaStr.slice(0, 7)) ? desdeStr.slice(0, 7) : '';
  for (let i = 0; i < ledgerRows.length; i++) {
    const row = ledgerRows[i];
    if (!row || !row.ticket_id) continue;
    if (mesObjetivo && row.mes && String(row.mes).trim().slice(0, 7) !== mesObjetivo) continue;
    const pto = parsearNumeroReporte_(row.puntos);
    if (pto <= 0) continue;

    if (desdeStr || hastaStr) {
      let fDia = '';
      if (typeof row.fecha_cierre === 'string' && /^\d{4}-\d{2}-\d{2}/.test(row.fecha_cierre)) {
        fDia = row.fecha_cierre.slice(0, 10);
      } else {
        const fNorm = normalizarFechaHoraBogota_(row.fecha_cierre);
        fDia = fNorm.slice(0, 10);
      }
      if (!fDia || fDia.length < 10) continue;
      if (desdeStr && fDia < desdeStr) continue;
      if (hastaStr && fDia > hastaStr) continue;
    }

    const aIdRaw = String(row.tecnico_id || '').trim();
    const aNomRaw = String(row.tecnico_nombre || '').trim();
    let target = null;
    if (aIdRaw) {
      const ids = aIdRaw.split(/[,;|]+/);
      for (let k = 0; k < ids.length; k++) {
        const tok = ids[k].trim().toUpperCase();
        if (!tok) continue;
        target = acumuladoPorId[tok] || acumuladoPorCed[tok] || null;
        if (target) break;
      }
    }
    if (!target && aNomRaw) {
      target = acumuladoPorNom[normalizarNombreTecReporte_(aNomRaw)] || null;
    }
    if (!target) {
      const nuevaClave = aIdRaw || aNomRaw || ('TEC_EXTRA_' + i);
      target = acumulado[nuevaClave];
      if (!target) {
        target = {
          tecnicoId: aIdRaw,
          tecnico: aNomRaw || 'Técnico Desconocido',
          zona: 'SANTANDER',
          especialidad: 'SOPORTE',
          activo: false,
          ticketsCerrados: 0,
          puntosCent: 0,
          puntos: 0
        };
        acumulado[nuevaClave] = target;
        if (aIdRaw) acumuladoPorId[aIdRaw.toUpperCase()] = target;
        if (aNomRaw) acumuladoPorNom[normalizarNombreTecReporte_(aNomRaw)] = target;
      }
    }

    target.ticketsCerrados++;
    target.puntosCent += Math.round(pto * 100);
    target.puntos = Number((target.puntosCent / 100).toFixed(2));
  }

  return Object.values(acumulado)
    .filter(x => x.activo || x.ticketsCerrados > 0 || x.puntos > 0)
    .map(x => {
      const out = Object.assign({}, x);
      delete out.puntosCent;
      const bonif = calcularBonificacionMensualCOP_(out.puntos, esCorteMensual);
      return Object.assign(out, bonif);
    })
    .sort((a, b) => {
      if (b.puntos !== a.puntos) return b.puntos - a.puntos;
      if (b.ticketsCerrados !== a.ticketsCerrados) return b.ticketsCerrados - a.ticketsCerrados;
      return a.tecnico.localeCompare(b.tecnico);
    });
}

/**
 * Drill-down de Bonificaciones: Obtiene el desglose detallado de actividades y tickets cerrados
 * que componen el puntaje total de un técnico específico en un rango de fechas (O(1) sobre Liquidacion_Puntos).
 *
 * @param {string} tecnicoId ID del técnico o identificador de cuadrilla
 * @param {Object} filtros { desde: 'YYYY-MM-DD', hasta: 'YYYY-MM-DD', tecnicoNombre: '...' }
 * @return {Object} { tecnicoId, tecnicoNombre, totalTickets, totalPuntos, promedio, items }
 */
function detalleLiquidacionTecnico(tecnicoId, filtros) {
  permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION']);
  filtros = filtros || {};
  if (filtros.forceRefresh) {
    if (typeof limpiarMemRowsCache_ === 'function') {
      limpiarMemRowsCache_('Tickets', false, false);
      limpiarMemRowsCache_('Asignaciones', false, false);
    }
    reconstruirLedgerBonificaciones_(false);
  }

  const tecIdStr = String(tecnicoId || '').trim();
  const tecNomNorm = normalizarNombreTecReporte_(filtros.tecnicoNombre || '');
  const desdeStr = filtros.desde ? String(filtros.desde).trim().slice(0, 10) : '';
  const hastaStr = filtros.hasta ? String(filtros.hasta).trim().slice(0, 10) : '';
  const ver = obtenerVersionBonificaciones_();
  const detCacheKey = normalizarClaveCacheBonif_('det_liq_v2_' + ver + '_' + (tecIdStr || tecNomNorm || 'ALL') + '_' + desdeStr + '_' + hastaStr);

  if (!filtros.forceRefresh) {
    if (_memDetalleLiqCache[detCacheKey]) {
      return serializarParaCliente_(_memDetalleLiqCache[detCacheKey]);
    }
    try {
      const c = CacheService.getScriptCache();
      const raw = c ? c.get(detCacheKey) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items)) {
          _memDetalleLiqCache[detCacheKey] = parsed;
          return parsed;
        }
      }
      if (typeof cacheGetGrandes_ === 'function') {
        const bigHit = cacheGetGrandes_(detCacheKey);
        if (bigHit && Array.isArray(bigHit.items)) {
          _memDetalleLiqCache[detCacheKey] = bigHit;
          return bigHit;
        }
      }
    } catch (_) {}
  }

  asegurarLedgerBonificaciones_(false);

  const tecsCat = tableCachedO1_('Tecnicos', 300) || [];
  const tecCatRow = tecsCat.find(t =>
    (tecIdStr && String(t.tecnico_id || '').trim() === tecIdStr) ||
    (tecNomNorm && normalizarNombreTecReporte_(t.nombre || '') === tecNomNorm)
  ) || null;
  const tecIdEfectivo = tecIdStr || (tecCatRow ? String(tecCatRow.tecnico_id || '').trim() : '');
  const tecCedEfectiva = tecCatRow ? String(tecCatRow.cedula || '').trim() : '';
  const tecNomEfectivo = tecNomNorm || (tecCatRow ? normalizarNombreTecReporte_(tecCatRow.nombre || '') : '');

  const ledgerRows = tableCachedO1_('Liquidacion_Puntos', 600) || [];
  const mesObjetivo = (desdeStr && hastaStr && desdeStr.slice(0, 7) === hastaStr.slice(0, 7)) ? desdeStr.slice(0, 7) : '';
  const items = [];
  let nombreDesdeItem = '';

  for (let i = 0; i < ledgerRows.length; i++) {
    const row = ledgerRows[i];
    if (!row || !row.ticket_id) continue;
    if (mesObjetivo && row.mes && String(row.mes).trim().slice(0, 7) !== mesObjetivo) continue;
    const pto = parsearNumeroReporte_(row.puntos);
    if (pto <= 0) continue;

    if (!coincideTecnicoReporte_(row.tecnico_id, row.tecnico_nombre, tecIdEfectivo, tecNomEfectivo, tecCedEfectiva)) continue;

    const rawFecha = row.fecha_cierre;
    const fechaStr = (typeof rawFecha === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawFecha))
      ? rawFecha.trim()
      : (normalizarFechaHoraBogota_(rawFecha) || String(rawFecha || '').trim());
    if (desdeStr || hastaStr) {
      const fDia = fechaStr.slice(0, 10);
      if (!fDia || fDia.length < 10) continue;
      if (desdeStr && fDia < desdeStr) continue;
      if (hastaStr && fDia > hastaStr) continue;
    }

    if (!nombreDesdeItem && row.tecnico_nombre) nombreDesdeItem = String(row.tecnico_nombre);
    items.push({
      asignacion_id: String(row.liquidacion_id || ('TK-' + row.ticket_id)),
      ticket_id: String(row.ticket_id),
      evento: 'CIERRE',
      puntos_otorgados: pto,
      fecha_cierre: fechaStr,
      actividad_nombre: String(row.actividad_nombre || 'Mantenimiento / Cierre Operativo'),
      tipo_ticket: String(row.tipo_ticket || 'CLIENTE'),
      entidad_nombre: String(row.entidad_nombre || 'Cliente General'),
      zona: String(row.zona || '—'),
      observacion: '',
      operador: String(row.operador || 'Sistema')
    });
  }

  items.sort((a, b) => (b.fecha_cierre > a.fecha_cierre ? 1 : (b.fecha_cierre < a.fecha_cierre ? -1 : 0)));

  const nombreTecnicoOficial = (tecCatRow && tecCatRow.nombre) || nombreDesdeItem || filtros.tecnicoNombre || '';
  const totalCent = items.reduce((acc, it) => acc + Math.round(Number(it.puntos_otorgados || 0) * 100), 0);
  const totalPuntos = Number((totalCent / 100).toFixed(2));
  const bonifMensual = calcularBonificacionMensualCOP_(totalPuntos, esPeriodoMensualBonificacion_(filtros.desde, filtros.hasta));

  const res = serializarParaCliente_(Object.assign({
    tecnicoId: tecIdEfectivo || tecIdStr,
    tecnicoNombre: nombreTecnicoOficial,
    desde: filtros.desde || '',
    hasta: filtros.hasta || '',
    totalTickets: items.length,
    totalPuntos: totalPuntos,
    promedio: items.length > 0 ? Number((totalPuntos / items.length).toFixed(2)) : 0,
    items: items
  }, bonifMensual));

  _memDetalleLiqCache[detCacheKey] = res;
  try {
    const c = CacheService.getScriptCache();
    if (c) {
      const j = JSON.stringify(res);
      if (j.length < 90000) {
        c.put(detCacheKey, j, 21600);
      } else if (typeof cachePutGrandes_ === 'function') {
        cachePutGrandes_(detCacheKey, res, 21600);
      }
    }
  } catch (_) {}

  return res;
}

function guardarEntidadAdmin(entidad, datos) {
  return conLock_(() => {
    const usuario = validarAccesoEntidadAdmin_(entidad);
    const config = ENTIDADES_ADMIN[entidad];
    if (!config) throw new Error('Entidad administrativa inválida.');
    if (!datos || typeof datos !== 'object') throw new Error('Datos inválidos.');
    if (entidad === 'Usuarios') {
      const rolNorm = String(datos.rol || '').trim().toUpperCase();
      if (rolNorm) {
        if (!ROLES.includes(rolNorm)) throw new Error('Rol inválido.');
        datos.rol = rolNorm;
      } else if (!datos.email) {
        throw new Error('Rol inválido.');
      }
    }
    if (entidad === 'Clientes' && datos.tecnologia !== undefined) {
      const tecUp = String(datos.tecnologia || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
      if (tecUp.includes('STARLINK')) {
        throw new Error('Regla de negocio: la tecnología STARLINK es exclusiva del catálogo Escuelas.');
      }
    }

    // Homologación canónica de unidades de materiales (UND / MTS / KIT) y zonas oficiales
    if (entidad === 'Materiales' && datos.unidad !== undefined) {
      const uRaw = String(datos.unidad || '').trim().toUpperCase();
      if (['U', 'UN', 'UNID', 'UNIDAD', 'UNIDADES', 'UND.'].includes(uRaw) || !uRaw) datos.unidad = 'UND';
      else if (['M', 'MT', 'MTS.', 'METRO', 'METROS'].includes(uRaw)) datos.unidad = 'MTS';
      else if (['KIT', 'KITS', 'JUEGO', 'JUEGOS'].includes(uRaw)) datos.unidad = 'KIT';
      else datos.unidad = uRaw;
    }
    ['zona', 'zona_cobertura', 'municipio'].forEach(campoGeo => {
      if (typeof datos[campoGeo] === 'string' && datos[campoGeo].trim()) {
        let gNorm = datos[campoGeo].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
        if (gNorm === 'EL CARMEN' || gNorm === 'CARMEN DE CHUCURI') gNorm = 'EL CARMEN DE CHUCURI';
        datos[campoGeo] = gNorm;
      }
    });

    if (entidad === 'Usuarios' && datos.email !== undefined) {
      const emVal = String(datos.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emVal)) throw new Error('Correo de usuario inválido.');
      datos.email = emVal;
      if (emVal === String(usuario.email || '').toLowerCase()) {
        if (String(datos.activo || 'SI').trim().toUpperCase() === 'NO') {
          throw new Error('No puede desactivar su propio usuario administrador.');
        }
        if (datos.rol && String(datos.rol).trim().toUpperCase() !== 'ADMIN') {
          throw new Error('No puede degradar su propio rol administrador.');
        }
      }
    }

    // Auto-precarga de usuario TECNICO al crear/editar un técnico con email (rol_tecnico.md §4.1)
    const precargarUsuarioTecnico_ = (emailTec, nombreTec) => {
      const em = String(emailTec || '').toLowerCase().trim();
      if (!em || !em.includes('@')) return;
      try {
        limpiarMemRowsCache_('Usuarios', false, true);
        const usrs = rows_('Usuarios') || [];
        const uExist = usrs.find(u => String(u.email || '').toLowerCase().trim() === em);
        if (!uExist) {
          // Solo ADMIN puede activar acceso inmediato; otros roles dejan el usuario precargado en 'NO'
          const activoIni = (usuario.rol === 'ADMIN') ? (String(datos.activo || 'SI').toUpperCase() === 'NO' ? 'NO' : 'SI') : 'NO';
          append_('Usuarios', {
            email: em,
            nombre: String(nombreTec || em.split('@')[0]).trim(),
            rol: 'TECNICO',
            activo: activoIni,
            fecha_creacion: new Date(),
            alerta_material_email: 'SI'
          });
          audit_(usuario, 'Usuarios', em, 'PRECARGA_TECNICO', 'rol', '', 'TECNICO', 'Auto-precarga desde catálogo Técnicos (activo=' + activoIni + ')');
          invalidarCacheEntidad_('Usuarios');
        } else if (datos.activo && String(uExist.rol || '').toUpperCase() === 'TECNICO') {
          const nuevoEstadoAct = String(datos.activo).toUpperCase().trim() === 'NO' ? 'NO' : 'SI';
          if (String(uExist.activo || '').toUpperCase().trim() !== nuevoEstadoAct) {
            if (usuario.rol === 'ADMIN' || nuevoEstadoAct === 'NO') {
              update_('Usuarios', uExist._row, { activo: nuevoEstadoAct });
              audit_(usuario, 'Usuarios', em, 'SYNC_ESTADO_TECNICO', 'activo', uExist.activo, nuevoEstadoAct, 'Sincronización desde catálogo Técnicos');
              invalidarCacheEntidad_('Usuarios');
            }
          }
        }
      } catch (ePrec) {}
    };

    const clave = config.clave;
    let existente = null;
    if (datos[clave]) {
      existente = leerFilaPorIdO1_(entidad, clave, datos[clave]);
      if (!existente && entidad === 'Usuarios') {
        const emLookup = String(datos.email || '').trim().toLowerCase();
        limpiarMemRowsCache_('Usuarios', false, true);
        existente = (rows_('Usuarios') || []).find(r => String(r.email || '').trim().toLowerCase() === emLookup) || null;
      }
    }

    if (entidad === 'Usuarios' && datos.pin !== undefined && datos.pin !== null) {
      const pinRaw = String(datos.pin).trim();
      if (!pinRaw) {
        delete datos.pin;
      } else if (!/^(hmac|sha256)\$/i.test(pinRaw) && typeof hashPasswordSeguro_ === 'function') {
        datos.pin = hashPasswordSeguro_(pinRaw);
      } else {
        datos.pin = pinRaw;
      }
    }

    if (existente) {
      const updatesAdmin = {};
      const lotesAudit = [];
      config.campos.forEach(campo => {
        if (campo !== clave && datos[campo] !== undefined && String(existente[campo]) !== String(datos[campo])) {
          if (entidad === 'Usuarios' && (campo === 'pin' || campo === 'password') && String(datos[campo]).trim() === '') return;
          updatesAdmin[campo] = datos[campo];
          const esSecreto = (entidad === 'Usuarios' && (campo === 'pin' || campo === 'password' || campo === 'clave'));
          lotesAudit.push({
            campo: campo,
            antes: esSecreto ? (existente[campo] ? '***' : '') : existente[campo],
            despues: esSecreto ? '***' : datos[campo]
          });
        }
      });
      if (Object.keys(updatesAdmin).length > 0) {
        update_(entidad, existente._row, updatesAdmin);
        auditLote_(usuario, entidad, existente[clave], 'ACTUALIZACION_ADMIN', lotesAudit, datos.motivo || 'Actualización administrativa');
      }
      if (entidad === 'Tecnicos' && datos.email) precargarUsuarioTecnico_(datos.email, datos.nombre || existente.nombre);
      if ((entidad === 'Usuarios' || entidad === 'Tecnicos') && typeof invalidarCacheUsuario_ === 'function') {
        if (datos.email) invalidarCacheUsuario_(datos.email);
        if (existente.email && String(existente.email).toLowerCase().trim() !== String(datos.email || '').toLowerCase().trim()) {
          invalidarCacheUsuario_(existente.email);
        }
      }
      
      // Propagar cambios a tickets e histórico del cliente / entidad
      let ticketsSinc = 0;
      if (['Clientes', 'Escuelas', 'Infraestructura'].includes(entidad)) {
        ticketsSinc = propagarCambiosEntidadATickets_(usuario, entidad, existente[clave], existente, datos);
      }

      invalidarCacheEntidad_(entidad);
      return { ok: true, id: existente[clave], accion: 'actualizado', ticketsSincronizados: ticketsSinc };
    }

    if (entidad === 'Usuarios' && !datos.email) throw new Error('El correo del usuario es obligatorio.');
    if (entidad !== 'Usuarios') datos[clave] = id_(config.prefijo, entidad, clave);
    datos.activo = datos.activo || 'SI';
    if (config.campos.includes('fecha_creacion')) datos.fecha_creacion = new Date();
    append_(entidad, datos);
    audit_(usuario, entidad, datos[clave], 'CREACION_ADMIN', '', '', '', datos.motivo || 'Creación administrativa');
    if (entidad === 'Tecnicos' && datos.email) precargarUsuarioTecnico_(datos.email, datos.nombre);
    if ((entidad === 'Usuarios' || entidad === 'Tecnicos') && typeof invalidarCacheUsuario_ === 'function') {
      invalidarCacheUsuario_(datos.email);
    }
    invalidarCacheEntidad_(entidad);
    return { ok: true, id: datos[clave], accion: 'creado' };
  });
}

function desactivarEntidadAdmin(entidad, id, motivo) {
  return conLock_(() => {
    const usuario = validarAccesoEntidadAdmin_(entidad);
    const config = ENTIDADES_ADMIN[entidad];
    if (!config || !id) throw new Error('Entidad o identificador inválido.');
    const registro = leerFilaPorIdO1_(entidad, config.clave, id);
    if (!registro) throw new Error('Registro no encontrado.');
    if (entidad === 'Usuarios' && String(registro.email).toLowerCase() === usuario.email) throw new Error('No puede desactivar su propio usuario administrador.');
    update_(entidad, registro._row, { activo: 'NO' });
    audit_(usuario, entidad, id, 'BAJA_LOGICA', 'activo', registro.activo, 'NO', motivo || 'Baja administrativa');
    if (entidad === 'Tecnicos' && registro.email) {
      try {
        limpiarMemRowsCache_('Usuarios', false, true);
        const emTarget = String(registro.email || '').toLowerCase().trim();
        const uTec = (rows_('Usuarios') || []).find(u => String(u.email || '').toLowerCase().trim() === emTarget);
        if (uTec && String(uTec.rol || '').toUpperCase().trim() === 'TECNICO' && emTarget !== String(usuario.email || '').toLowerCase().trim()) {
          update_('Usuarios', uTec._row, { activo: 'NO' });
          audit_(usuario, 'Usuarios', emTarget, 'BAJA_LOGICA_AUTO', 'activo', uTec.activo, 'NO', motivo || 'Baja automática al desactivar Técnico');
          invalidarCacheEntidad_('Usuarios');
        }
      } catch (_) {}
    }
    if ((entidad === 'Usuarios' || entidad === 'Tecnicos') && typeof invalidarCacheUsuario_ === 'function') {
      invalidarCacheUsuario_(registro.email);
    }
    invalidarCacheEntidad_(entidad);
    return { ok: true };
  });
}

function listarEntidadAdminPaginado(entidad, opciones) {
  validarAccesoEntidadAdmin_(entidad);
  if (!ENTIDADES_ADMIN[entidad]) throw new Error('Entidad administrativa inválida.');
  const op = opciones || {};
  const limite = Math.min(Math.max(1, Number(op.limite) || 20), 250);
  const busqueda = normalizarBusqueda_(op.buscar);
  const zona = String(op.zona || '').toUpperCase().trim();
  const municipio = String(op.municipio || '').toUpperCase().trim();
  const especifico = String(op.especifico || '').toUpperCase().trim();
  const inactivos = !!op.inactivos;

  // 1. Lectura cacheada por fragmentos (>100KB) o en memoria de ejecución vía rows_().
  let registros = (typeof _memRowsCache_ !== 'undefined' && _memRowsCache_[entidad])
    ? _memRowsCache_[entidad]
    : (typeof cacheGetGrandes_ === 'function' ? cacheGetGrandes_('rows_admin_v1_' + entidad) : null);
  if (!Array.isArray(registros)) {
    registros = tableCachedO1_(entidad, 300);
    if (Array.isArray(registros) && registros.length > 0 && typeof cachePutGrandes_ === 'function') {
      cachePutGrandes_('rows_admin_v1_' + entidad, registros, 600);
    }
  }
  registros = Array.isArray(registros) ? registros.slice() : [];

  if (registros.length === 0) {
    return serializarParaCliente_({ registros: [], total: 0, limite: limite, pagina: 1, paginas: 1, zonas: [], municipios: [], especificos: [], esRecientes: true });
  }

  // 2. Zonas / municipios / específicos: cacheados por entidad en CacheService (invalidados en invalidarCacheEntidad_)
  let metadatos = null;
  const metaKeyAdmin = 'meta_admin_v1_' + entidad;
  try {
    const cM = CacheService.getScriptCache();
    const rawM = cM ? cM.get(metaKeyAdmin) : null;
    if (rawM) {
      const parsedM = JSON.parse(rawM);
      if (parsedM && Array.isArray(parsedM.zonas)) metadatos = parsedM;
    }
  } catch (_) {}
  if (!metadatos) {
    metadatos = metadatosDeFilas_(entidad, registros);
    try {
      const cM = CacheService.getScriptCache();
      if (cM) {
        const jM = JSON.stringify(metadatos);
        if (jM.length < 90000) cM.put(metaKeyAdmin, jM, 600);
      }
    } catch (_) {}
  }

  // 3. Inactivos: solo registros activos cuando no se piden inactivos
  if (!inactivos) {
    registros = registros.filter(r => r.activo === undefined || String(r.activo == null ? '' : r.activo).trim().toUpperCase() === 'SI');
  }

  // 2.b Texto libre: SOLO la whitelist de ID+nombre (MAPA_TEXTO_ENTIDAD_) + normalizarBusqueda_().
  //    Mismos campos y misma normalización que el campo `t` del índice para que los conteos cuadren.
  if (busqueda) {
    registros = registros.filter(r => normalizarBusqueda_(textoBusquedaFila_(entidad, r)).indexOf(busqueda) >= 0);
  }

  // 2.c Zona (case-insensitive con trim, igual que el índice)
  const zonaActiva = zona && zona !== 'TODAS' && zona !== 'TODAS LAS ZONAS';
  if (zonaActiva) {
    registros = registros.filter(r => String(valorZonaEntidad_(entidad, r)).toUpperCase() === zona);
  }

  // 2.c-bis Municipio y filtro específico (opcionales, misma regla case-insensitive + trim)
  const campoEspecifico = MAPA_FILTROS_ENTIDAD_[entidad] || '';
  if (municipio && entidadTieneMunicipio_(entidad)) {
    registros = registros.filter(r => String(r.municipio == null ? '' : r.municipio).trim().toUpperCase() === municipio);
  }
  if (especifico && campoEspecifico) {
    registros = registros.filter(r => String(r[campoEspecifico] == null ? '' : r[campoEspecifico]).trim().toUpperCase() === especifico);
  }

  // 2.d Orden por _row descendente: O(N) con reverse() si ya viene ascendente, o sort() como fallback
  let esAsc = true;
  for (let i = 1; i < registros.length; i++) {
    if (Number(registros[i]._row || 0) < Number(registros[i - 1]._row || 0)) { esAsc = false; break; }
  }
  if (esAsc) registros.reverse();
  else registros.sort((a, b) => Number(b._row || 0) - Number(a._row || 0));
  const total = registros.length;
  const paginas = Math.max(1, Math.ceil(total / limite));
  const paginaSolicitada = Math.max(1, Number(op.pagina) || 1);
  const pagina = Math.min(paginaSolicitada, paginas);
  registros = registros.slice((pagina - 1) * limite, (pagina - 1) * limite + limite);

  // Especial Técnicos: anexar puntaje acumulado alineado con Bonificaciones (deduplicado, tickets Cerrado no internos)
  if (entidad === 'Tecnicos' && registros.length > 0) {
    let puntajes = null;
    try { const hit = CacheService.getScriptCache().get('puntajes_tecnicos'); if (hit) puntajes = JSON.parse(hit); } catch (e) {}
    if (!puntajes) {
      puntajes = {};
      try {
        const resPts = calcularAcumuladoPuntosReporte_({});
        (resPts || []).forEach(row => {
          if (row && row.tecnicoId) puntajes[row.tecnicoId] = Number(row.puntos || 0);
        });
      } catch (_) {}
      try { CacheService.getScriptCache().put('puntajes_tecnicos', JSON.stringify(puntajes), 300); } catch (e) {}
    }
    registros.forEach(r => { r.puntaje_actual = puntajes[r.tecnico_id] || 0; });
  }

  // Seguridad: nunca exponer hashes/PIN/contraseñas en listarEntidadAdminPaginado('Usuarios')
  if (entidad === 'Usuarios' && registros.length > 0) {
    registros = registros.map(r => {
      const copia = Object.assign({}, r);
      copia.tiene_pin = Boolean(String(r.pin || r.password || r.clave || r.password_hash || '').trim());
      delete copia.pin;
      delete copia.password;
      delete copia.clave;
      delete copia.contrasena;
      delete copia.password_hash;
      return copia;
    });
  }

  return serializarParaCliente_({
    registros: registros,
    total: total,
    limite: limite,
    pagina: pagina,
    paginas: paginas,
    zonas: metadatos.zonas,
    municipios: metadatos.municipios,
    especificos: metadatos.especificos,
    esRecientes: (!busqueda && !inactivos && (!zona || zona === 'TODAS') && !municipio && !especifico)
  });
}

function invalidarPuntajesTecnicos_(){
  _memReportePuntosCache = {};
  try { CacheService.getScriptCache().remove('puntajes_tecnicos'); } catch (e) {}
}

/**
 * Endpoint administrativo para invocar la actualización estructural de la BD
 * desde la interfaz web o consola por usuarios con rol ADMIN.
 */
function actualizarBaseDeDatosAdmin() {
  permitir_(['ADMIN']);
  return actualizarBaseDeDatos();
}

/**
 * Propaga los cambios de una entidad (Cliente, Escuela, Torre) a todos sus tickets e histórico.
 * Mantiene la integridad referencial y sincroniza en cascada el nombre y datos de contacto.
 */
function actualizarFilasEnBloqueO1_(nombreHoja, cambiosLista) {
  if (!Array.isArray(cambiosLista) || !cambiosLista.length) return;
  const sanit = typeof sanitizarCeldaSheet_ === 'function' ? sanitizarCeldaSheet_ : (v => v);
  if (cambiosLista.length <= 3) {
    for (let i = 0; i < cambiosLista.length; i++) {
      const it = cambiosLista[i];
      let targetRow = it.row;
      if (it.pkField && it.pkValue && typeof leerFilaPorIdO1_ === 'function') {
        const viva = leerFilaPorIdO1_(nombreHoja, it.pkField, it.pkValue);
        if (!viva || !viva._row) continue;
        targetRow = viva._row;
      }
      update_(nombreHoja, targetRow, it.updates);
    }
    return;
  }
  const sh = sh_(nombreHoja);
  const headers = obtenerHeadersHoja_(nombreHoja);
  const lr = sh.getLastRow();
  const lc = (headers && headers.length) ? headers.length : sh.getLastColumn();
  if (lr < 2 || lc < 1 || !headers || !headers.length) return;

  const mapaCol = {};
  headers.forEach((h, idx) => {
    const rawH = String(h || '').trim();
    mapaCol[rawH] = idx;
    mapaCol[rawH.toLowerCase()] = idx;
    const mapped = nuevaCol_(rawH);
    if (mapped) mapaCol[mapped] = idx;
  });

  const rango = sh.getRange(2, 1, lr - 1, lc);
  const matriz = rango.getValues();
  const mapaPkFila = {};
  let ultimoPkCol = -1;

  const filasModSet = new Set();
  for (let i = 0; i < cambiosLista.length; i++) {
    const item = cambiosLista[i];
    let idxMatriz = Number(item.row) - 2;
    if (item.pkField && item.pkValue) {
      const pkCol = mapaCol[item.pkField] !== undefined ? mapaCol[item.pkField] : mapaCol[String(item.pkField).toLowerCase()];
      if (pkCol !== undefined) {
        const pkStr = String(item.pkValue).trim();
        const pkActualEnIdx = (idxMatriz >= 0 && idxMatriz < matriz.length) ? String(matriz[idxMatriz][pkCol] == null ? '' : matriz[idxMatriz][pkCol]).trim() : '';
        if (pkActualEnIdx !== pkStr) {
          if (ultimoPkCol !== pkCol) {
            for (let r = 0; r < matriz.length; r++) {
              const v = String(matriz[r][pkCol] == null ? '' : matriz[r][pkCol]).trim();
              if (v) mapaPkFila[pkCol + '|' + v] = r;
            }
            ultimoPkCol = pkCol;
          }
          const idxLive = mapaPkFila[pkCol + '|' + pkStr];
          if (idxLive === undefined) continue;
          idxMatriz = idxLive;
        }
      }
    }
    if (idxMatriz < 0 || idxMatriz >= matriz.length) continue;
    const fila = matriz[idxMatriz];
    const upd = item.updates || {};
    let rowChanged = false;
    Object.keys(upd).forEach(k => {
      if (upd[k] === undefined) return;
      const colIdx = mapaCol[k] !== undefined ? mapaCol[k] : mapaCol[k.toLowerCase()];
      if (colIdx !== undefined) {
        const valSaneado = sanit(upd[k]);
        if (fila[colIdx] !== valSaneado) {
          fila[colIdx] = valSaneado;
          rowChanged = true;
        }
      }
    });
    if (rowChanged) filasModSet.add(idxMatriz);
  }
  if (filasModSet.size > 0) {
    const indicesOrd = Array.from(filasModSet).sort((a, b) => a - b);
    let blkStart = indicesOrd[0];
    let blkEnd = indicesOrd[0];
    const escribirBloque_ = (startIdx, endIdx) => {
      const subRows = [];
      for (let r = startIdx; r <= endIdx; r++) {
        subRows.push(matriz[r].map(c => sanit(c)));
      }
      sh.getRange(2 + startIdx, 1, subRows.length, lc).setValues(subRows);
    };
    for (let i = 1; i < indicesOrd.length; i++) {
      if (indicesOrd[i] === blkEnd + 1) {
        blkEnd = indicesOrd[i];
      } else {
        escribirBloque_(blkStart, blkEnd);
        blkStart = indicesOrd[i];
        blkEnd = indicesOrd[i];
      }
    }
    escribirBloque_(blkStart, blkEnd);
    limpiarMemRowsCache_(nombreHoja, false, false);
    invalidarVersionEstado_();
  }
}

function propagarCambiosEntidadATickets_(usuario, entidad, idEntidad, existente, datos) {
  if (!['Clientes', 'Escuelas', 'Infraestructura'].includes(entidad)) return 0;
  const idStr = String(idEntidad || '').trim();
  if (!idStr) return 0;

  let campoNombre = 'nombre_completo';
  let tipoEntidadEsperado = 'CLIENTE';
  if (entidad === 'Escuelas') {
    campoNombre = 'sede';
    tipoEntidadEsperado = 'ESCUELA';
  } else if (entidad === 'Infraestructura') {
    campoNombre = 'nombre';
    tipoEntidadEsperado = 'INFRAESTRUCTURA';
  }

  const viejoNombre = String(existente[campoNombre] || existente.nombre || '').trim();
  const nuevoNombre = datos[campoNombre] !== undefined ? String(datos[campoNombre]).trim() : viejoNombre;
  const nombreCambio = Boolean(nuevoNombre && nuevoNombre !== viejoNombre);

  const viejoMunicipio = String(existente.municipio || '').trim();
  const nuevoMunicipio = datos.municipio !== undefined ? String(datos.municipio).trim() : viejoMunicipio;
  const municipioCambio = Boolean(nuevoMunicipio && nuevoMunicipio.toLowerCase() !== viejoMunicipio.toLowerCase());

  if (!nombreCambio && !municipioCambio) return 0;

  const norm = s => String(s == null ? '' : s).toLowerCase().trim();
  const idBuscado = norm(idStr);
  const nomViejoBuscado = norm(viejoNombre);
  const munViejoNorm = norm(viejoMunicipio);
  const ahoraProp = new Date();
  const actorProp = (usuario && (usuario.email || usuario.nombre)) || 'ADMIN';

  limpiarMemRowsCache_('Tickets', false, true);
  const tickets = rows_('Tickets') || [];
  const lotesUpdTickets = [];
  const lotesAuditTickets = [];
  const cerradosAfec = [];

  for (let i = 0; i < tickets.length; i++) {
    const t = tickets[i];
    if (!t || !t.ticket_id || !t._row) continue;

    const tipoEntTk = String(t.tipo_entidad || (typeof tipoTicketInferido_ === 'function' ? tipoTicketInferido_(t) : '') || '').toUpperCase().trim();
    if (tipoEntTk && tipoEntTk !== tipoEntidadEsperado) continue;

    const tEntId = norm(t.entidad_id);
    const tEntNom = norm(t.entidad_nombre);

    // Match por ID siempre prioritario; match por nombre ÚNICAMENTE en tickets legacy sin entidad_id
    const coincide = (tEntId && tEntId === idBuscado) || (!tEntId && nomViejoBuscado && tEntNom === nomViejoBuscado);
    if (!coincide) continue;

    const estTkU = String(t.estado || t.Estado || '').trim().toUpperCase();
    const esTerminal = (estTkU === 'CERRADO' || estTkU === 'CANCELADO');

    const updates = {};
    if (nombreCambio && t.entidad_nombre !== nuevoNombre) {
      updates.entidad_nombre = nuevoNombre;
    }
    if (municipioCambio && norm(t.direccion_servicio) !== norm(nuevoMunicipio)) {
      const dirActualNorm = norm(t.direccion_servicio);
      if (!dirActualNorm || (munViejoNorm && dirActualNorm === munViejoNorm)) {
        updates.direccion_servicio = nuevoMunicipio.toLowerCase();
      }
    }
    if (!tEntId) {
      updates.entidad_id = idStr;
    }

    if (Object.keys(updates).length > 0) {
      if (String(t.estado || '').trim().toUpperCase() === 'CERRADO') {
        cerradosAfec.push(String(t.ticket_id).trim());
      }
      if (!esTerminal) updates.fecha_actualizacion = ahoraProp;
      updates.actualizado_por = actorProp;
      lotesUpdTickets.push({ row: t._row, pkField: 'ticket_id', pkValue: t.ticket_id, updates: updates });

      if (nombreCambio) {
        lotesAuditTickets.push({
          cambio_id: Utilities.getUuid(),
          fecha: ahoraProp,
          usuario_email: actorProp,
          entidad: 'Tickets',
          entidad_id: t.ticket_id,
          accion: 'PROPAGACION_ENTIDAD',
          campo: 'entidad_nombre',
          valor_anterior: String(t.entidad_nombre || ''),
          valor_nuevo: nuevoNombre,
          detalle: 'Sincronización por edición en ' + entidad + ' #' + idStr
        });
      }
      if (municipioCambio && updates.direccion_servicio) {
        lotesAuditTickets.push({
          cambio_id: Utilities.getUuid(),
          fecha: ahoraProp,
          usuario_email: actorProp,
          entidad: 'Tickets',
          entidad_id: t.ticket_id,
          accion: 'PROPAGACION_ENTIDAD',
          campo: 'direccion_servicio',
          valor_anterior: String(t.direccion_servicio || ''),
          valor_nuevo: updates.direccion_servicio,
          detalle: 'Actualización de municipio en ' + entidad + ' #' + idStr
        });
      }
    }
  }
  const sincronizados = lotesUpdTickets.length;
  if (sincronizados > 0) {
    actualizarFilasEnBloqueO1_('Tickets', lotesUpdTickets);
    if (lotesAuditTickets.length) appendLote_('Registro_Cambios', lotesAuditTickets);
    SpreadsheetApp.flush();
    if (typeof limpiarMemRowsCache_ === 'function') limpiarMemRowsCache_('Tickets', false, true);
    try {
      if (cerradosAfec.length > 0) {
        if (cerradosAfec.length > 20 && typeof reconstruirLedgerBonificaciones_ === 'function') {
          reconstruirLedgerBonificaciones_(false);
        } else if (typeof sincronizarLedgerBonificacionTicket_ === 'function') {
          cerradosAfec.forEach(tkIdSync => sincronizarLedgerBonificacionTicket_(tkIdSync));
        }
      }
    } catch (_) {}
  }

  // Propagación en cascada en bloque de renombres de Nodos/Torres en Clientes, Escuelas y Frecuencias
  if (entidad === 'Infraestructura' && nombreCambio) {
    try {
      limpiarMemRowsCache_('Clientes', false, true);
      const clis = rows_('Clientes') || [];
      const updClis = [];
      clis.forEach(c => {
        if (c._row && norm(c.nodo) === nomViejoBuscado) updClis.push({ row: c._row, pkField: 'cliente_id', pkValue: c.cliente_id, updates: { nodo: nuevoNombre } });
      });
      if (updClis.length) actualizarFilasEnBloqueO1_('Clientes', updClis);

      limpiarMemRowsCache_('Escuelas', false, true);
      const escs = rows_('Escuelas') || [];
      const updEscs = [];
      escs.forEach(e => {
        if (e._row && norm(e.nodo) === nomViejoBuscado) updEscs.push({ row: e._row, pkField: 'escuela_id', pkValue: e.escuela_id, updates: { nodo: nuevoNombre } });
      });
      if (updEscs.length) actualizarFilasEnBloqueO1_('Escuelas', updEscs);

      limpiarMemRowsCache_('Frecuencias_Nodos', false, true);
      const frqs = rows_('Frecuencias_Nodos') || [];
      const updFrqs = [];
      frqs.forEach(f => {
        if (f._row && norm(f.nodo_nombre) === nomViejoBuscado) {
          updFrqs.push({ row: f._row, pkField: 'frecuencia_id', pkValue: f.frecuencia_id, updates: { nodo_nombre: nuevoNombre, fecha_actualizacion: ahoraProp, actualizado_por: usuario.email || 'ADMIN' } });
        }
      });
      if (updFrqs.length) actualizarFilasEnBloqueO1_('Frecuencias_Nodos', updFrqs);

      invalidarCacheEntidad_('Clientes');
      invalidarCacheEntidad_('Escuelas');
      invalidarCacheEntidad_('Frecuencias_Nodos');
    } catch (errCascada) {
      console.warn('[propagarCambiosEntidadATickets_] Error en cascada de nodos:', errCascada);
    }
  }

  try {
    if (typeof invalidarCacheProgramacion_ === 'function') {
      invalidarCacheProgramacion_();
    }
    const cache = CacheService.getScriptCache();
    if (cache) {
      cache.removeAll([
        'prog_default',
        'mapa_zonas_entidades',
        'mapa_telefonos_entidades',
        'mapa_telefonos_entidades_v2',
        'cat_activos_' + entidad
      ]);
    }
  } catch (_) {}

  return sincronizados;
}

/* --- SOURCE: Consultas_Catalogos.gs --- */
/**
 * Consultas_Catalogos.gs — Catálogos maestros, nodos de infraestructura y caché script.
 * Módulo desacoplado de Consultas (SRP). Manejo optimizado de entidades y listas.
 */

function catalogoActivo_(hoja){
  const cacheKey = 'cat_activos_' + hoja;
  try {
    if (typeof cacheGetGrandes_ === 'function') {
      const hit = cacheGetGrandes_(cacheKey);
      if (hit && Array.isArray(hit)) return hit;
    } else {
      const cache = CacheService.getScriptCache();
      const hit = cache ? cache.get(cacheKey) : null;
      if (hit) return JSON.parse(hit);
    }
  } catch (e) {}

  let regs = tableCachedO1_(hoja, 300).filter(x => String(x.activo == null ? '' : x.activo).trim().toUpperCase() === 'SI');
  if (hoja === 'Materiales') {
    regs = regs.map(m => ({
      material_id: m.material_id,
      nombre: m.nombre,
      tipo: m.tipo,
      referencia: m.referencia,
      marca: m.marca,
      unidad: m.unidad,
      activo: m.activo
    }));
  } else if (hoja === 'Tecnicos') {
    regs = regs.map(t => ({
      tecnico_id: t.tecnico_id,
      nombre: t.nombre,
      email: t.email,
      celular: t.celular,
      zona_cobertura: t.zona_cobertura || t.zona || '',
      zona: t.zona_cobertura || t.zona || '',
      especialidad: t.especialidad,
      activo: t.activo
    }));
  } else if (hoja === 'Infraestructura') {
    regs = regs.map(inf => ({
      infra_id: inf.infra_id || '',
      nombre: String(inf.nombre || '').trim(),
      municipio: String(inf.municipio || '').trim(),
      zona: String(inf.zona || '').trim(),
      tipo: String(inf.infraestructura || 'Nodo / Torre').trim(),
      contratista: String(inf.contratista || '').trim(),
      depende_de: String(inf.depende_de || '').trim(),
      activo: inf.activo
    })).filter(n => n.nombre !== '');
    regs.sort((a, b) => a.nombre.localeCompare(b.nombre));
  } else if (hoja === 'Usuarios') {
    regs = regs.map(u => ({
      email: String(u.email || '').trim().toLowerCase(),
      nombre: String(u.nombre || '').trim(),
      rol: String(u.rol || '').trim()
    }));
  }

  try {
    if (typeof cachePutGrandes_ === 'function') {
      cachePutGrandes_(cacheKey, regs, 1800);
    }
  } catch (e) {}

  return regs;
}

function obtenerVersionEstado() {
  usuario_();
  try {
    const cache = CacheService.getScriptCache();
    const hit = cache ? cache.get('version_estado') : null;
    if (hit) {
      return serializarParaCliente_({ ok: true, version: hit, timestamp: Date.now() });
    }
    const shAud = ss_().getSheetByName('Registro_Cambios') || ss_().getSheetByName('Auditoria');
    const shTk = ss_().getSheetByName('Tickets');
    const rAud = shAud ? shAud.getLastRow() : 0;
    const rTk = shTk ? shTk.getLastRow() : 0;
    const version = rAud + '_' + rTk;
    if (cache) cache.put('version_estado', version, 60);
    return serializarParaCliente_({
      ok: true,
      version: version,
      timestamp: Date.now()
    });
  } catch (e) {
    return serializarParaCliente_({ ok: false, version: String(Date.now()) });
  }
}


function obtenerNodosInfraestructura() {
  permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION', 'SOPORTE', 'NOC']);
  return serializarParaCliente_(catalogoActivo_('Infraestructura'));
}

// ============================================================
// CACHÉ DISTRIBUIDO EN CHUNKS (< 90KB) PARA GAS CACHESERVICE
// Supera el límite estricto de 100KB de Apps Script dividiendo
// payloads grandes en fragmentos y leyéndolos en batch vía getAll().
// ============================================================
function cachePutGrandes_(key, obj, ttlSegundos) {
  try {
    const cache = CacheService.getScriptCache();
    if (!cache) return;
    const json = JSON.stringify(obj);
    const comp = typeof comprimirCacheStr_ === 'function' ? comprimirCacheStr_(json) : { gz: false, data: json };
    const payloadStr = comp.data;
    const CHUNK_SIZE = comp.gz ? 85000 : 60000;
    const chunks = Math.ceil(payloadStr.length / CHUNK_SIZE);
    if (chunks > 25) return;
    const lote = {};
    lote[key + '_chunks'] = String(chunks);
    lote[key + '_gz'] = comp.gz ? '1' : '0';
    for (let i = 0; i < chunks; i++) {
      lote[key + '_' + i] = payloadStr.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    }
    cache.putAll(lote, ttlSegundos || 1800);
  } catch (e) {
    Logger.log('[-] Error cachePutGrandes_: ' + e.message);
  }
}

function cacheGetGrandes_(key) {
  try {
    const cache = CacheService.getScriptCache();
    if (!cache) return null;
    const metaParts = cache.getAll([key + '_chunks', key + '_gz']);
    const numChunksStr = metaParts[key + '_chunks'];
    if (!numChunksStr) return null;
    const chunks = Number(numChunksStr);
    if (!chunks || chunks > 25) return null;
    const keys = [];
    for (let i = 0; i < chunks; i++) keys.push(key + '_' + i);
    const res = cache.getAll(keys);
    let payloadStr = '';
    for (let i = 0; i < chunks; i++) {
      const part = res[key + '_' + i];
      if (!part) return null;
      payloadStr += part;
    }
    const esGz = metaParts[key + '_gz'] === '1';
    const rawJson = (esGz && typeof descomprimirCacheStr_ === 'function')
      ? descomprimirCacheStr_(payloadStr, true)
      : payloadStr;
    if (!rawJson) return null;
    return JSON.parse(rawJson);
  } catch (e) {
    return null;
  }
}

function invalidarCacheGrandes_(key) {
  try {
    const cache = CacheService.getScriptCache();
    if (!cache) return;
    const keys = [key + '_chunks', key + '_gz'];
    for (let i = 0; i < 25; i++) keys.push(key + '_' + i);
    cache.removeAll(keys);
  } catch (e) {}
}

let _memMaestroEntidades = null;
let _memMaestroZonas = null;

function expandirMapaEntidades_(lista) {
  const m = {};
  const setZonas = {};
  for (let i = 0; i < lista.length; i++) {
    const item = lista[i];
    // [prefijo, id, zona, lat, lng, tel, telResp, nomResp, carResp, nom]
    const prefijo = item[0];
    const id = item[1];
    const z = item[2] || '';
    const lat = item[3] || '';
    const lng = item[4] || '';
    const tel = item[5] || '';
    const telResp = item[6] || '';
    const nomResp = item[7] || '';
    const carResp = item[8] || '';
    const nom = item[9] || '';

    if (z && z !== 'N/A' && z !== 'SIN ZONA') setZonas[z.toUpperCase()] = 1;

    const datos = {
      zona: z,
      latitud: lat,
      longitud: lng,
      telefono: tel,
      telefono_respaldo: telResp,
      contacto_respaldo_nombre: nomResp,
      contacto_respaldo_cargo: carResp
    };

    const idUpper = id.toUpperCase();
    if (prefijo === 'CLIENTE') {
      m['CLIENTE_' + id] = datos;
      m['CLIENTE_' + idUpper] = datos;
      m['CLIENTES_' + id] = datos;
      m['CLIENTES_' + idUpper] = datos;
    } else if (prefijo === 'ESCUELA') {
      m['ESCUELA_' + id] = datos;
      m['ESCUELA_' + idUpper] = datos;
      m['ESCUELAS_' + id] = datos;
      m['ESCUELAS_' + idUpper] = datos;
    } else if (prefijo === 'INFRAESTRUCTURA') {
      m['INFRAESTRUCTURA_' + id] = datos;
      m['INFRAESTRUCTURA_' + idUpper] = datos;
      m['INFRA_' + id] = datos;
      m['INFRA_' + idUpper] = datos;
    }

    m['ID_' + id] = datos;
    m['ID_' + idUpper] = datos;
    m[id] = datos;

    if (nom) {
      const nNorm = (item[10] !== undefined) ? item[10] : normalizarBusqueda_(nom);
      if (nNorm) m['NOM_' + nNorm] = datos;
    }
  }
  return { mapa: m, zonas: Object.keys(setZonas).sort() };
}

// FUENTE ÚNICA MAESTRA DE ENTIDADES (ZONAS, COORDENADAS Y CONTACTOS)
// Carga en 3 lecturas por rango exacto (en vez de 50+ llamadas individuales) y
// almacena en caché distribuido de 30 min. Expansión ultra-rápida en RAM (< 15 ms).
function maestroEntidades_() {
  if (_memMaestroEntidades) return _memMaestroEntidades;

  const cacheKey = 'maestro_entidades_v5';
  let lista = cacheGetGrandes_(cacheKey);

  if (!lista || !Array.isArray(lista) || !lista.length) {
    lista = [];

    const leerHoja = (hoja, prefijo, colId, colsTel, colsZona, colNom, colSede) => {
      const filas = tableCachedO1_(hoja, 300);
      if (!filas || !filas.length) return;

      const strCol = (r, c) => {
        if (!c || !r) return '';
        if (r[c] !== undefined && r[c] !== null && r[c] !== '') return String(r[c]).trim();
        const cLow = String(c).toLowerCase();
        if (r[cLow] !== undefined && r[cLow] !== null && r[cLow] !== '') return String(r[cLow]).trim();
        return '';
      };

      for (let f = 0; f < filas.length; f++) {
        const fila = filas[f];
        const id = strCol(fila, colId);
        if (!id) continue;

        let z = '';
        for (let k = 0; k < colsZona.length && !z; k++) {
          z = strCol(fila, colsZona[k]);
        }
        const lat = strCol(fila, 'latitud');
        const lng = strCol(fila, 'longitud');
        let tel = '';
        for (let k = 0; k < colsTel.length && !tel; k++) {
          tel = strCol(fila, colsTel[k]);
        }
        const telResp = strCol(fila, 'telefono_respaldo');
        const respNom = strCol(fila, 'contacto_respaldo_nombre');
        const respCar = strCol(fila, 'contacto_respaldo_cargo');

        let nom = '';
        const nPrincipal = strCol(fila, colNom);
        const nSede = strCol(fila, colSede);
        if (prefijo === 'ESCUELA') nom = nSede || nPrincipal;
        else if (nPrincipal && nSede) nom = nPrincipal + ' - ' + nSede;
        else nom = nPrincipal || nSede;

        const nNorm = nom ? normalizarBusqueda_(nom) : '';
        lista.push([prefijo, id, z, lat, lng, tel, telResp, respNom, respCar, nom, nNorm]);
      }
    };

    leerHoja('Clientes', 'CLIENTE', 'cliente_id', ['telefono', 'celular', 'telefono_contacto'], ['zona'], 'nombre_completo', null);
    leerHoja('Escuelas', 'ESCUELA', 'escuela_id', ['telefono', 'celular', 'telefono_contacto'], ['zona', 'zona_sede'], 'establecimiento', 'sede');
    leerHoja('Infraestructura', 'INFRAESTRUCTURA', 'infra_id', ['telefono_contacto', 'telefono', 'celular'], ['zona'], 'nombre', null);

    cachePutGrandes_(cacheKey, lista, 1800);
  }

  const exp = expandirMapaEntidades_(lista);
  _memMaestroEntidades = exp.mapa;
  _memMaestroZonas = exp.zonas;
  return exp.mapa;
}

function mapaZonasEntidades_() {
  return maestroEntidades_();
}

function mapaTelefonosEntidades_() {
  return maestroEntidades_();
}

// Tipo de ticket derivado: tipo_ticket y, si viene vacío, por prefijo de ticket_id.
// (Lógica única reutilizada por el filtro de tipo y por la inyección de teléfono.)

function textoBusquedaEntidad_(nombre, x){
  // Regla: SOLO ID + Nombre + 1 atributo (whitelist). Nunca JSON.stringify completo,
  // para que la búsqueda local del cliente y la del servidor midan lo mismo.
  if (nombre === 'clientes') return String(x.cliente_id || '') + ' ' + String(x.nombre_completo || x.nombre || '') + ' ' + String(x.municipio || '');
  if (nombre === 'escuelas') return String(x.escuela_id || '') + ' ' + String(x.establecimiento || '') + ' ' + String(x.sede || '') + ' ' + String(x.codigo_dane || '');
  if (nombre === 'infraestructura') return String(x.infra_id || '') + ' ' + String(x.nombre || '') + ' ' + String(x.municipio || '');
  if (nombre === 'materiales') return String(x.material_id || '') + ' ' + String(x.nombre || '') + ' ' + String(x.referencia || '') + ' ' + String(x.marca || '');
  if (nombre === 'tecnicos') return String(x.tecnico_id || '') + ' ' + String(x.nombre || '') + ' ' + String(x.especialidad || '') + ' ' + String(x.zona_cobertura || x.zona || '');
  if (nombre === 'actividades') return String(x.actividad_id || '') + ' ' + String(x.nombre_actividad || '') + ' ' + String(x.tipo_entidad || '');
  return JSON.stringify(x); // fallback: solo si el nombre de catálogo no está en la whitelist
}
function obtenerCatalogo(nombre, opciones){
  const u = usuario_();
  if (u && (u.rol === 'TECNICO' || u.rol === 'BODEGA')) {
    return serializarParaCliente_([]);
  }
  const hoja = CATALOGO_HOJA_[nombre];
  if (!hoja) throw new Error('Catálogo no válido: ' + nombre);
  const op = opciones || {};
  if (op.forzar === true || op.refrescar === true) {
    invalidarCacheEntidad_(hoja);
  }
  const limite = Math.min(Number(op.limite) || 200, 500);
  const q = String(op.q || '').trim();
  const qNorm = normalizarBusqueda_(q);
  const GRANDES = ['clientes','escuelas','infraestructura'];

  // BLOQUE 3: catálogo LIGERO para el picker en memoria (esLigero vive DENTRO
  // de `opciones`; la firma del endpoint NO cambia). Solo aplica a los catálogos
  // grandes y devuelve el conjunto COMPLETO (tope 2000 filas) con proyección
  // mínima por tipo, cacheado 30 min. Los demás tipos ignoran esLigero.
  if (op.esLigero === true && GRANDES.indexOf(nombre) >= 0) {
    const cacheKey = 'cat_ligero_v4_' + nombre;
    try {
      if (typeof cacheGetGrandes_ === 'function') {
        const hit = cacheGetGrandes_(cacheKey);
        if (hit && Array.isArray(hit)) return serializarParaCliente_(hit);
      } else {
        const cache = CacheService.getScriptCache();
        const hit = cache ? cache.get(cacheKey) : null;
        if (hit) return serializarParaCliente_(JSON.parse(hit));
      }
    } catch (e) {}

    // infraestructura necesita campos que catalogoActivo_() proyecta fuera
    // (telefono_contacto, latitud, longitud y la columna `infraestructura`),
    // por lo que se lee la hoja directa; clientes/escuelas usan la caché de
    // catálogo activo (filas completas ya filtradas por activo='SI').
    const base = (nombre === 'infraestructura')
      ? tableCachedO1_('Infraestructura', 300).filter(x => String(x.activo == null ? '' : x.activo).trim().toUpperCase() === 'SI')
      : catalogoActivo_(hoja);

    let regs = [];
    if (nombre === 'clientes') {
      regs = base.map(x => ({
        id: String(x.cliente_id || '').trim(),
        nombre: String(x.nombre_completo || x.nombre || '').trim(),
        identificacion: String(x.identificacion || '').trim(),
        direccion: String(x.direccion || '').trim(),
        municipio: String(x.municipio || '').trim(),
        zona: String(x.zona || '').trim(),
        tipo: 'CLIENTE',
        nodo: String(x.nodo || '').trim(),
        tecnologia: String(x.tecnologia || '').trim(),
        ancho_banda: String(x.ancho_banda || '').trim(),
        estado_servicio: String(x.estado_servicio || '').trim(),
        telefono: String(x.telefono || x.celular || x.telefono_contacto || '').trim(),
        telefono_respaldo: String(x.telefono_respaldo || '').trim(),
        contacto_respaldo_nombre: String(x.contacto_respaldo_nombre || '').trim(),
        contacto_respaldo_cargo: String(x.contacto_respaldo_cargo || '').trim(),
        latitud: String(x.latitud || '').trim(),
        longitud: String(x.longitud || '').trim()
      }));
    } else if (nombre === 'escuelas') {
      regs = base.map(x => {
        const est = String(x.establecimiento || x.Establecimiento || x.colegio || x.institucion || '').trim();
        const sede = String(x.sede || x.Sede || x.nombre_sede || '').trim();
        const nomDirecto = String(x.nombre || '').trim();
        let nomFinal = sede || est || nomDirecto;
        if (!nomFinal) nomFinal = 'Escuela #' + String(x.escuela_id || x.id || '').trim();
        return {
          id: String(x.escuela_id || x.id || '').trim(),
          escuela_id: String(x.escuela_id || x.id || '').trim(),
          codigo_dane: String(x.codigo_dane || '').trim(),
          establecimiento: est,
          sede: sede,
          nombre: nomFinal,
          municipio: String(x.municipio || x.Municipio || '').trim(),
          zona: String(x.zona || x.zona_sede || x.Zona || '').trim(),
          direccion: String(x.direccion || '').trim(),
          tipo: 'ESCUELA',
          nodo: String(x.nodo || '').trim(),
          tecnologia: String(x.tecnologia || '').trim(),
          ancho_banda: String(x.ancho_banda || '').trim(),
          telefono: String(x.telefono || x.celular || x.telefono_contacto || '').trim(),
          telefono_respaldo: String(x.telefono_respaldo || '').trim(),
          contacto_respaldo_nombre: String(x.contacto_respaldo_nombre || '').trim(),
          contacto_respaldo_cargo: String(x.contacto_respaldo_cargo || '').trim(),
          latitud: String(x.latitud || '').trim(),
          longitud: String(x.longitud || '').trim()
        };
      });
    } else {
      regs = base.map(x => ({
        id: String(x.infra_id || '').trim(),
        nombre: String(x.nombre || '').trim(),
        municipio: String(x.municipio || '').trim(),
        zona: String(x.zona || '').trim(),
        tipo: String(x.infraestructura || '').trim() || 'NODO / TORRE',
        telefono: String(x.telefono_contacto || x.telefono || x.celular || '').trim(),
        telefono_respaldo: String(x.telefono_respaldo || '').trim(),
        contacto_respaldo_nombre: String(x.contacto_respaldo_nombre || '').trim(),
        contacto_respaldo_cargo: String(x.contacto_respaldo_cargo || '').trim(),
        latitud: String(x.latitud || '').trim(),
        longitud: String(x.longitud || '').trim()
      }));
    }
    regs = regs.filter(r => r.id !== '').slice(0, 2000);

    try {
      if (typeof cachePutGrandes_ === 'function') {
        cachePutGrandes_(cacheKey, regs, 1800);
      }
    } catch (e) {}
    return serializarParaCliente_(regs);
  }

  if (!q && GRANDES.indexOf(nombre) >= 0) return serializarParaCliente_([]);
  let regs = catalogoActivo_(hoja);
  if (qNorm) regs = regs.filter(x => normalizarBusqueda_(textoBusquedaEntidad_(nombre, x)).indexOf(qNorm) >= 0);
  return serializarParaCliente_(regs.slice(0, limite));
}
function invalidarCacheEntidad_(entidad){
  try {
    const ent = String(entidad || '').trim();
    if (typeof limpiarMemRowsCache_ === 'function') limpiarMemRowsCache_(ent, false, true);
    if (typeof invalidarIndiceO1_ === 'function') invalidarIndiceO1_(ent);
    if ((ent === 'Usuarios' || ent === 'Tecnicos') && typeof invalidarCacheUsuario_ === 'function') invalidarCacheUsuario_();
    if (ent === 'Tecnicos') {
      if (typeof invalidarPuntajesTecnicos_ === 'function') invalidarPuntajesTecnicos_();
      if (typeof invalidarVersionBonificaciones_ === 'function') invalidarVersionBonificaciones_(false);
      if (typeof invalidarCacheProgramacion_ === 'function') invalidarCacheProgramacion_();
    } else if (ent === 'Actividades') {
      if (typeof invalidarPuntajesTecnicos_ === 'function') invalidarPuntajesTecnicos_();
      if (typeof invalidarVersionBonificaciones_ === 'function') invalidarVersionBonificaciones_(false);
      if (typeof invalidarCacheProgramacion_ === 'function') invalidarCacheProgramacion_();
    } else if (['Clientes', 'Escuelas', 'Infraestructura'].includes(ent)) {
      if (typeof invalidarCacheProgramacion_ === 'function') invalidarCacheProgramacion_();
    }

    const entLow = ent.toLowerCase();
    const campos = (HEADERS[ent] || []).map(c => 'opts_' + ent + '_' + c);
    campos.push(
      'cat_activos_' + ent,
      'meta_admin_v1_' + ent,
      'indice_' + ent,
      'cat_ligero_' + entLow,
      'cat_ligero_v2_' + entLow,
      'cat_ligero_v3_' + entLow,
      'cat_ligero_v4_' + entLow
    );

    const esEntidadGeo = ['Clientes', 'Escuelas', 'Infraestructura'].includes(ent);
    if (esEntidadGeo) {
      campos.push(
        'mapa_zonas_entidades',
        'mapa_zonas_entidades_v2',
        'mapa_telefonos_entidades',
        'mapa_telefonos_entidades_v2'
      );
      invalidarCacheGrandes_('maestro_entidades_v3');
      invalidarCacheGrandes_('maestro_entidades_v4');
      invalidarCacheGrandes_('maestro_entidades_v5');
      _memMaestroEntidades = null;
      _memMaestroZonas = null;
    }

    if (ent === 'Infraestructura' || ent === 'Frecuencias_Nodos') {
      if (typeof invalidarCacheFrecuenciasRapido_ === 'function') invalidarCacheFrecuenciasRapido_();
      else campos.push('rf_resumen_nodos_v1');
    }

    if (campos.length) CacheService.getScriptCache().removeAll(campos);
    invalidarCacheGrandes_('cat_activos_' + ent);
    invalidarCacheGrandes_('cat_ligero_v4_' + entLow);
    invalidarCacheGrandes_('indice_' + ent);
    invalidarCacheGrandes_('rows_admin_v1_' + ent);
  } catch (e) {}
}
const CAMPOS_SELECT_PERMITIDOS_ = {
  Clientes: ['zona', 'municipio', 'tecnologia', 'nodo', 'ancho_banda'],
  Escuelas: ['zona', 'zona_sede', 'municipio', 'tecnologia', 'nodo', 'ancho_banda', 'proveedor_red'],
  Infraestructura: ['zona', 'municipio', 'infraestructura', 'contratista', 'tipo_sistema_energia'],
  Actividades: ['tipo_entidad'],
  Materiales: ['tipo', 'unidad', 'marca', 'tecnologia'],
  Tecnicos: ['zona_cobertura', 'especialidad'],
  Frecuencias_Nodos: ['nodo_nombre', 'canal_mhz', 'referencia_equipo', 'estado']
};

function obtenerOpcionesSelect(entidad, campo){
  permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION', 'SOPORTE', 'NOC']);
  const permitidos = CAMPOS_SELECT_PERMITIDOS_[entidad];
  if (!permitidos || permitidos.indexOf(campo) < 0) {
    throw new Error('Campo no permitido para selector: ' + entidad + '.' + campo);
  }
  const key = 'opts_' + entidad + '_' + campo;
  let cache = null;
  try { cache = CacheService.getScriptCache(); const hit = cache.get(key); if (hit) return JSON.parse(hit); } catch (e) {}
  const filas = tableCachedO1_(entidad, 300);
  const set = {};
  if (filas && filas.length) {
    const campoLow = String(campo).toLowerCase();
    const muestra = filas[0] || {};
    if (!Object.prototype.hasOwnProperty.call(muestra, campo) && !Object.prototype.hasOwnProperty.call(muestra, campoLow)) {
      throw new Error('Columna no encontrada: ' + campo);
    }
    for (let i = 0; i < filas.length; i++) {
      const r = filas[i];
      if (!r) continue;
      const rawVal = Object.prototype.hasOwnProperty.call(r, campo) ? r[campo] : r[campoLow];
      const v = String(rawVal == null ? '' : rawVal).trim();
      if (v) set[v] = 1;
    }
  }
  const arr = Object.keys(set).sort();
  try { if (cache) cache.put(key, JSON.stringify(arr), 3600); } catch (e) {}
  return arr;
}
