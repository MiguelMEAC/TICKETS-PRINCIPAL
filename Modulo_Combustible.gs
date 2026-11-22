/**
 * Modulo_Combustible.gs — Backend Principal para Flota, Parque Automotor y Odómetros.
 * Complementado por Modulo_Combustible_Logs.gs (bitácoras, edición/eliminación de registros y reportes).
 * Sistema de Gestión de Tickets · OCA TICS
 */

const ROLES_FLOTA_ = ['ADMIN', 'SOPORTE', 'JEFE_SOPORTE', 'PROGRAMACION'];
let _flotaHojasVerificadasMem_ = false;
let _memFlotaVer_ = null;
let _memFlotaBundle_ = null;
let _memFlotaBundleVer_ = null;

// ============================================================
// 1. INICIALIZACIÓN, CACHÉ DISTRIBUIDA Y RECÁLCULO DE ODÓMETROS
// ============================================================

function ahoraColombia_(fmt) {
  return Utilities.formatDate(new Date(), 'GMT-5', fmt || 'yyyy-MM-dd HH:mm:ss');
}

function clavePlacaNorm_(placa) {
  return String(placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function generarIdRegistroFlota_(prefijo) {
  const ts = Utilities.formatDate(new Date(), 'GMT-5', 'yyyyMMddHHmmss');
  const sufijo = Utilities.getUuid().replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase();
  return prefijo + ts + '-' + sufijo;
}

function obtenerVersionCacheFlota_() {
  if (_memFlotaVer_) return _memFlotaVer_;
  try {
    const cache = CacheService.getScriptCache();
    if (cache) {
      let ver = cache.get('flota_ver_v1');
      if (!ver) {
        ver = String(Date.now());
        cache.put('flota_ver_v1', ver, 1800);
      }
      _memFlotaVer_ = ver;
      return ver;
    }
  } catch (_) {}
  _memFlotaVer_ = String(Date.now());
  return _memFlotaVer_;
}

function invalidarCacheFlota_() {
  const nueva = Date.now() + '_' + Math.floor(Math.random() * 10000);
  _memFlotaVer_ = nueva;
  _memFlotaBundle_ = null;
  _memFlotaBundleVer_ = null;
  try {
    const cache = CacheService.getScriptCache();
    if (cache) cache.put('flota_ver_v1', nueva, 1800);
  } catch (_) {}
  return nueva;
}

function cacheGetJsonFlota_(key) {
  try {
    const cache = CacheService.getScriptCache();
    const hit = cache ? cache.get(key) : null;
    return hit ? JSON.parse(hit) : null;
  } catch (_) {
    return null;
  }
}

function cachePutJsonFlota_(key, obj, ttl) {
  try {
    const cache = CacheService.getScriptCache();
    if (!cache) return;
    const json = JSON.stringify(obj);
    if (json.length < 95000) cache.put(key, json, ttl || 1800);
  } catch (_) {}
}

function precargarMetaCacheFlota_() {
  if (_flotaHojasVerificadasMem_ && _memFlotaVer_) return _memFlotaVer_;
  let cache = null;
  try {
    cache = CacheService.getScriptCache();
    if (cache) {
      const hit = cache.getAll(['flota_schema_ok_v1', 'flota_ver_v1']);
      if (hit && hit.flota_schema_ok_v1 === '1') _flotaHojasVerificadasMem_ = true;
      if (hit && hit.flota_ver_v1) _memFlotaVer_ = hit.flota_ver_v1;
    }
  } catch (_) {}
  if (!_flotaHojasVerificadasMem_) inicializarHojasCombustible_();
  if (!_memFlotaVer_) {
    _memFlotaVer_ = String(Date.now());
    try {
      if (!cache) cache = CacheService.getScriptCache();
      if (cache) cache.put('flota_ver_v1', _memFlotaVer_, 1800);
    } catch (_) {}
  }
  return _memFlotaVer_;
}

function leerCacheVistaYBundleFlota_(cacheKey, ver) {
  const bundleKey = 'flota_raw_' + ver;
  try {
    const cache = CacheService.getScriptCache();
    if (cache) {
      const lote = cache.getAll([cacheKey, bundleKey, bundleKey + '_chunks']);
      if (lote && lote[cacheKey]) {
        return { hit: JSON.parse(lote[cacheKey]), bundleJson: null, yaBuscado: true, esChunked: false };
      }
      return {
        hit: null,
        bundleJson: (lote && lote[bundleKey]) ? lote[bundleKey] : null,
        yaBuscado: true,
        esChunked: Boolean(lote && lote[bundleKey + '_chunks'])
      };
    }
  } catch (_) {}
  return { hit: null, bundleJson: null, yaBuscado: false, esChunked: false };
}

function normalizarFechaHoraFlota_(val) {
  if (!val) return '';
  if (val instanceof Date) return Utilities.formatDate(val, 'GMT-5', 'yyyy-MM-dd HH:mm:ss');
  return String(val).trim();
}

function compactarFilaFlota_(campos, row) {
  const out = {};
  if (row && row._row !== undefined) out._row = Number(row._row);
  for (let i = 0; i < campos.length; i++) {
    const k = campos[i];
    const v = row[k];
    if (v === undefined || v === null || v === '') continue;
    if (k === 'fecha') out[k] = normalizarFechaYMD_(v);
    else if (k === 'fecha_registro' || k === 'fecha_creacion') out[k] = normalizarFechaHoraFlota_(v);
    else out[k] = v;
  }
  return out;
}

function serializarBundleFlota_(vehiculosRows, jornadasRows, tanqueadasRows) {
  return {
    vehiculos: (vehiculosRows || []).map(r => compactarFilaFlota_(HEADERS.Vehiculos, r)),
    jornadas: (jornadasRows || []).map(r => compactarFilaFlota_(HEADERS.Control_Kilometraje, r)),
    tanqueadas: (tanqueadasRows || []).map(r => compactarFilaFlota_(HEADERS.Control_Combustible, r))
  };
}

function guardarBundleFlotaEnCache_(ver, bundle) {
  const key = 'flota_raw_' + ver;
  const json = JSON.stringify(bundle);
  if (json.length < 85000) {
    try {
      const cache = CacheService.getScriptCache();
      if (cache) cache.put(key, json, 1800);
    } catch (_) {}
  } else if (typeof cachePutGrandes_ === 'function') {
    cachePutGrandes_(key, bundle, 1800);
  }
  return json;
}

function obtenerBundleFlota_(ver, cachedMeta) {
  const v = ver || precargarMetaCacheFlota_();
  if (_memFlotaBundle_ && _memFlotaBundleVer_ === v) return _memFlotaBundle_;

  const meta = cachedMeta || {};
  if (meta.bundleJson) {
    try {
      const parsed = JSON.parse(meta.bundleJson);
      if (parsed && Array.isArray(parsed.vehiculos)) {
        _memFlotaBundle_ = parsed;
        _memFlotaBundleVer_ = v;
        return parsed;
      }
    } catch (_) {}
  }

  const key = 'flota_raw_' + v;
  if (!meta.yaBuscado) {
    const hit = cacheGetJsonFlota_(key);
    if (hit && Array.isArray(hit.vehiculos)) {
      _memFlotaBundle_ = hit;
      _memFlotaBundleVer_ = v;
      return hit;
    }
  }
  if ((!meta.yaBuscado || meta.esChunked) && typeof cacheGetGrandes_ === 'function') {
    const chunkHit = cacheGetGrandes_(key);
    if (chunkHit && Array.isArray(chunkHit.vehiculos)) {
      _memFlotaBundle_ = chunkHit;
      _memFlotaBundleVer_ = v;
      return chunkHit;
    }
  }

  const bundle = serializarBundleFlota_(
    rows_('Vehiculos'),
    rows_('Control_Kilometraje'),
    rows_('Control_Combustible')
  );
  _memFlotaBundle_ = bundle;
  _memFlotaBundleVer_ = v;
  guardarBundleFlotaEnCache_(v, bundle);
  return bundle;
}

function inicializarHojasCombustible_(forzar) {
  let cache = null;
  if (!forzar) {
    if (_flotaHojasVerificadasMem_) return;
    try {
      cache = CacheService.getScriptCache();
      if (cache && cache.get('flota_schema_ok_v1') === '1') {
        _flotaHojasVerificadasMem_ = true;
        return;
      }
    } catch (_) {}
  }

  const ss = ss_();
  const hojasRequeridas = [
    { nombre: 'Vehiculos', cabeceras: HEADERS.Vehiculos },
    { nombre: 'Control_Kilometraje', cabeceras: HEADERS.Control_Kilometraje },
    { nombre: 'Control_Combustible', cabeceras: HEADERS.Control_Combustible }
  ];

  hojasRequeridas.forEach(h => {
    let sh = ss.getSheetByName(h.nombre);
    if (!sh) {
      sh = ss.insertSheet(h.nombre);
      sh.getRange(1, 1, 1, h.cabeceras.length).setValues([h.cabeceras]).setFontWeight('bold');
      sh.setFrozenRows(1);
      limpiarMemRowsCache_(h.nombre, true);
    } else if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, h.cabeceras.length).setValues([h.cabeceras]).setFontWeight('bold');
      sh.setFrozenRows(1);
      limpiarMemRowsCache_(h.nombre, true);
    } else {
      const cols = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(c => String(c || '').trim());
      const faltantes = h.cabeceras.filter(c => !cols.includes(c));
      if (faltantes.length > 0) {
        sh.getRange(1, cols.length + 1, 1, faltantes.length).setValues([faltantes]).setFontWeight('bold');
        limpiarMemRowsCache_(h.nombre, true);
      }
    }
  });

  _flotaHojasVerificadasMem_ = true;
  try {
    if (!cache) cache = CacheService.getScriptCache();
    if (cache) cache.put('flota_schema_ok_v1', '1', 21600);
  } catch (_) {}
}

function normalizarFechaYMD_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'GMT-5', 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10);
  const mLat = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (mLat) {
    return mLat[3] + '-' + mLat[2].padStart(2, '0') + '-' + mLat[1].padStart(2, '0');
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return Utilities.formatDate(d, 'GMT-5', 'yyyy-MM-dd');
  }
  return s;
}

function resolverTecnicoFlota_(tecId, fallbackNombre) {
  const idLim = String(tecId || '').trim();
  if (!idLim || idLim === 'SIN_ASIGNAR') {
    return { id: 'SIN_ASIGNAR', nombre: '[Sin Asignar / En Reserva]' };
  }
  let encontrado = null;
  try {
    if (typeof catalogoActivo_ === 'function') {
      encontrado = (catalogoActivo_('Tecnicos') || []).find(t => String(t.tecnico_id || '').trim() === idLim);
    }
  } catch (_) {}
  if (!encontrado) {
    encontrado = (rows_('Tecnicos') || []).find(t => String(t.tecnico_id || '').trim() === idLim);
  }
  if (encontrado) {
    return { id: String(encontrado.tecnico_id).trim(), nombre: String(encontrado.nombre || fallbackNombre || idLim).trim() };
  }
  return { id: idLim, nombre: String(fallbackNombre || idLim).trim() };
}

function calcularMaxOdometroLogs_(vId, jornadas) {
  let maxKm = 0;
  (jornadas || []).forEach(j => {
    if (String(j.vehiculo_id || '') !== vId) return;
    const ki = Number(j.km_inicial || 0);
    const kf = Number(j.km_final || 0);
    if (isFinite(ki) && ki > maxKm) maxKm = ki;
    if (isFinite(kf) && kf > maxKm) maxKm = kf;
  });
  return maxKm;
}

function obtenerOdometroPrevioCronologicoFlota_(veh, fechaYMD, jornadasVeh) {
  let maxPrev = Number(veh.kilometraje_inicial || 0);
  const fechaTarget = normalizarFechaYMD_(fechaYMD);
  (jornadasVeh || []).forEach(j => {
    const f = normalizarFechaYMD_(j.fecha);
    if (f && fechaTarget && f < fechaTarget) {
      const kf = Number(j.km_final || 0);
      const ki = Number(j.km_inicial || 0);
      if (isFinite(kf) && kf > maxPrev) maxPrev = kf;
      else if (isFinite(ki) && ki > maxPrev) maxPrev = ki;
    }
  });
  return maxPrev;
}

function recalcularOdometroVehiculo_(vehiculoId, overrideActualOpt, ctxOpt) {
  const vId = String(vehiculoId || '').trim();
  let vehiculos;
  let jornadas;

  if (ctxOpt && Array.isArray(ctxOpt.vehiculosRows)) {
    vehiculos = ctxOpt.vehiculosRows;
    jornadas = ctxOpt.jornadasRows || rows_('Control_Kilometraje');
  } else {
    limpiarMemRowsCache_('Vehiculos');
    limpiarMemRowsCache_('Control_Kilometraje');
    vehiculos = rows_('Vehiculos');
    jornadas = rows_('Control_Kilometraje');
  }

  const v = vehiculos.find(item => String(item.vehiculo_id || '') === vId);
  if (!v) return 0;

  let nuevoActual = 0;
  if (overrideActualOpt !== undefined && overrideActualOpt !== null && String(overrideActualOpt).trim() !== '') {
    const ov = Number(overrideActualOpt);
    if (!isFinite(ov) || ov < 0) {
      throw new Error('El odómetro actual debe ser un número mayor o igual a cero.');
    }
    nuevoActual = Math.round(ov);
  } else {
    const kmIni = Number(v.kilometraje_inicial || 0);
    const maxLogs = calcularMaxOdometroLogs_(vId, jornadas);
    nuevoActual = Math.max(isFinite(kmIni) ? kmIni : 0, maxLogs);
  }

  const prevActual = Number(v.kilometraje_actual || 0);
  if (nuevoActual !== prevActual) {
    update_('Vehiculos', v._row, { kilometraje_actual: nuevoActual });
    v.kilometraje_actual = nuevoActual;
  }
  return nuevoActual;
}

// ============================================================
// 2. COMPILADORES PUROS Y CONSULTAS DE PARQUE AUTOMOTOR
// ============================================================

function compilarVehiculosFlotaDesdeDatos_(vehiculosRows, jornadasRows, tanqueadasRows, hoyStr) {
  const hoy = hoyStr || ahoraColombia_('yyyy-MM-dd');
  const mesActualStr = hoy.substring(0, 7);

  const jornadasPorVeh = {};
  (jornadasRows || []).forEach(j => {
    const id = String(j.vehiculo_id || '').trim();
    if (!id) return;
    if (!jornadasPorVeh[id]) jornadasPorVeh[id] = [];
    jornadasPorVeh[id].push(j);
  });

  const tanqueadasPorVeh = {};
  (tanqueadasRows || []).forEach(t => {
    const id = String(t.vehiculo_id || '').trim();
    if (!id) return;
    if (!tanqueadasPorVeh[id]) tanqueadasPorVeh[id] = [];
    tanqueadasPorVeh[id].push(t);
  });

  const activos = (vehiculosRows || []).filter(v => String(v.activo || '').toUpperCase() === 'SI');
  return serializarParaCliente_(activos.map(v => {
    const vId = String(v.vehiculo_id || '').trim();
    const jornadasVehiculo = jornadasPorVeh[vId] || [];
    const tanqueadasVehiculo = tanqueadasPorVeh[vId] || [];

    const jornadaHoy = jornadasVehiculo.find(j => normalizarFechaYMD_(j.fecha) === hoy);
    let estadoJornada = 'SIN_INICIAR';
    if (jornadaHoy) {
      if (Number(jornadaHoy.km_final || 0) > 0) {
        estadoJornada = 'CERRADA';
      } else if (Number(jornadaHoy.km_inicial || 0) > 0) {
        estadoJornada = 'EN_RUTA';
      }
    }

    const abiertasPrevias = jornadasVehiculo
      .filter(j => {
        const f = normalizarFechaYMD_(j.fecha);
        return f && f < hoy && Number(j.km_inicial || 0) > 0 && !(Number(j.km_final || 0) > 0);
      })
      .sort((a, b) => normalizarFechaYMD_(b.fecha).localeCompare(normalizarFechaYMD_(a.fecha)));
    const abiertaPrev = abiertasPrevias.length ? abiertasPrevias[0] : null;
    const odoPrevioHoy = obtenerOdometroPrevioCronologicoFlota_(v, hoy, jornadasVehiculo);

    let kmMes = 0;
    jornadasVehiculo.forEach(j => {
      if (normalizarFechaYMD_(j.fecha).startsWith(mesActualStr)) {
        kmMes += Math.max(0, Number(j.km_recorridos || 0));
      }
    });

    let galonesMes = 0;
    let gastoMes = 0;
    tanqueadasVehiculo.forEach(t => {
      if (normalizarFechaYMD_(t.fecha).startsWith(mesActualStr)) {
        galonesMes += Math.max(0, Number(t.galones || 0));
        gastoMes += Math.max(0, Number(t.valor_total || 0));
      }
    });

    const rendimientoMes = (galonesMes > 0 && kmMes > 0) ? Number((kmMes / galonesMes).toFixed(1)) : 0;
    const costoKm = (kmMes > 0 && gastoMes > 0) ? Number((gastoMes / kmMes).toFixed(1)) : 0;

    return {
      vehiculo_id: v.vehiculo_id,
      tipo: String(v.tipo || 'MOTO').toUpperCase(),
      placa: String(v.placa || '').toUpperCase().trim(),
      marca_modelo: v.marca_modelo || '',
      nombre_identificador: v.nombre_identificador || v.placa,
      tecnico_id: v.tecnico_id || 'SIN_ASIGNAR',
      tecnico_nombre: v.tecnico_nombre || '[Sin Asignar / En Reserva]',
      tecnico_secundario_id: v.tecnico_secundario_id || '',
      tecnico_secundario_nombre: v.tecnico_secundario_nombre || '',
      kilometraje_inicial: Number(v.kilometraje_inicial || 0),
      kilometraje_actual: Number(v.kilometraje_actual || v.kilometraje_inicial || 0),
      zona_base: v.zona_base || 'GENERAL',
      estado_jornada_hoy: estadoJornada,
      jornada_hoy_inicial: jornadaHoy ? Number(jornadaHoy.km_inicial || 0) : 0,
      jornada_hoy_final: jornadaHoy ? Number(jornadaHoy.km_final || 0) : 0,
      jornada_hoy_obs: jornadaHoy ? String(jornadaHoy.observaciones || '') : '',
      odometro_previo_hoy: odoPrevioHoy,
      jornada_abierta_previa: abiertaPrev ? {
        registro_id: abiertaPrev.registro_id,
        fecha: normalizarFechaYMD_(abiertaPrev.fecha),
        km_inicial: Number(abiertaPrev.km_inicial || 0)
      } : null,
      km_mes: kmMes,
      galones_mes: Number(galonesMes.toFixed(2)),
      gasto_mes: gastoMes,
      rendimiento_km_galon: rendimientoMes,
      costo_por_km: costoKm
    };
  }));
}

function compilarHistorialVehiculoDesdeDatos_(veh, vId, jornadasRows, tanqueadasRows) {
  const ordenarDesc = (a, b) => {
    const fa = normalizarFechaYMD_(a.fecha);
    const fb = normalizarFechaYMD_(b.fecha);
    if (fb !== fa) return fb.localeCompare(fa);
    const ra = String(a.fecha_registro || '');
    const rb = String(b.fecha_registro || '');
    if (rb !== ra) return rb.localeCompare(ra);
    return Number(b._row || 0) - Number(a._row || 0);
  };

  const jornadas = (jornadasRows || [])
    .filter(j => String(j.vehiculo_id || '').trim() === vId)
    .sort(ordenarDesc)
    .map(j => Object.assign({}, j, { fecha: normalizarFechaYMD_(j.fecha) }));

  const tanqueadas = (tanqueadasRows || [])
    .filter(t => String(t.vehiculo_id || '').trim() === vId)
    .sort(ordenarDesc)
    .map(t => Object.assign({}, t, { fecha: normalizarFechaYMD_(t.fecha) }));

  return serializarParaCliente_({
    vehiculo: veh ? {
      vehiculo_id: veh.vehiculo_id,
      placa: veh.placa,
      nombre_identificador: veh.nombre_identificador,
      kilometraje_inicial: Number(veh.kilometraje_inicial || 0),
      kilometraje_actual: Number(veh.kilometraje_actual || 0)
    } : null,
    jornadas: jornadas,
    tanqueadas: tanqueadas
  });
}

function publicarEstadoFlotaTrasMutacion_(vId, vehiculosRows, jornadasRows, tanqueadasRows, incluirHistorial) {
  const nuevaVer = Date.now() + '_' + Math.floor(Math.random() * 10000);
  _memFlotaVer_ = nuevaVer;
  const hoyStr = ahoraColombia_('yyyy-MM-dd');
  const bundle = serializarBundleFlota_(vehiculosRows, jornadasRows, tanqueadasRows);
  _memFlotaBundleVer_ = nuevaVer;
  _memFlotaBundle_ = bundle;

  const vehiculos = compilarVehiculosFlotaDesdeDatos_(bundle.vehiculos, bundle.jornadas, bundle.tanqueadas, hoyStr);
  const lote = { flota_ver_v1: nuevaVer };
  const vehJson = JSON.stringify(vehiculos);
  if (vehJson.length < 95000) lote['flota_veh_' + nuevaVer + '_' + hoyStr] = vehJson;
  const rawJson = JSON.stringify(bundle);
  if (rawJson.length < 85000) lote['flota_raw_' + nuevaVer] = rawJson;

  let historial = null;
  if (incluirHistorial && vId) {
    const vObj = bundle.vehiculos.find(item => String(item.vehiculo_id || '').trim() === vId) || null;
    historial = compilarHistorialVehiculoDesdeDatos_(vObj, vId, bundle.jornadas, bundle.tanqueadas);
    const histJson = JSON.stringify(historial);
    if (histJson.length < 95000) lote['flota_hist_' + nuevaVer + '_' + vId] = histJson;
  }

  try {
    const cache = CacheService.getScriptCache();
    if (cache) {
      try {
        cache.putAll(lote, 1800);
      } catch (_) {
        try { cache.put('flota_ver_v1', nuevaVer, 1800); } catch (__) {}
      }
      if (rawJson.length >= 85000 && typeof cachePutGrandes_ === 'function') {
        cachePutGrandes_('flota_raw_' + nuevaVer, bundle, 1800);
      }
    }
  } catch (_) {}

  return historial ? { vehiculos: vehiculos, historial: historial } : { vehiculos: vehiculos };
}

function listarVehiculosFlota() {
  permitir_(ROLES_FLOTA_);
  const ver = precargarMetaCacheFlota_();
  const hoyStr = ahoraColombia_('yyyy-MM-dd');
  const cacheKey = 'flota_veh_' + ver + '_' + hoyStr;
  const cached = leerCacheVistaYBundleFlota_(cacheKey, ver);
  if (Array.isArray(cached.hit)) return cached.hit;

  const bundle = obtenerBundleFlota_(ver, cached);
  const res = compilarVehiculosFlotaDesdeDatos_(bundle.vehiculos, bundle.jornadas, bundle.tanqueadas, hoyStr);
  cachePutJsonFlota_(cacheKey, res, 1800);
  return res;
}

function obtenerTecnicosParaFlota() {
  permitir_(ROLES_FLOTA_);
  return serializarParaCliente_(catalogoActivo_('Tecnicos'));
}

function obtenerDatosInicialesFlota(omitirTecnicos) {
  permitir_(ROLES_FLOTA_);
  const payload = { vehiculos: listarVehiculosFlota() };
  if (!omitirTecnicos) {
    payload.tecnicos = obtenerTecnicosParaFlota();
  }
  return payload;
}

// ============================================================
// 3. CRUD DE VEHÍCULOS CON CONLOCK, AUDITORÍA Y EDICIÓN DE KM
// ============================================================

function guardarVehiculoFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  if (!datos || typeof datos !== 'object') throw new Error('Datos del vehículo inválidos.');

  const placa = String(datos.placa || '').toUpperCase().trim();
  const placaNorm = clavePlacaNorm_(placa);
  if (!placa || !placaNorm) throw new Error('La placa del vehículo es obligatoria.');

  const tipo = String(datos.tipo || 'MOTO').toUpperCase().trim();
  if (!['MOTO', 'CAMIONETA'].includes(tipo)) throw new Error('Tipo de vehículo no válido (MOTO o CAMIONETA).');

  const marca = String(datos.marca_modelo || '').trim();
  const nombreIdent = String(datos.nombre_identificador || placa).trim();
  if (!nombreIdent) throw new Error('El nombre identificador es obligatorio.');

  const rawKmIni = datos.kilometraje_inicial;
  const kmBase = (rawKmIni === '' || rawKmIni === null || rawKmIni === undefined) ? 0 : Number(rawKmIni);
  if (!isFinite(kmBase) || kmBase < 0) {
    throw new Error('El kilometraje inicial debe ser un número válido mayor o igual a cero.');
  }

  const tieneKmActualInput = datos.kilometraje_actual !== undefined && datos.kilometraje_actual !== null && String(datos.kilometraje_actual).trim() !== '';
  const kmActualInput = tieneKmActualInput ? Number(datos.kilometraje_actual) : null;
  if (tieneKmActualInput && (!isFinite(kmActualInput) || kmActualInput < 0)) {
    throw new Error('El odómetro actual debe ser un número válido mayor o igual a cero.');
  }

  const tecPrin = resolverTecnicoFlota_(datos.tecnico_id, datos.tecnico_nombre);
  let tecSec = { id: '', nombre: '' };
  if (tipo === 'CAMIONETA' && datos.tecnico_secundario_id && String(datos.tecnico_secundario_id).trim() !== 'SIN_ASIGNAR') {
    tecSec = resolverTecnicoFlota_(datos.tecnico_secundario_id, datos.tecnico_secundario_nombre);
    if (tecSec.id && tecSec.id === tecPrin.id) {
      throw new Error('El segundo técnico no puede ser el mismo conductor principal.');
    }
  }
  const zona = String(datos.zona_base || 'BUCARAMANGA').toUpperCase().trim();

  return conLock_(function() {
    limpiarMemRowsCache_('Vehiculos');
    limpiarMemRowsCache_('Control_Kilometraje');
    limpiarMemRowsCache_('Control_Combustible');
    const todos = rows_('Vehiculos').map(v => Object.assign({}, v));
    const jornadasRows = rows_('Control_Kilometraje');
    const tanqueadasRows = rows_('Control_Combustible');
    const reqId = String(datos.vehiculo_id || '').trim();

    if (reqId) {
      const vExistente = todos.find(v => String(v.vehiculo_id || '').trim() === reqId);
      if (!vExistente) throw new Error('Vehículo no encontrado para editar: ' + reqId);

      const placaOcupada = todos.find(v =>
        String(v.vehiculo_id || '').trim() !== reqId &&
        String(v.activo || '').toUpperCase() === 'SI' &&
        clavePlacaNorm_(v.placa) === placaNorm
      );
      if (placaOcupada) {
        throw new Error('Ya existe otro vehículo activo con la placa ' + placaOcupada.placa + '.');
      }

      const prevIni = Number(vExistente.kilometraje_inicial || 0);
      const prevAct = Number(vExistente.kilometraje_actual || 0);
      const maxLogs = calcularMaxOdometroLogs_(reqId, jornadasRows);

      let kmActualFinal = prevAct;
      if (tieneKmActualInput) {
        if (Math.round(kmActualInput) !== Math.round(prevAct)) {
          kmActualFinal = Math.round(kmActualInput);
        } else {
          kmActualFinal = Math.max(Math.round(kmBase), maxLogs, Math.round(prevAct));
          if (Math.round(kmBase) < prevIni && maxLogs <= Math.round(kmBase) && prevAct === prevIni) {
            kmActualFinal = Math.round(kmBase);
          }
        }
      } else {
        kmActualFinal = Math.max(Math.round(kmBase), maxLogs, Math.round(prevAct));
      }

      const cambios = {
        tipo: tipo,
        placa: placa,
        marca_modelo: marca,
        nombre_identificador: nombreIdent,
        tecnico_id: tecPrin.id,
        tecnico_nombre: tecPrin.nombre,
        tecnico_secundario_id: tecSec.id,
        tecnico_secundario_nombre: tecSec.nombre,
        kilometraje_inicial: Math.round(kmBase),
        kilometraje_actual: Math.max(0, Math.round(kmActualFinal)),
        zona_base: zona
      };

      update_('Vehiculos', vExistente._row, cambios);
      const resumenAntes = 'placa:' + vExistente.placa + ' ini:' + prevIni + ' act:' + prevAct + ' tec:' + vExistente.tecnico_id;
      const resumenDesp = 'placa:' + placa + ' ini:' + cambios.kilometraje_inicial + ' act:' + cambios.kilometraje_actual + ' tec:' + tecPrin.id;
      audit_(u, 'Vehiculos', reqId, 'EDITAR_VEHICULO', 'kilometraje_inicial/actual', resumenAntes, resumenDesp, nombreIdent);

      Object.assign(vExistente, cambios);
      const pub = publicarEstadoFlotaTrasMutacion_(reqId, todos, jornadasRows, tanqueadasRows, false);
      return {
        ok: true,
        mensaje: 'Vehículo ' + placa + ' actualizado con éxito.',
        vehiculo_id: reqId,
        kilometraje_inicial: cambios.kilometraje_inicial,
        kilometraje_actual: cambios.kilometraje_actual,
        vehiculos: pub.vehiculos
      };
    } else {
      const activoDuplicado = todos.find(v =>
        String(v.activo || '').toUpperCase() === 'SI' &&
        clavePlacaNorm_(v.placa) === placaNorm
      );
      if (activoDuplicado) {
        throw new Error('Ya existe un vehículo activo con la placa ' + activoDuplicado.placa + '. Usa el botón Editar en su tarjeta.');
      }

      const kmIniRound = Math.round(kmBase);
      const kmActRound = tieneKmActualInput ? Math.max(kmIniRound, Math.round(kmActualInput)) : kmIniRound;
      const vId = id_('VEH-', 'Vehiculos', 'vehiculo_id', todos);
      const ahora = ahoraColombia_();

      const nuevoVeh = {
        vehiculo_id: vId,
        tipo: tipo,
        placa: placa,
        marca_modelo: marca,
        nombre_identificador: nombreIdent,
        tecnico_id: tecPrin.id,
        tecnico_nombre: tecPrin.nombre,
        kilometraje_inicial: kmIniRound,
        kilometraje_actual: kmActRound,
        zona_base: zona,
        activo: 'SI',
        fecha_creacion: ahora,
        tecnico_secundario_id: tecSec.id,
        tecnico_secundario_nombre: tecSec.nombre
      };

      append_('Vehiculos', nuevoVeh);
      audit_(u, 'Vehiculos', vId, 'CREAR_VEHICULO', 'placa/km_inicial', '', placa + ' (' + kmIniRound + ' Km)', nombreIdent);

      todos.push(nuevoVeh);
      const pub = publicarEstadoFlotaTrasMutacion_(vId, todos, jornadasRows, tanqueadasRows, false);
      return { ok: true, mensaje: 'Vehículo ' + placa + ' creado exitosamente.', vehiculo_id: vId, vehiculos: pub.vehiculos };
    }
  });
}

function desactivarVehiculoFlota(vehiculoId) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  const vId = String(vehiculoId || '').trim();
  if (!vId) throw new Error('Vehículo no especificado.');

  return conLock_(function() {
    limpiarMemRowsCache_('Vehiculos');
    limpiarMemRowsCache_('Control_Kilometraje');
    limpiarMemRowsCache_('Control_Combustible');
    const todos = rows_('Vehiculos').map(v => Object.assign({}, v));
    const v = todos.find(item => String(item.vehiculo_id || '').trim() === vId);
    if (!v) throw new Error('Vehículo no encontrado: ' + vId);
    if (String(v.activo || '').toUpperCase() === 'NO') {
      throw new Error('El vehículo ' + v.placa + ' ya se encuentra dado de baja.');
    }

    update_('Vehiculos', v._row, { activo: 'NO' });
    audit_(u, 'Vehiculos', vId, 'BAJA_LOGICA_VEHICULO', 'activo', 'SI', 'NO', v.placa + ' · ' + v.nombre_identificador);
    v.activo = 'NO';
    const pub = publicarEstadoFlotaTrasMutacion_(vId, todos, rows_('Control_Kilometraje'), rows_('Control_Combustible'), false);
    return { ok: true, mensaje: 'Vehículo ' + v.placa + ' dado de baja correctamente.', vehiculo_id: vId, vehiculos: pub.vehiculos };
  });
}

function reasignarTecnicoVehiculoFlota(vehiculoId, nuevoTecnicoId) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  const vId = String(vehiculoId || '').trim();
  if (!vId) throw new Error('Vehículo no especificado.');

  return conLock_(function() {
    limpiarMemRowsCache_('Vehiculos');
    limpiarMemRowsCache_('Control_Kilometraje');
    limpiarMemRowsCache_('Control_Combustible');
    const todos = rows_('Vehiculos').map(v => Object.assign({}, v));
    const vExistente = todos.find(v => String(v.vehiculo_id || '').trim() === vId);
    if (!vExistente) throw new Error('Vehículo no encontrado: ' + vId);

    const tec = resolverTecnicoFlota_(nuevoTecnicoId, '');
    const antes = String(vExistente.tecnico_nombre || vExistente.tecnico_id || '');
    update_('Vehiculos', vExistente._row, { tecnico_id: tec.id, tecnico_nombre: tec.nombre });
    audit_(u, 'Vehiculos', vId, 'REASIGNAR_TECNICO', 'tecnico_id', antes, tec.nombre, vExistente.placa);
    vExistente.tecnico_id = tec.id;
    vExistente.tecnico_nombre = tec.nombre;
    const pub = publicarEstadoFlotaTrasMutacion_(vId, todos, rows_('Control_Kilometraje'), rows_('Control_Combustible'), false);
    return { ok: true, mensaje: 'Vehículo ' + vExistente.placa + ' reasignado a: ' + tec.nombre, vehiculo_id: vId, vehiculos: pub.vehiculos };
  });
}
