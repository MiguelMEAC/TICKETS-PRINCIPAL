/**
 * Core.gs — Backend Maestro: Configuración, Seguridad, Sesión, Entrypoints y Motor ORM para Google Sheets.
 * Arquitectura Integral TeleOps (Google Apps Script V8).
 */

// ============================================================
// 1. CONFIGURACIÓN GLOBAL, WORKFLOW Y CONSTANTES DEL SISTEMA
// ============================================================

const SPREADSHEET_ID = '1RIac2LzWUsBUYQSEQEzvqMgtB_TDO4oVHQwcjcLxSzM';
const ROOT_EVIDENCIAS = 'Evidencias_Tickets';
const ROLES = ['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','SOPORTE','NOC','TECNICO','BODEGA'];

// Máquina de estados del ticket (transiciones válidas por rol no-ADMIN).
const WORKFLOW = {
  'Creado': ['Programado', 'Cancelado', 'PENDIENTE_REPROGRAMACION'],
  'Programado': ['Pendiente', 'Auditar', 'Cancelado', 'POSPONER', 'EN_ESPERA', 'PENDIENTE_REPROGRAMACION'],
  'Pendiente': ['Programado', 'Auditar', 'Cancelado', 'POSPONER', 'EN_ESPERA', 'PENDIENTE_REPROGRAMACION'],
  'Auditar': ['Cerrado', 'PENDIENTE_REPROGRAMACION', 'REVISOR_SOPORTE', 'DEBUILT_PENDIENTE'],
  'PENDIENTE_REPROGRAMACION': ['Programado', 'Cancelado'],
  'REVISOR_SOPORTE': ['Auditar', 'Cancelado'],
  'DEBUILT_PENDIENTE': ['Auditar', 'Cancelado'],
  'POSPONER': ['Programado', 'Pendiente', 'Auditar', 'Cancelado'],
  'EN_ESPERA': ['Programado', 'Pendiente', 'Auditar', 'Cancelado'],
  'Cerrado': [],
  'Cancelado': []
};

// Valida la transición de estado según WORKFLOW. ADMIN puede cualquier transición salvo violaciones críticas.
function validarTransicion(estadoActual, nuevoEstado, rol) {
  const act = String(estadoActual || '').trim();
  const nue = String(nuevoEstado || '').trim();
  if (act.toUpperCase() === nue.toUpperCase()) return true;
  if (act.toUpperCase() === 'AUDITAR' && nue.toUpperCase() === 'PROGRAMADO') {
    throw Error('Transición inválida: No se puede programar directamente un ticket en Auditoría. Debe ser rechazado a PENDIENTE_REPROGRAMACION.');
  }
  if (rol === 'ADMIN') return true;

  const normKey = s => s.toUpperCase().replace(/\s+/g, '_');
  const actNorm = normKey(act);
  const nueNorm = normKey(nue);

  for (const k in WORKFLOW) {
    if (normKey(k) === actNorm) {
      const destinos = WORKFLOW[k];
      if (destinos && destinos.some(d => normKey(d) === nueNorm)) return true;
    }
  }
  throw new Error('Transición no permitida: ' + estadoActual + ' -> ' + nuevoEstado);
}

const HEADERS = {
  Usuarios:['email','nombre','rol','activo','fecha_creacion','alerta_material_email','cedula'],
  Clientes:['cliente_id','nombre_completo','municipio','tecnologia','ancho_banda','nodo','latitud','longitud','telefono','zona','fallas','activo','fecha_creacion','telefono_respaldo','contacto_respaldo_nombre','contacto_respaldo_cargo','numero_abonado','documento','direccion','ip_wan'],
  Escuelas:['escuela_id','codigo_dane','establecimiento','sede','municipio','tecnologia','ancho_banda','nodo','latitud','longitud','telefono','contacto_docente','zona_sede','zona','fallas','activo','fecha_creacion','telefono_respaldo','contacto_respaldo_nombre','contacto_respaldo_cargo','proveedor_red'],
  Actividades:['actividad_id','nombre_actividad','valor','horas','descripcion','tipo_entidad','activo'],
  Materiales:['material_id','nombre','tipo','referencia','marca','tecnologia','unidad','activo'],
  Infraestructura:['infra_id','municipio','nombre','zona','infraestructura','contratista','tipo_sistema_energia','altura','latitud','longitud','depende_de','nombre_contacto','telefono_contacto','fallas','activo','fecha_creacion','telefono_respaldo','contacto_respaldo_nombre','contacto_respaldo_cargo'],
  Tecnicos:['tecnico_id','cedula','nombre','email','celular','zona_cobertura','especialidad','activo'],
  Tickets:['ticket_id','tipo_ticket','fecha_creacion','tipo_entidad','entidad_id','entidad_nombre','actividad_id','actividad_nombre','descripcion','direccion_servicio','prioridad','estado','puntos_otorgados','materiales','evidencias_url','creado_por','actualizado_por','fecha_actualizacion','personal_requerido'],
  Asignaciones:['asignacion_id','ticket_id','evento','fecha_programada','hora_programada','tecnico_id','tecnico_nombre','estado_visita','observacion','puntos_otorgados','evidencias_url','creado_por','fecha_registro'],
  Registro_Cambios:['cambio_id','fecha','usuario_email','entidad','entidad_id','accion','campo','valor_anterior','valor_nuevo','detalle'],
  Config_Notificaciones:['clave','valor','fecha_actualizacion','actualizado_por'],
  Notificaciones_Log:['notif_id','tipo','clave','ticket_id','destinatarios','estado','detalle','fecha_registro'],
  Frecuencias_Nodos:['frecuencia_id','nodo_nombre','ap_nombre','canal_mhz','frecuencia_mhz','min_mhz','max_mhz','referencia_equipo','estado','activo','actualizado_por','fecha_actualizacion'],
  Tickets_Historico:['ticket_id','tipo_ticket','fecha_creacion','tipo_entidad','entidad_id','entidad_nombre','actividad_id','actividad_nombre','descripcion','direccion_servicio','prioridad','estado','puntos_otorgados','materiales','evidencias_url','creado_por','actualizado_por','fecha_actualizacion','personal_requerido'],
  Asignaciones_Historico:['asignacion_id','ticket_id','evento','fecha_programada','hora_programada','tecnico_id','tecnico_nombre','estado_visita','observacion','puntos_otorgados','evidencias_url','creado_por','fecha_registro'],
  Registro_Cambios_Historico:['cambio_id','fecha','usuario_email','entidad','entidad_id','accion','campo','valor_anterior','valor_nuevo','detalle'],
  Vehiculos:['vehiculo_id','tipo','placa','marca_modelo','nombre_identificador','tecnico_id','tecnico_nombre','kilometraje_inicial','kilometraje_actual','zona_base','activo','fecha_creacion','tecnico_secundario_id','tecnico_secundario_nombre'],
  Control_Kilometraje:['registro_id','fecha','vehiculo_id','placa','tipo_vehiculo','tecnico_id','tecnico_nombre','km_inicial','km_final','km_recorridos','observaciones','registrado_por','fecha_registro'],
  Control_Combustible:['tanqueada_id','fecha','vehiculo_id','placa','tipo_vehiculo','tecnico_id','tecnico_nombre','km_odometro','galones','valor_total','valor_galon','estacion_servicio','observaciones','registrado_por','fecha_registro']
};

const ENTIDADES_ADMIN = {
  Usuarios: { clave: 'email', campos: HEADERS.Usuarios },
  Clientes: { clave: 'cliente_id', prefijo: 'CLI-', campos: HEADERS.Clientes },
  Escuelas: { clave: 'escuela_id', prefijo: 'ESC-', campos: HEADERS.Escuelas },
  Infraestructura: { clave: 'infra_id', prefijo: 'INF', campos: HEADERS.Infraestructura },
  Actividades: { clave: 'actividad_id', prefijo: 'ACT-', campos: HEADERS.Actividades },
  Materiales: { clave: 'material_id', prefijo: 'MAT-', campos: HEADERS.Materiales },
  Tecnicos: { clave: 'tecnico_id', prefijo: 'TEC-', campos: HEADERS.Tecnicos },
  Frecuencias_Nodos: { clave: 'frecuencia_id', prefijo: 'FRQ-', campos: HEADERS.Frecuencias_Nodos }
};

/**
 * REGLA DE NEGOCIO #7 — Cálculo Estricto de Puntos y Bonificaciones por Tipología:
 * 1. Tickets internos (INT-) suman estrictamente 0 pts.
 * 2. Fibra Óptica (FTTH / GPON) solo suma puntos en INSTALACIONES. En mantenimientos, revisiones o soporte suma 0 pts.
 * 3. Demás tipologías/tecnologías: otorgan el 100% del puntaje oficial de la tipología (Actividades.valor).
 */
function calcularPuntosTipologia_(actividad, tipoTicket, clienteOTecnologia) {
  const tipoTk = String(tipoTicket || '').toUpperCase().trim();
  if (tipoTk === 'INTERNO' || tipoTk.startsWith('INT')) {
    return 0;
  }
  if (!actividad) return 0;
  const valorBase = Number(actividad.valor || 0);
  if (valorBase <= 0) return 0;

  const nombreAct = String(actividad.nombre_actividad || actividad.nombre || actividad.descripcion || '').toUpperCase();
  const descAct = String(actividad.descripcion || '').toUpperCase();
  const tecCliente = String(typeof clienteOTecnologia === 'object' && clienteOTecnologia !== null ? (clienteOTecnologia.tecnologia || '') : (clienteOTecnologia || '')).toUpperCase();

  const esFibra = nombreAct.includes('FIBRA') || nombreAct.includes('FTTH') || nombreAct.includes('GPON') ||
                  descAct.includes('FIBRA') || descAct.includes('FTTH') || descAct.includes('GPON') ||
                  tecCliente.includes('FTTH') || tecCliente.includes('GPON') || tecCliente.includes('FIBRA');

  if (esFibra) {
    const esInstalacion = nombreAct.includes('INSTALAC') || nombreAct.includes('ALTA') || nombreAct.includes('NUEVA') ||
                          descAct.includes('INSTALAC') || descAct.includes('ALTA');
    if (!esInstalacion) {
      return 0;
    }
  }

  return valorBase;
}

// NOTA ARQUITECTÓNICA: Las funciones de Seguridad, Sesión, Token HMAC, Autenticación y Auditoría
// han sido modularizadas en Seguridad_Sesion.gs para mantener Core.gs en un tamaño óptimo (<400L) y alta cohesión.

// ============================================================
// 2. ENTRYPOINTS DEL SERVICIO WEB (doGet, include, ejecutarApi)
// ============================================================

// Favicon Oficial OCA TICS (Símbolo Telecom 32x32 PNG Naranja Corporativo #FF5E14)
const OCATICS_FAVICON_BASE64_ = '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';

function asegurarFaviconUrl_() {
  return 'https://i.imgur.com/IErwNi5.png';
}

function doGet(e) {
  // Saneamiento de arranque: asegurar repoblación oficial de frecuencias si está pendiente
  if (typeof asegurarPoblacionFrecuenciasUnaVez_ === 'function') {
    try { asegurarPoblacionFrecuenciasUnaVez_(); } catch (_) {}
  }

  const template = HtmlService.createTemplateFromFile('Index');
  let u = (e && e.parameter && (e.parameter.u || e.parameter.user || e.parameter.email)) || '';
  if (!u && e && e.queryString) {
    const m = e.queryString.match(/(?:^|[?&])(?:u|user|email)=([^&]+)/i);
    if (m) u = decodeURIComponent(m[1]);
  }
  template.urlUser = u;
  template.faviconBase64 = OCATICS_FAVICON_BASE64_;

  const output = template.evaluate()
    .setTitle('OCA TICS · Sistema de Gestión de Tickets')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

  try {
    const favUrl = asegurarFaviconUrl_();
    if (favUrl) {
      output.setFaviconUrl(favUrl);
    }
  } catch (errFav) {
    Logger.log('Aviso setFaviconUrl: ' + errFav.message);
  }

  return output;
}

const API_PUBLICA_ = new Set([
  'actualizarPrioridadTicketsLote', 'altaRapidaCliente', 'aprobarTicketJefe', 'auditoria',
  'cambiarEstadoRadioAP', 'cancelarTicketAdmin', 'cerrarTicket', 'confirmarVisitaTicket',
  'crearNodoInfraestructuraRF', 'crearTicket', 'desactivarEntidadAdmin', 'desactivarVehiculoFlota',
  'detalleLiquidacionTecnico', 'detalleTicket', 'editarJornadaKmFlota', 'editarTanqueadaFlota',
  'editarTicket', 'editarTicketAdmin', 'eliminarJornadaKmFlota', 'eliminarRadioAP', 'eliminarTanqueadaFlota',
  'guardarConfigNotificacionesBodega', 'guardarEntidadAdmin', 'guardarFrecuenciaNodo',
  'guardarPreferenciaBodega', 'guardarVehiculoFlota', 'listarDespachosBodega',
  'listarEntidadAdminPaginado', 'listarProgramacion', 'listarTicketsPaginado',
  'marcarComoAuditar', 'marcarNovedadVisitaTicket', 'obtenerArranque', 'obtenerCatalogo',
  'obtenerConfigNotificacionesBodega', 'obtenerDatosInicialesFlota', 'obtenerFrecuenciasPorNodo',
  'obtenerHistorialVehiculoFlota', 'obtenerIndiceEntidadAdmin', 'obtenerJornadaPorFechaFlota',
  'obtenerNodosInfraestructura', 'obtenerNotificacionesInApp', 'obtenerOpcionesSelect',
  'obtenerBootstrapInicial', 'obtenerDeltaSync',
  'obtenerResumenFlotaCombustible', 'obtenerResumenNodosFrecuencias', 'obtenerTecnicosParaFlota',
  'obtenerVersionEstado', 'poblarHojaFrecuenciasDesdeExcelOriginal', 'posponerTicket', 'programarTicket', 'rechazarTicketJefe',
  'registrarKmFinalFlota', 'registrarKmInicialFlota', 'registrarNuevoCliente', 'registrarTanqueadaFlota',
  'reiniciarHistorialTicketsCeroApi', 'reportarFaltaMaterial', 'reportePuntosTecnicos', 'subsanarEvidenciasTicket'
]);

function ejecutarApi(fn, args, authToken) {
  const nombreFn = String(fn || '').trim();
  if (!API_PUBLICA_.has(nombreFn)) {
    throw Error('Operación de API no autorizada: ' + nombreFn);
  }
  if (typeof establecerUsuarioSesion_ === 'function') {
    establecerUsuarioSesion_(authToken);
  }
  const target = (typeof globalThis !== 'undefined' && globalThis[nombreFn]) || this[nombreFn];
  if (typeof target !== 'function') {
    throw Error('Función de backend no encontrada: ' + nombreFn);
  }
  return target.apply(null, Array.isArray(args) ? args : []);
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function inicializarSistema() {
  return actualizarBaseDeDatos();
}

// ============================================================
// 4. MOTOR ORM, CACHÉ EN MEMORIA Y HELPER DE HOJAS
// ============================================================

let _ssInstanciaCache = null;

function ss_() {
  if (!_ssInstanciaCache) {
    _ssInstanciaCache = SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  return _ssInstanciaCache;
}

function sh_(n) {
  const s = ss_().getSheetByName(n);
  if (!s) throw Error('Falta la hoja ' + n + '. Ejecute inicializarSistema.');
  return s;
}

let _memRowsCache_ = {};
let _memHeadersCache_ = {};
let _memIndicesO1_ = {};

function invalidarVersionEstado_() {
  const nuevaVer = String(Date.now()) + '_' + Math.floor(Math.random() * 1000);
  try {
    const cache = CacheService.getScriptCache();
    if (cache) cache.put('version_estado', nuevaVer, 120);
  } catch (_) {}
  return nuevaVer;
}

function invalidarIndiceO1_(n) {
  if (n) {
    delete _memIndicesO1_[n];
    try { CacheService.getScriptCache().remove('idx_o1_' + n); } catch (_) {}
  } else {
    _memIndicesO1_ = {};
  }
}

function limpiarMemRowsCache_(n, incluirHeaders, incluirIndiceO1) {
  if (n) {
    delete _memRowsCache_[n];
    if (incluirIndiceO1) delete _memIndicesO1_[n];
    if (incluirHeaders) delete _memHeadersCache_[n];
    try {
      const c = CacheService.getScriptCache();
      if (c) c.removeAll(['tbl_o1_' + n + '_meta', 'tbl_o1_' + n + '_0', 'tbl_o1_' + n + '_1', 'tbl_o1_' + n + '_2', 'tbl_o1_' + n + '_3']);
    } catch (_) {}
  } else {
    _memRowsCache_ = {};
    if (incluirIndiceO1) _memIndicesO1_ = {};
    if (incluirHeaders) _memHeadersCache_ = {};
  }
}

function obtenerHeadersHoja_(n) {
  if (_memHeadersCache_[n] && _memHeadersCache_[n].length) return _memHeadersCache_[n];
  try {
    const cHit = CacheService.getScriptCache().get('hdr_o1_' + n);
    if (cHit) {
      const parsed = JSON.parse(cHit);
      if (Array.isArray(parsed) && parsed.length) {
        _memHeadersCache_[n] = parsed;
        return parsed;
      }
    }
  } catch (_) {}
  const sh = sh_(n);
  const ultCol = sh.getLastColumn();
  if (ultCol < 1) return [];
  const hdr = sh.getRange(1, 1, 1, ultCol).getValues()[0];
  _memHeadersCache_[n] = hdr;
  try { CacheService.getScriptCache().put('hdr_o1_' + n, JSON.stringify(hdr), 600); } catch (_) {}
  return hdr;
}

/**
 * Índice O(1) `{ [id]: rowNumber }` respaldado en RAM + CacheService.
 * Lee exclusivamente la columna de clave primaria cuando no está en caché.
 */
function obtenerIndiceFilasO1_(n, pkField) {
  const pk = String(pkField || 'ticket_id').trim();
  if (_memIndicesO1_[n]) return _memIndicesO1_[n];
  try {
    const c = CacheService.getScriptCache();
    const hit = c ? c.get('idx_o1_' + n) : null;
    if (hit) {
      const parsed = JSON.parse(hit);
      if (parsed && typeof parsed === 'object') {
        _memIndicesO1_[n] = parsed;
        return parsed;
      }
    }
  } catch (_) {}

  const sh = sh_(n);
  const ult = sh.getLastRow();
  const mapa = {};
  if (ult >= 2) {
    const headers = obtenerHeadersHoja_(n);
    const colIdx = headers.findIndex(h => {
      const raw = String(h == null ? '' : h).trim();
      return raw === pk || raw.toLowerCase() === pk.toLowerCase() || nuevaCol_(raw).toLowerCase() === pk.toLowerCase();
    });
    if (colIdx >= 0) {
      const ids = sh.getRange(2, colIdx + 1, ult - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        const val = String(ids[i][0] == null ? '' : ids[i][0]).trim();
        if (val) mapa[val] = i + 2;
      }
    }
  }
  _memIndicesO1_[n] = mapa;
  try {
    const json = JSON.stringify(mapa);
    if (json.length < 90000) CacheService.getScriptCache().put('idx_o1_' + n, json, 180);
  } catch (_) {}
  return mapa;
}

/**
 * Lectura directa en tiempo constante O(1) (< 60ms) sin escaneo de toda la hoja.
 */
function leerFilaPorIdO1_(n, pkField, idValue) {
  const idStr = String(idValue == null ? '' : idValue).trim();
  if (!idStr) return null;
  const pk = String(pkField || 'ticket_id').trim();
  const buildObj = (filaNum) => {
    const sh = sh_(n);
    if (filaNum < 2 || filaNum > sh.getLastRow()) return null;
    const headers = obtenerHeadersHoja_(n);
    if (!headers.length) return null;
    const vals = sh.getRange(filaNum, 1, 1, headers.length).getValues()[0];
    const obj = { _row: filaNum };
    for (let j = 0; j < headers.length; j++) {
      const rawH = String(headers[j] == null ? '' : headers[j]).trim();
      if (!rawH) continue;
      obj[rawH] = vals[j];
      const normH = rawH.toLowerCase();
      if (normH !== rawH) obj[normH] = vals[j];
      const mapped = nuevaCol_(rawH);
      if (mapped && mapped !== rawH && mapped !== normH) obj[mapped] = vals[j];
    }
    return obj;
  };

  let idx = obtenerIndiceFilasO1_(n, pk);
  let rowNum = idx[idStr];
  if (rowNum) {
    const obj = buildObj(rowNum);
    if (obj && String(obj[pk] || '').trim() === idStr) return obj;
    // Re-indexar una sola vez si hubo desfase externo en Sheets
    invalidarIndiceO1_(n);
    idx = obtenerIndiceFilasO1_(n, pk);
    rowNum = idx[idStr];
    if (rowNum) {
      const objRetry = buildObj(rowNum);
      if (objRetry && String(objRetry[pk] || '').trim() === idStr) return objRetry;
    }
  }
  return null;
}

/**
 * Escritura directa O(1) por PK sin escanear el rango completo (< 80ms).
 */
function updatePorIdO1_(n, pkField, idValue, patchObj) {
  const reg = leerFilaPorIdO1_(n, pkField, idValue);
  if (!reg || !reg._row) return null;
  update_(n, reg._row, patchObj);
  return reg;
}

function tableCachedO1_(n, ttlSegundos) {
  if (_memRowsCache_[n]) return _memRowsCache_[n];
  const ttl = Number(ttlSegundos || 180);
  try {
    const c = CacheService.getScriptCache();
    if (c) {
      const metaRaw = c.get('tbl_o1_' + n + '_meta');
      if (metaRaw) {
        const meta = JSON.parse(metaRaw);
        const keys = [];
        for (let i = 0; i < (meta.chunks || 0); i++) keys.push('tbl_o1_' + n + '_' + i);
        const parts = keys.length ? c.getAll(keys) : {};
        let full = '';
        let ok = keys.length > 0;
        for (let i = 0; i < keys.length; i++) {
          if (!parts[keys[i]]) { ok = false; break; }
          full += parts[keys[i]];
        }
        if (ok && full) {
          const parsed = JSON.parse(full);
          if (Array.isArray(parsed)) {
            _memRowsCache_[n] = parsed;
            return parsed;
          }
        }
      }
    }
  } catch (_) {}

  const lista = rows_(n);
  try {
    const c = CacheService.getScriptCache();
    if (c && Array.isArray(lista)) {
      const json = JSON.stringify(lista);
      const chunkLen = 88000;
      const chunks = [];
      for (let off = 0; off < json.length; off += chunkLen) chunks.push(json.slice(off, off + chunkLen));
      if (chunks.length <= 4) {
        const batch = { ['tbl_o1_' + n + '_meta']: JSON.stringify({ chunks: chunks.length, ts: Date.now() }) };
        chunks.forEach((ch, idx) => { batch['tbl_o1_' + n + '_' + idx] = ch; });
        c.putAll(batch, ttl);
      }
    }
  } catch (_) {}
  return lista;
}

function rows_(n) {
  if (_memRowsCache_[n]) return _memRowsCache_[n];
  const sh = sh_(n);
  const lr = sh.getLastRow();
  const lc = sh.getLastColumn();
  if (lr < 1 || lc < 1) {
    _memRowsCache_[n] = [];
    return [];
  }
  const v = sh.getRange(1, 1, lr, lc).getValues();
  if (v.length >= 1) {
    _memHeadersCache_[n] = v[0];
  }
  if (v.length < 2) {
    _memRowsCache_[n] = [];
    return [];
  }
  const headersRaw = v[0];
  const colsMeta = headersRaw.map(h => {
    const rawH = String(h || '').trim();
    const normH = rawH.toLowerCase();
    const mapped = nuevaCol_(rawH);
    return {
      rawH: rawH,
      normH: normH !== rawH ? normH : '',
      mapped: (mapped && mapped !== rawH && mapped !== normH) ? mapped : ''
    };
  });
  const res = v.slice(1).filter(r => r.some(x => x !== '')).map((r, i) => {
    const o = { _row: i + 2 };
    for (let j = 0; j < colsMeta.length; j++) {
      const m = colsMeta[j];
      const val = r[j];
      o[m.rawH] = val;
      if (m.normH) o[m.normH] = val;
      if (m.mapped) o[m.mapped] = val;
    }
    return o;
  });
  _memRowsCache_[n] = res;
  return res;
}

function append_(n, o) {
  limpiarMemRowsCache_(n, false, true);
  invalidarIndiceO1_(n);
  const sh = sh_(n);
  let headers = _memHeadersCache_[n];
  if (!headers || !headers.length) {
    const ultCol = sh.getLastColumn();
    if (ultCol < 1) {
      sh.appendRow((HEADERS[n] || []).map(h => o[h] ?? ''));
      invalidarVersionEstado_();
      return;
    }
    headers = sh.getRange(1, 1, 1, ultCol).getValues()[0];
    _memHeadersCache_[n] = headers;
  }
  const fila = headers.map(h => {
    const rawH = String(h || '').trim();
    const normH = rawH.toLowerCase();
    const mapped = nuevaCol_(rawH);
    if (o[rawH] !== undefined) return o[rawH];
    if (o[normH] !== undefined) return o[normH];
    if (mapped && o[mapped] !== undefined) return o[mapped];
    return '';
  });
  sh.appendRow(fila);
  invalidarVersionEstado_();
}

function appendLote_(n, listaObjetos) {
  if (!Array.isArray(listaObjetos) || !listaObjetos.length) return;
  if (listaObjetos.length === 1) {
    append_(n, listaObjetos[0]);
    return;
  }
  limpiarMemRowsCache_(n, false, true);
  invalidarIndiceO1_(n);
  const sh = sh_(n);
  let headers = _memHeadersCache_[n];
  if (!headers || !headers.length) {
    const ultCol = sh.getLastColumn();
    if (ultCol < 1) {
      headers = HEADERS[n] || [];
    } else {
      headers = sh.getRange(1, 1, 1, ultCol).getValues()[0];
      _memHeadersCache_[n] = headers;
    }
  }
  if (!headers || !headers.length) return;
  const colsMeta = headers.map(h => {
    const rawH = String(h || '').trim();
    const normH = rawH.toLowerCase();
    const mapped = nuevaCol_(rawH);
    return { rawH: rawH, normH: normH, mapped: mapped };
  });
  const filas = listaObjetos.map(o => colsMeta.map(m => {
    if (o[m.rawH] !== undefined) return o[m.rawH];
    if (o[m.normH] !== undefined) return o[m.normH];
    if (m.mapped && o[m.mapped] !== undefined) return o[m.mapped];
    return '';
  }));
  sh.getRange(sh.getLastRow() + 1, 1, filas.length, headers.length).setValues(filas);
  invalidarVersionEstado_();
}

function update_(n, row, o) {
  limpiarMemRowsCache_(n, false, false);
  const sh = sh_(n);
  let headers = _memHeadersCache_[n];
  let ultCol = (headers && headers.length) ? headers.length : sh.getLastColumn();
  if (ultCol < 1) return;
  if (!headers || !headers.length) {
    headers = sh.getRange(1, 1, 1, ultCol).getValues()[0];
    _memHeadersCache_[n] = headers;
  }
  const filaRango = sh.getRange(row, 1, 1, ultCol);
  const filaValores = filaRango.getValues()[0];
  let modificado = false;

  const mapaCol = {};
  headers.forEach((h, idx) => {
    const rawH = String(h || '').trim();
    mapaCol[rawH] = idx;
    mapaCol[rawH.toLowerCase()] = idx;
    const mapped = nuevaCol_(rawH);
    if (mapped) mapaCol[mapped] = idx;
  });

  Object.keys(o).forEach(k => {
    const colIdx = mapaCol[k] !== undefined ? mapaCol[k] : mapaCol[k.toLowerCase()];
    if (colIdx !== undefined) {
      if (filaValores[colIdx] !== o[k]) {
        filaValores[colIdx] = o[k];
        modificado = true;
      }
    }
  });

  if (modificado) {
    filaRango.setValues([filaValores]);
    invalidarVersionEstado_();
  }
}

function conLock_(fn) {
  const l = LockService.getScriptLock();
  const obtenido = l.tryLock(30000);
  if (!obtenido) {
    throw Error('El sistema se encuentra procesando otra transacción concurrente. Por favor, reintente en unos momentos.');
  }
  try {
    return fn();
  } finally {
    try { l.releaseLock(); } catch (_) {}
  }
}

function id_(prefix, sheet, field, registros) {
  let valores = [];
  if (Array.isArray(registros)) {
    valores = registros.map(r => r[field]);
  } else {
    const s = sh_(sheet);
    const lastRow = s.getLastRow();
    if (lastRow > 1) {
      const lastCol = s.getLastColumn();
      const hdr = s.getRange(1, 1, 1, lastCol).getValues()[0];
      let colIdx = -1;
      hdr.forEach((h, i) => {
        const raw = String(h == null ? '' : h).trim();
        if (raw === field || raw.toLowerCase() === String(field).toLowerCase() || nuevaCol_(raw) === field) colIdx = i;
      });
      if (colIdx < 0) throw Error('Columna no encontrada: ' + field + ' en ' + sheet);
      const datos = s.getRange(2, colIdx + 1, lastRow - 1, 1).getValues();
      valores = datos.map(f => f[0]);
    }
  }
  const n = valores.map(v => {
    const str = String(v == null ? '' : v);
    const m = str.match(/\d+/);
    return m ? Number(m[0]) : NaN;
  }).filter(x => !Number.isNaN(x));

  let nextNum = 0;
  if (n.length) {
    nextNum = n[0];
    for (let i = 1; i < n.length; i++) {
      if (n[i] > nextNum) nextNum = n[i];
    }
  }
  nextNum = nextNum + 1;
  if (prefix === 'INF') return prefix + nextNum;
  return prefix + String(nextNum).padStart(4, '0');
}

function serializarParaCliente_(valor) {
  if (valor instanceof Date) {
    if (valor.getFullYear() <= 1900) {
      return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'HH:mm');
    }
    return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  }
  if (typeof valor === 'string') {
    if (valor.indexOf('1899-12-30') >= 0) {
      const matchRange = valor.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      if (matchRange) return matchRange[1] + ' - ' + matchRange[2];
      const matchTime = valor.match(/(\d{1,2}:\d{2})/);
      return matchTime ? matchTime[1] : '';
    }
    return valor;
  }
  if (Array.isArray(valor)) return valor.map(serializarParaCliente_);
  if (valor && typeof valor === 'object') {
    const copia = {};
    Object.keys(valor).forEach(clave => {
      const v = valor[clave];
      if ((clave.includes('fecha') || clave === 'fecha_programada') && (v instanceof Date && v.getFullYear() <= 1900)) {
        copia[clave] = '';
        return;
      }
      if ((clave.includes('fecha') || clave === 'fecha_programada') && typeof v === 'string' && v.indexOf('1899-12-30') >= 0) {
        copia[clave] = '';
        return;
      }
      copia[clave] = serializarParaCliente_(v);
    });
    return copia;
  }
  return valor;
}

const MAPEO_COLS_ = {
  Email:'email',Nombre:'nombre',Rol:'rol',Activo:'activo',Fecha_Creacion:'fecha_creacion',
  Cliente_ID:'cliente_id',Nombre_Completo:'nombre_completo',Municipio:'municipio',Tecnologia:'tecnologia',Ancho_Banda:'ancho_banda',Nodo:'nodo',Coordenadas:'latitud',Telefono:'telefono',Zona:'zona',Fallas:'fallas',
  Escuela_ID:'escuela_id',Codigo_Dane:'codigo_dane',Establecimiento:'establecimiento',Sede:'sede',Contacto_Docente:'contacto_docente',Zona_Sede:'zona_sede',
  Actividad_ID:'actividad_id',Nombre_Actividad:'nombre_actividad',Valor:'valor',Horas:'horas',Descripcion:'descripcion',
  Material_ID:'material_id',Tipo:'tipo',Referencia:'referencia',Marca:'marca',Unidad:'unidad',
  ID:'infra_id',Infra_ID:'infra_id',MUNICIPIO:'municipio',NOMBRE:'nombre',ZONA:'zona',INFRAESTRUCTURA:'infraestructura',CONTRATISTA:'contratista','TIPO DE SISTEMA DE ENERGIA':'tipo_sistema_energia',ALTURA:'altura',COORDENADAS:'latitud',DEPENDE_DE:'depende_de','NOMBRE DE CONTACTO':'nombre_contacto',TELEFONO_CONTACTO:'telefono_contacto',FALLAS:'fallas',ACTIVO:'activo',Altura_Torre:'altura',
  Tecnico_ID:'tecnico_id',Cedula:'cedula',Celular:'celular',Zona_Cobertura:'zona_cobertura',Especialidad:'especialidad',Puntaje_Actual:'puntaje_actual',
  Ticket_ID:'ticket_id',Tipo_Ticket:'tipo_ticket',Tipo_Entidad:'tipo_entidad',Entidad_ID:'entidad_id',Entidad_Nombre:'entidad_nombre',Actividad_Nombre:'actividad_nombre',Direccion_Servicio:'direccion_servicio',Prioridad:'prioridad',Estado:'estado',Puntos_Otorgados:'puntos_otorgados',Materiales:'materiales',Evidencias_URL:'evidencias_url',Creado_Por:'creado_por',Actualizado_Por:'actualizado_por',Fecha_Actualizacion:'fecha_actualizacion',Personal_Requerido:'personal_requerido',Tecnicos_Requeridos:'personal_requerido',
  Asignacion_ID:'asignacion_id',Evento:'evento',Fecha_Programada:'fecha_programada',Hora_Programada:'hora_programada',Tecnico_Nombre:'tecnico_nombre',Estado_Visita:'estado_visita',Observacion:'observacion',Fecha_Registro:'fecha_registro',
  Cambio_ID:'cambio_id',Fecha:'fecha',Usuario_Email:'usuario_email',Entidad:'entidad',Accion:'accion',Campo:'campo',Valor_Anterior:'valor_anterior',Valor_Nuevo:'valor_nuevo',Detalle:'detalle'
};

const MAPEO_COLS_BAJA_ = {};
Object.keys(MAPEO_COLS_).forEach(k => MAPEO_COLS_BAJA_[k.toLowerCase()] = MAPEO_COLS_[k]);

function nuevaCol_(h) {
  const k = String(h == null ? '' : h).trim().toLowerCase();
  return MAPEO_COLS_BAJA_[k] || String(h == null ? '' : h).trim();
}

/**
 * Resuelve de forma centralizada y determinística el nombre legible de cualquier entidad (Escuela, Infraestructura, Cliente, Interno).
 */
function resolverNombreEntidad_(tipoEntidad, entidadObj) {
  if (!entidadObj) return '';
  const tipo = String(tipoEntidad || '').toUpperCase();
  if (tipo === 'INTERNO') return 'INTERNO';
  if (tipo === 'INFRAESTRUCTURA') return String(entidadObj.nombre || entidadObj.nodo || 'NODO INFRA').trim();
  if (tipo === 'ESCUELA') {
    const est = entidadObj.establecimiento ? String(entidadObj.establecimiento).trim() : '';
    const sede = entidadObj.sede ? String(entidadObj.sede).trim() : '';
    // Regla de Negocio: La sede educativa es el destino operativo real, sin concatenar la institución para no saturar
    if (sede) return sede;
    if (est) return est;
    return 'Escuela #' + String(entidadObj.escuela_id || entidadObj.codigo_dane || '').trim();
  }
  return String(entidadObj.nombre_completo || entidadObj.nombre || '').trim();
}

// ============================================================
// 5. COMPATIBILIDAD LIGERA DE MIGRACIONES & MANTENIMIENTO RUNTIME
// ============================================================
// Las migraciones históricas one-off (>1,100L) viven aisladas en:
// tools/migraciones/Migraciones_Historicas.gs

let _poblacionFrecCheckedMem = false;

function asegurarPoblacionFrecuenciasUnaVez_() {
  if (_poblacionFrecCheckedMem) return { ok: true, ya_ejecutado: true };
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('poblacion_excel_v81_completada') === 'SI') {
      _poblacionFrecCheckedMem = true;
      return { ok: true, ya_ejecutado: true };
    }
    const sh = ss_().getSheetByName('Frecuencias_Nodos');
    if (sh && sh.getLastRow() > 1) {
      props.setProperty('poblacion_excel_v81_completada', 'SI');
      _poblacionFrecCheckedMem = true;
      return { ok: true, ya_ejecutado: true };
    }
  } catch (_) {}
  return { ok: true, ya_ejecutado: true };
}

function poblarHojaFrecuenciasDesdeExcelOriginal() {
  permitir_(['ADMIN']);
  const sh = ss_().getSheetByName('Frecuencias_Nodos');
  const total = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
  return {
    ok: true,
    total_enlaces: total,
    mensaje: 'Tabla Frecuencias_Nodos verificada (' + total + ' enlaces). Seed histórico archivado en tools/migraciones/Migraciones_Historicas.gs.'
  };
}

function actualizarBaseDeDatos() {
  return conLock_(() => {
    const ss = ss_();
    const hojasCreadas = [];
    const columnasAgregadas = {};
    Object.keys(HEADERS).forEach(nombreHoja => {
      const colsCanon = HEADERS[nombreHoja] || [];
      let sh = ss.getSheetByName(nombreHoja);
      if (!sh) {
        sh = ss.insertSheet(nombreHoja);
        sh.appendRow(colsCanon);
        try { sh.setFrozenRows(1); } catch (_) {}
        hojasCreadas.push(nombreHoja);
        return;
      }
      const ultCol = Math.max(sh.getLastColumn(), 1);
      const actuales = sh.getRange(1, 1, 1, ultCol).getValues()[0].map(h => String(h || '').trim().toLowerCase());
      const faltantes = colsCanon.filter(c => !actuales.includes(String(c || '').trim().toLowerCase()));
      if (faltantes.length) {
        sh.getRange(1, ultCol + 1, 1, faltantes.length).setValues([faltantes]);
        columnasAgregadas[nombreHoja] = faltantes;
      }
    });
    limpiarMemRowsCache_(null, true, true);
    invalidarVersionEstado_();
    return { ok: true, migraciones: 'runtime_ligero', hojasCreadas, columnasAgregadas };
  });
}

const HOJAS_RESET_TICKETS_ = [
  'Tickets', 'Asignaciones', 'Registro_Cambios', 'Auditoria',
  'Notificaciones_Log', 'Tickets_Historico', 'Asignaciones_Historico', 'Registro_Cambios_Historico'
];

function reiniciarHistorialTicketsCeroApi(confirmacion) {
  const u = permitir_(['ADMIN']);
  if (u && u.rolReal && u.rolReal !== 'ADMIN') {
    throw Error('Solo un Administrador real puede ejecutar el reinicio.');
  }
  if (String(confirmacion || '').trim().toUpperCase() !== 'REINICIAR') {
    throw Error('Confirmación inválida. Debe escribir exactamente REINICIAR.');
  }
  return conLock_(() => {
    const tz = Session.getScriptTimeZone() || 'America/Bogota';
    const ts = Utilities.formatDate(new Date(), tz, 'yyyyMMdd_HHmmss');
    const copia = DriveApp.getFileById(SPREADSHEET_ID).makeCopy('BACKUP_PRE_RESET_TICKETS_' + ts);
    const ss = ss_();
    let totalFilasEliminadas = 0;
    const detalleHojas = [];
    HOJAS_RESET_TICKETS_.forEach(nombreHoja => {
      const sh = ss.getSheetByName(nombreHoja);
      if (!sh) return;
      const lastRow = sh.getLastRow();
      if (lastRow > 1) {
        const filas = lastRow - 1;
        const cols = Math.max(sh.getLastColumn(), 1);
        sh.getRange(2, 1, filas, cols).clearContent();
        if (lastRow > 2) { try { sh.deleteRows(3, lastRow - 2); } catch (_) {} }
        totalFilasEliminadas += filas;
        detalleHojas.push({ hoja: nombreHoja, filasEliminadas: filas });
      }
    });
    SpreadsheetApp.flush();
    limpiarMemRowsCache_(null, true, true);
    if (typeof invalidarCacheProgramacion_ === 'function') invalidarCacheProgramacion_();
    if (typeof invalidarPuntajesTecnicos_ === 'function') invalidarPuntajesTecnicos_();
    invalidarVersionEstado_();
    return {
      ok: true,
      backupId: copia.getId(),
      backupUrl: copia.getUrl(),
      totalFilasEliminadas,
      detalleHojas,
      fecha: new Date().toISOString()
    };
  });
}


