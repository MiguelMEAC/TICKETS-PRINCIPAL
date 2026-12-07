/**
 * Modulo_Combustible.gs — Servicio Consolidado de Flota, Vehículos, Odómetros y Combustible.
 * Consolidado desde Modulo_Combustible.gs y Modulo_Combustible_Logs.gs.
 */

/* --- SOURCE: Modulo_Combustible.gs --- */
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
  return Utilities.formatDate(new Date(), 'America/Bogota', fmt || 'yyyy-MM-dd HH:mm:ss');
}

function clavePlacaNorm_(placa) {
  return String(placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function generarIdRegistroFlota_(prefijo) {
  const ts = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyyMMddHHmmss');
  const sufijo = Utilities.getUuid().replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase();
  return prefijo + ts + '-' + sufijo;
}

function normalizarClaveFlota_(key) {
  const s = String(key || '').trim();
  if (s.length <= 200) return s;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return s.slice(0, 120) + '_' + (h >>> 0).toString(36);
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
  const kNorm = normalizarClaveFlota_(key);
  try {
    const cache = CacheService.getScriptCache();
    const hit = cache ? cache.get(kNorm) : null;
    if (hit) return JSON.parse(hit);
    if (typeof cacheGetGrandes_ === 'function') {
      const big = cacheGetGrandes_(kNorm);
      if (big !== null && big !== undefined) return big;
    }
    return null;
  } catch (_) {
    return null;
  }
}

function cachePutJsonFlota_(key, obj, ttl) {
  const kNorm = normalizarClaveFlota_(key);
  try {
    const cache = CacheService.getScriptCache();
    if (!cache) return;
    const json = JSON.stringify(obj);
    if (json.length < 60000) {
      cache.put(kNorm, json, ttl || 1800);
    } else if (typeof cachePutGrandes_ === 'function') {
      cachePutGrandes_(kNorm, obj, ttl || 1800);
    }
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
  const kVista = normalizarClaveFlota_(cacheKey);
  const bundleKey = normalizarClaveFlota_('flota_raw_' + ver);
  try {
    const cache = CacheService.getScriptCache();
    if (cache) {
      const lote = cache.getAll([kVista, kVista + '_chunks', bundleKey, bundleKey + '_chunks']);
      if (lote && lote[kVista]) {
        return { hit: JSON.parse(lote[kVista]), bundleJson: null, yaBuscado: true, esChunked: false };
      }
      if (lote && lote[kVista + '_chunks'] && typeof cacheGetGrandes_ === 'function') {
        const bigVista = cacheGetGrandes_(kVista);
        if (bigVista !== null && bigVista !== undefined) {
          return { hit: bigVista, bundleJson: null, yaBuscado: true, esChunked: false };
        }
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
  if (val instanceof Date) {
    if (isNaN(val.getTime()) || val.getFullYear() <= 1900) return '';
    return Utilities.formatDate(val, 'America/Bogota', 'yyyy-MM-dd HH:mm:ss');
  }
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
    tableCachedO1_('Vehiculos', 300),
    tableCachedO1_('Control_Kilometraje', 180),
    tableCachedO1_('Control_Combustible', 180)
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

  conLock_(function() {
    if (!forzar && _flotaHojasVerificadasMem_) return;
    try {
      if (!cache) cache = CacheService.getScriptCache();
      if (!forzar && cache && cache.get('flota_schema_ok_v1') === '1') {
        _flotaHojasVerificadasMem_ = true;
        return;
      }
    } catch (_) {}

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
        const cols = obtenerHeadersHoja_(h.nombre).map(c => String(c || '').trim());
        const colsLow = cols.map(c => c.toLowerCase());
        const faltantes = h.cabeceras.filter(c => !colsLow.includes(String(c || '').trim().toLowerCase()));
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
  });
}

function esFechaCalendarioValidaYMD_(anioStr, mesStr, diaStr) {
  const a = Number(anioStr), m = Number(mesStr), d = Number(diaStr);
  if (!Number.isInteger(a) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (a < 1970 || a > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(a, m - 1, d, 12, 0, 0));
  return dt.getUTCFullYear() === a && (dt.getUTCMonth() + 1) === m && dt.getUTCDate() === d;
}

function normalizarFechaYMD_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    if (isNaN(val.getTime()) || val.getFullYear() <= 1900) return '';
    return Utilities.formatDate(val, 'America/Bogota', 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  if (!s) return '';
  // Timestamp ISO completo con hora (validando primero fecha calendario exacta sin rollover V8)
  const mIsoTs = s.match(/^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}/);
  if (mIsoTs) {
    if (!esFechaCalendarioValidaYMD_(mIsoTs[1], mIsoTs[2], mIsoTs[3])) return '';
    const dtIso = new Date(s);
    if (!isNaN(dtIso.getTime()) && dtIso.getFullYear() > 1900) {
      return Utilities.formatDate(dtIso, 'America/Bogota', 'yyyy-MM-dd');
    }
    return '';
  }
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|\s)/);
  if (mIso) {
    return esFechaCalendarioValidaYMD_(mIso[1], mIso[2], mIso[3])
      ? (mIso[1] + '-' + mIso[2] + '-' + mIso[3])
      : '';
  }
  const mLat = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:$|\s)/);
  if (mLat) {
    const dd = mLat[1].padStart(2, '0');
    const mm = mLat[2].padStart(2, '0');
    const yyyy = mLat[3];
    return esFechaCalendarioValidaYMD_(yyyy, mm, dd) ? (yyyy + '-' + mm + '-' + dd) : '';
  }
  return '';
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
    encontrado = leerFilaPorIdO1_('Tecnicos', 'tecnico_id', idLim)
      || (tableCachedO1_('Tecnicos', 300) || []).find(t => String(t.tecnico_id || '').trim() === idLim);
  }
  if (encontrado) {
    return { id: String(encontrado.tecnico_id).trim(), nombre: String(encontrado.nombre || fallbackNombre || idLim).trim() };
  }
  return { id: idLim, nombre: String(fallbackNombre || idLim).trim() };
}

function calcularMaxOdometroLogs_(vId, jornadas) {
  const targetId = String(vId || '').trim();
  let maxKm = 0;
  (jornadas || []).forEach(j => {
    if (String(j.vehiculo_id || '').trim() !== targetId) return;
    const ki = Number(j.km_inicial || 0);
    const kf = Number(j.km_final || 0);
    if (isFinite(ki) && ki > maxKm) maxKm = ki;
    if (isFinite(kf) && kf > maxKm) maxKm = kf;
  });
  return maxKm;
}

function obtenerOdometroPrevioCronologicoFlota_(veh, fechaYMD, jornadasVeh) {
  let maxPrev = Number(veh.kilometraje_inicial || 0);
  if (!isFinite(maxPrev) || maxPrev < 0) maxPrev = 0;
  let hayLogPrevio = false;
  const fechaTarget = normalizarFechaYMD_(fechaYMD);
  (jornadasVeh || []).forEach(j => {
    const f = normalizarFechaYMD_(j.fecha);
    if (f && fechaTarget && f < fechaTarget) {
      hayLogPrevio = true;
      const kf = Number(j.km_final || 0);
      const ki = Number(j.km_inicial || 0);
      if (isFinite(kf) && kf > maxPrev) maxPrev = kf;
      else if (isFinite(ki) && ki > maxPrev) maxPrev = ki;
    }
  });
  if (!hayLogPrevio) {
    const kmAct = Number(veh.kilometraje_actual || 0);
    if (isFinite(kmAct) && kmAct > maxPrev) maxPrev = kmAct;
  }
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

  const v = vehiculos.find(item => String(item.vehiculo_id || '').trim() === vId);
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
    const baseKm = (isFinite(kmIni) && kmIni > 0) ? kmIni : 0;
    nuevoActual = Math.max(baseKm, maxLogs);
    if (nuevoActual <= 0 && baseKm <= 0 && maxLogs <= 0) {
      const kmActExist = Number(v.kilometraje_actual || 0);
      if (isFinite(kmActExist) && kmActExist > 0) nuevoActual = kmActExist;
    }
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
  const vehKey = normalizarClaveFlota_('flota_veh_' + nuevaVer + '_' + hoyStr);
  const bundleKey = normalizarClaveFlota_('flota_raw_' + nuevaVer);
  const lote = { flota_ver_v1: nuevaVer };
  const vehJson = JSON.stringify(vehiculos);
  if (vehJson.length < 60000) lote[vehKey] = vehJson;
  const rawJson = JSON.stringify(bundle);
  if (rawJson.length < 60000) lote[bundleKey] = rawJson;

  let historial = null;
  let histKey = '';
  let histJson = '';
  if (incluirHistorial && vId) {
    const vObj = bundle.vehiculos.find(item => String(item.vehiculo_id || '').trim() === vId) || null;
    historial = compilarHistorialVehiculoDesdeDatos_(vObj, vId, bundle.jornadas, bundle.tanqueadas);
    histKey = normalizarClaveFlota_('flota_hist_' + nuevaVer + '_' + vId);
    histJson = JSON.stringify(historial);
    if (histJson.length < 60000) lote[histKey] = histJson;
  }

  try {
    const cache = CacheService.getScriptCache();
    if (cache) {
      try {
        cache.putAll(lote, 1800);
      } catch (_) {
        try { cache.put('flota_ver_v1', nuevaVer, 1800); } catch (__) {}
      }
      if (typeof cachePutGrandes_ === 'function') {
        if (vehJson.length >= 60000) cachePutGrandes_(vehKey, vehiculos, 1800);
        if (rawJson.length >= 60000) cachePutGrandes_(bundleKey, bundle, 1800);
        if (historial && histJson.length >= 60000) cachePutGrandes_(histKey, historial, 1800);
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
  const ver = precargarMetaCacheFlota_();
  const hoyStr = ahoraColombia_('yyyy-MM-dd');
  const flagOmitir = omitirTecnicos ? '1' : '0';
  const initCacheKey = 'flota_init_' + ver + '_' + hoyStr + '_' + flagOmitir;
  const cachedInit = cacheGetJsonFlota_(initCacheKey);
  if (cachedInit && Array.isArray(cachedInit.vehiculos)) {
    return cachedInit;
  }

  const payload = { vehiculos: listarVehiculosFlota() };
  if (!omitirTecnicos) {
    payload.tecnicos = obtenerTecnicosParaFlota();
  }
  cachePutJsonFlota_(initCacheKey, payload, 180);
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
    const todos = (tableCachedO1_('Vehiculos', 300) || []).map(v => Object.assign({}, v));
    const jornadasRows = tableCachedO1_('Control_Kilometraje', 180);
    const tanqueadasRows = tableCachedO1_('Control_Combustible', 180);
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
      const filaRealVeh = (typeof sh_ === 'function' && sh_('Vehiculos')) ? sh_('Vehiculos').getLastRow() : (todos.length + 2);
      nuevoVeh._row = filaRealVeh;
      audit_(u, 'Vehiculos', vId, 'CREAR_VEHICULO', 'placa/km_inicial', '', placa + ' (' + kmIniRound + ' Km)', nombreIdent);

      todos.push(nuevoVeh);
      const pub = publicarEstadoFlotaTrasMutacion_(vId, todos, jornadasRows, tanqueadasRows, false);
      return { ok: true, mensaje: 'Vehículo ' + placa + ' creado exitosamente.', vehiculo_id: vId, vehiculos: pub.vehiculos };
    }
  });
}

function desactivarVehiculoFlota(vehiculoId) {
  const u = permitir_(['ADMIN', 'JEFE_SOPORTE']);
  inicializarHojasCombustible_();
  const vId = String(vehiculoId || '').trim();
  if (!vId) throw new Error('Vehículo no especificado.');

  return conLock_(function() {
    limpiarMemRowsCache_('Vehiculos');
    const todos = (tableCachedO1_('Vehiculos', 300) || []).map(v => Object.assign({}, v));
    const v = todos.find(item => String(item.vehiculo_id || '').trim() === vId);
    if (!v) throw new Error('Vehículo no encontrado: ' + vId);
    if (String(v.activo || '').trim().toUpperCase() === 'NO') {
      throw new Error('El vehículo ' + v.placa + ' ya se encuentra dado de baja.');
    }

    update_('Vehiculos', v._row, { activo: 'NO' });
    audit_(u, 'Vehiculos', vId, 'BAJA_LOGICA_VEHICULO', 'activo', 'SI', 'NO', v.placa + ' · ' + v.nombre_identificador);
    v.activo = 'NO';
    const pub = publicarEstadoFlotaTrasMutacion_(vId, todos, tableCachedO1_('Control_Kilometraje', 180), tableCachedO1_('Control_Combustible', 180), false);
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
    const todos = (tableCachedO1_('Vehiculos', 300) || []).map(v => Object.assign({}, v));
    const vExistente = todos.find(item => String(item.vehiculo_id || '').trim() === vId);
    if (!vExistente) throw new Error('Vehículo no encontrado: ' + vId);
    if (String(vExistente.activo || '').trim().toUpperCase() !== 'SI') {
      throw new Error('El vehículo ' + vExistente.placa + ' se encuentra inactivo.');
    }

    const tec = resolverTecnicoFlota_(nuevoTecnicoId, '');
    if (tec.id && tec.id !== 'SIN_ASIGNAR' && tec.id === String(vExistente.tecnico_secundario_id || '').trim()) {
      throw new Error('El conductor principal no puede ser igual al conductor secundario asignado al vehículo.');
    }
    const antes = String(vExistente.tecnico_nombre || vExistente.tecnico_id || '');
    update_('Vehiculos', vExistente._row, { tecnico_id: tec.id, tecnico_nombre: tec.nombre });
    audit_(u, 'Vehiculos', vId, 'REASIGNAR_TECNICO', 'tecnico_id', antes, tec.nombre, vExistente.placa);
    vExistente.tecnico_id = tec.id;
    vExistente.tecnico_nombre = tec.nombre;
    const pub = publicarEstadoFlotaTrasMutacion_(vId, todos, tableCachedO1_('Control_Kilometraje', 180), tableCachedO1_('Control_Combustible', 180), false);
    return { ok: true, mensaje: 'Vehículo ' + vExistente.placa + ' reasignado a: ' + tec.nombre, vehiculo_id: vId, vehiculos: pub.vehiculos };
  });
}

/* --- SOURCE: Modulo_Combustible_Logs.gs --- */
/**
 * Modulo_Combustible_Logs.gs — Bitácoras de Kilometraje, Tanqueadas, Edición/Eliminación y Reportes.
 * Sistema de Gestión de Tickets · OCA TICS
 */

// ============================================================
// 1. CONSULTA DE HISTORIAL, FECHAS RETROACTIVAS Y RESUMEN
// ============================================================

function obtenerJornadaPorFechaFlota(vehiculoId, fechaStr) {
  permitir_(ROLES_FLOTA_);
  const vId = String(vehiculoId || '').trim();
  if (!vId) throw new Error('Vehículo no especificado.');
  if (fechaStr && !normalizarFechaYMD_(fechaStr)) throw new Error('Fecha inválida (formato esperado YYYY-MM-DD).');
  const targetFecha = normalizarFechaYMD_(fechaStr) || ahoraColombia_('yyyy-MM-dd');
  const ver = precargarMetaCacheFlota_();
  const cacheKey = normalizarClaveFlota_('flota_jf_' + ver + '_' + vId + '_' + targetFecha);
  const cached = leerCacheVistaYBundleFlota_(cacheKey, ver);
  if (cached.hit) return cached.hit;

  const bundle = obtenerBundleFlota_(ver, cached);
  const veh = bundle.vehiculos.find(v => String(v.vehiculo_id || '').trim() === vId);
  if (!veh) throw new Error('Vehículo no encontrado: ' + vId);

  const jornadasVeh = bundle.jornadas.filter(j => String(j.vehiculo_id || '').trim() === vId);
  const jFecha = jornadasVeh.find(j => normalizarFechaYMD_(j.fecha) === targetFecha);
  const odometroPrevio = obtenerOdometroPrevioCronologicoFlota_(veh, targetFecha, jornadasVeh);

  const abiertasPrev = jornadasVeh
    .filter(j => {
      const f = normalizarFechaYMD_(j.fecha);
      return f && f < targetFecha && Number(j.km_inicial || 0) > 0 && !(Number(j.km_final || 0) > 0);
    })
    .sort((a, b) => normalizarFechaYMD_(b.fecha).localeCompare(normalizarFechaYMD_(a.fecha)));

  const res = serializarParaCliente_({
    fecha: targetFecha,
    jornada_fecha: jFecha ? {
      registro_id: jFecha.registro_id,
      fecha: normalizarFechaYMD_(jFecha.fecha),
      km_inicial: Number(jFecha.km_inicial || 0),
      km_final: Number(jFecha.km_final || 0),
      km_recorridos: Number(jFecha.km_recorridos || 0),
      observaciones: jFecha.observaciones || ''
    } : null,
    odometro_previo: odometroPrevio,
    odometro_actual_vehiculo: Number(veh.kilometraje_actual || veh.kilometraje_inicial || 0),
    jornada_abierta_previa: abiertasPrev.length ? {
      registro_id: abiertasPrev[0].registro_id,
      fecha: normalizarFechaYMD_(abiertasPrev[0].fecha),
      km_inicial: Number(abiertasPrev[0].km_inicial || 0)
    } : null
  });
  cachePutJsonFlota_(cacheKey, res, 1800);
  return res;
}

function obtenerHistorialVehiculoFlota(vehiculoId) {
  permitir_(ROLES_FLOTA_);
  const vId = String(vehiculoId || '').trim();
  if (!vId) throw new Error('Vehículo no especificado.');
  const ver = precargarMetaCacheFlota_();
  const cacheKey = normalizarClaveFlota_('flota_hist_' + ver + '_' + vId);
  const cached = leerCacheVistaYBundleFlota_(cacheKey, ver);
  if (cached.hit) return cached.hit;

  const bundle = obtenerBundleFlota_(ver, cached);
  const veh = bundle.vehiculos.find(v => String(v.vehiculo_id || '').trim() === vId);
  const res = compilarHistorialVehiculoDesdeDatos_(
    veh,
    vId,
    bundle.jornadas,
    bundle.tanqueadas
  );
  cachePutJsonFlota_(cacheKey, res, 1800);
  return res;
}

function obtenerResumenFlotaCombustible(fechaInicio, fechaFin) {
  permitir_(ROLES_FLOTA_);
  const hoy = ahoraColombia_('yyyy-MM-dd');
  if (fechaInicio && !normalizarFechaYMD_(fechaInicio)) throw new Error('Fecha inicial inválida (formato esperado YYYY-MM-DD).');
  if (fechaFin && !normalizarFechaYMD_(fechaFin)) throw new Error('Fecha final inválida (formato esperado YYYY-MM-DD).');
  const fIni = normalizarFechaYMD_(fechaInicio) || (hoy.substring(0, 8) + '01');
  const fFin = normalizarFechaYMD_(fechaFin) || hoy;
  if (fIni > fFin) throw new Error('La fecha inicial (' + fIni + ') no puede ser mayor a la fecha final (' + fFin + ').');

  const ver = precargarMetaCacheFlota_();
  const cacheKey = normalizarClaveFlota_('flota_res_' + ver + '_' + fIni + '_' + fFin);
  const cached = leerCacheVistaYBundleFlota_(cacheKey, ver);
  if (cached.hit) return cached.hit;

  const bundle = obtenerBundleFlota_(ver, cached);
  const totalVehActivos = bundle.vehiculos.filter(v => String(v.activo || '').trim().toUpperCase() === 'SI').length;
  const jorPorVeh = {};
  bundle.jornadas.forEach(j => {
    const f = normalizarFechaYMD_(j.fecha);
    if (f >= fIni && f <= fFin) {
      const id = String(j.vehiculo_id || '').trim();
      if (!jorPorVeh[id]) jorPorVeh[id] = [];
      jorPorVeh[id].push(j);
    }
  });

  const tanqPorVeh = {};
  bundle.tanqueadas.forEach(t => {
    const f = normalizarFechaYMD_(t.fecha);
    if (f >= fIni && f <= fFin) {
      const id = String(t.vehiculo_id || '').trim();
      if (!tanqPorVeh[id]) tanqPorVeh[id] = [];
      tanqPorVeh[id].push(t);
    }
  });

  const porTipo = {
    MOTO: { km: 0, km_con_tanqueo: 0, km_con_gasto: 0, galones: 0, gasto: 0, cantidad: 0 },
    CAMIONETA: { km: 0, km_con_tanqueo: 0, km_con_gasto: 0, galones: 0, gasto: 0, cantidad: 0 }
  };

  let totalKm = 0;
  let totalKmConTanqueo = 0;
  let totalKmConGasto = 0;
  let totalGalones = 0;
  let totalGasto = 0;

  const rankingVehiculos = bundle.vehiculos.map(v => {
    const vId = String(v.vehiculo_id || '').trim();
    const esActivo = String(v.activo || '').trim().toUpperCase() === 'SI';
    const tipo = String(v.tipo || 'MOTO').toUpperCase();
    const jVeh = jorPorVeh[vId] || [];
    const tVeh = tanqPorVeh[vId] || [];

    const km = jVeh.reduce((acc, j) => acc + Math.max(0, Number(j.km_recorridos || 0)), 0);
    const gal = tVeh.reduce((acc, t) => acc + Math.max(0, Number(t.galones || 0)), 0);
    const gasto = tVeh.reduce((acc, t) => acc + Math.max(0, Number(t.valor_total || 0)), 0);
    // Retener activos e inactivos únicamente si tuvieron movimientos en el periodo
    if (!esActivo && km <= 0 && gasto <= 0 && gal <= 0) return null;

    const rend = (gal > 0 && km > 0) ? Number((km / gal).toFixed(1)) : 0;
    const cKm = (km > 0 && gasto > 0) ? Number((gasto / km).toFixed(1)) : 0;

    totalKm += km;
    totalGalones += gal;
    totalGasto += gasto;
    if (gal > 0 && km > 0) totalKmConTanqueo += km;
    if (gasto > 0 && km > 0) totalKmConGasto += km;

    if (porTipo[tipo]) {
      if (esActivo) porTipo[tipo].cantidad += 1;
      porTipo[tipo].km += km;
      porTipo[tipo].galones += gal;
      porTipo[tipo].gasto += gasto;
      if (gal > 0 && km > 0) porTipo[tipo].km_con_tanqueo += km;
      if (gasto > 0 && km > 0) porTipo[tipo].km_con_gasto += km;
    }

    return {
      vehiculo_id: vId,
      nombre: v.nombre_identificador || v.placa,
      placa: v.placa,
      tipo: tipo,
      zona_base: v.zona_base || 'GENERAL',
      activo: esActivo,
      km: km,
      galones: Number(gal.toFixed(2)),
      gasto: gasto,
      rendimiento_km_galon: rend,
      costo_por_km: cKm,
      sin_tanqueo: km > 0 && gal === 0 && gasto === 0
    };
  }).filter(v => v && (v.km > 0 || v.gasto > 0))
    .sort((a, b) => (b.km - a.km) || (b.gasto - a.gasto));

  const calcTipoMetricas = tObj => ({
    cantidad: tObj.cantidad,
    km: tObj.km,
    galones: Number(tObj.galones.toFixed(2)),
    gasto: tObj.gasto,
    rendimiento_km_galon: (tObj.galones > 0 && tObj.km_con_tanqueo > 0) ? Number((tObj.km_con_tanqueo / tObj.galones).toFixed(1)) : 0,
    costo_por_km: (tObj.gasto > 0 && tObj.km_con_gasto > 0) ? Number((tObj.gasto / tObj.km_con_gasto).toFixed(1)) : 0
  });

  const rendimientoGlobal = (totalGalones > 0 && totalKmConTanqueo > 0) ? Number((totalKmConTanqueo / totalGalones).toFixed(1)) : 0;
  const costoKmGlobal = (totalKmConGasto > 0 && totalGasto > 0) ? Number((totalGasto / totalKmConGasto).toFixed(1)) : 0;

  const res = serializarParaCliente_({
    periodo: { inicio: fIni, fin: fFin },
    total_km: totalKm,
    km_con_tanqueo: totalKmConTanqueo,
    km_sin_tanqueo: Math.max(0, totalKm - totalKmConTanqueo),
    total_galones: Number(totalGalones.toFixed(2)),
    total_gasto: totalGasto,
    rendimiento_km_galon: rendimientoGlobal,
    costo_por_km: costoKmGlobal,
    total_vehiculos_activos: totalVehActivos,
    resumen_por_tipo: {
      MOTO: calcTipoMetricas(porTipo.MOTO),
      CAMIONETA: calcTipoMetricas(porTipo.CAMIONETA)
    },
    ranking_vehiculos: rankingVehiculos
  });
  cachePutJsonFlota_(cacheKey, res, 1800);
  return res;
}

// ============================================================
// 2. REGISTRO OPERATIVO DE JORNADAS Y TANQUEADAS (CON LOCK)
// ============================================================

function cargarContextoMutacionFlota_(hojasSucias) {
  const sucias = Array.isArray(hojasSucias) ? hojasSucias : ['Vehiculos', 'Control_Kilometraje', 'Control_Combustible'];
  sucias.forEach(h => limpiarMemRowsCache_(h, false, true));
  const leer = h => (sucias.includes(h) ? rows_(h) : tableCachedO1_(h, 180)) || [];
  return {
    vehiculosRows: leer('Vehiculos').map(v => Object.assign({}, v)),
    jornadasRows: leer('Control_Kilometraje').map(j => Object.assign({}, j)),
    tanqueadasRows: leer('Control_Combustible').map(t => Object.assign({}, t))
  };
}

function registrarKmInicialFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  if (!datos) throw new Error('Datos incompletos.');

  const vId = String(datos.vehiculo_id || '').trim();
  if (datos.fecha && !normalizarFechaYMD_(datos.fecha)) throw new Error('Fecha inválida (formato esperado YYYY-MM-DD).');
  const fecha = normalizarFechaYMD_(datos.fecha) || ahoraColombia_('yyyy-MM-dd');
  const kmIni = Number(datos.km_inicial);
  const kmIniRound = Math.round(kmIni);

  if (!vId) throw new Error('Vehículo no especificado.');
  if (!isFinite(kmIni) || kmIniRound <= 0) throw new Error('El kilometraje inicial debe ser mayor a cero.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_(['Vehiculos', 'Control_Kilometraje']);
    const veh = ctx.vehiculosRows.find(v => String(v.vehiculo_id || '').trim() === vId);
    if (!veh) throw new Error('Vehículo no encontrado: ' + vId);
    if (String(veh.activo || '').trim().toUpperCase() !== 'SI') {
      throw new Error('No se puede registrar jornada en un vehículo inactivo (' + veh.placa + ').');
    }

    const ahora = ahoraColombia_();
    const jExistente = ctx.jornadasRows.find(j => String(j.vehiculo_id || '').trim() === vId && normalizarFechaYMD_(j.fecha) === fecha);

    if (jExistente) {
      const kmFin = Number(jExistente.km_final || 0);
      if (kmFin > 0 && kmIniRound > kmFin) {
        throw new Error('El Km Inicial (' + kmIniRound + ') no puede ser mayor al Km Final registrado (' + kmFin + ').');
      }
      const patch = {
        km_inicial: kmIniRound,
        km_recorridos: kmFin > 0 ? (kmFin - kmIniRound) : 0,
        registrado_por: u.email,
        fecha_registro: ahora
      };
      if (datos.observaciones !== undefined) patch.observaciones = String(datos.observaciones || '').trim();
      update_('Control_Kilometraje', jExistente._row, patch);
      audit_(u, 'Control_Kilometraje', jExistente.registro_id, 'ACTUALIZAR_SALIDA', 'km_inicial', String(jExistente.km_inicial), String(kmIniRound), veh.placa + ' ' + fecha);
      Object.assign(jExistente, patch);
    } else {
      const regId = generarIdRegistroFlota_('KM-');
      const tec = resolverTecnicoFlota_(datos.tecnico_id || veh.tecnico_id, datos.tecnico_nombre || veh.tecnico_nombre);
      const nuevaJornada = {
        registro_id: regId,
        fecha: fecha,
        vehiculo_id: vId,
        placa: veh.placa,
        tipo_vehiculo: veh.tipo || 'MOTO',
        tecnico_id: tec.id,
        tecnico_nombre: tec.nombre,
        km_inicial: kmIniRound,
        km_final: 0,
        km_recorridos: 0,
        observaciones: String(datos.observaciones || '').trim(),
        registrado_por: u.email,
        fecha_registro: ahora
      };
      append_('Control_Kilometraje', nuevaJornada);
      audit_(u, 'Control_Kilometraje', regId, 'REGISTRAR_SALIDA', 'km_inicial', '', String(kmIniRound), veh.placa + ' ' + fecha);
      const filaRealKm = (typeof sh_ === 'function' && sh_('Control_Kilometraje')) ? sh_('Control_Kilometraje').getLastRow() : (ctx.jornadasRows.length + 2);
      ctx.jornadasRows.push(Object.assign({ _row: filaRealKm }, nuevaJornada));
    }

    recalcularOdometroVehiculo_(vId, undefined, ctx);
    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, false);
    return {
      ok: true,
      mensaje: 'Km Inicial (' + kmIniRound + ' Km) registrado para ' + veh.placa + ' el ' + fecha,
      vehiculo_id: vId,
      vehiculos: pub.vehiculos
    };
  });
}

function registrarKmFinalFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  if (!datos) throw new Error('Datos incompletos.');

  const vId = String(datos.vehiculo_id || '').trim();
  if (datos.fecha && !normalizarFechaYMD_(datos.fecha)) throw new Error('Fecha inválida (formato esperado YYYY-MM-DD).');
  const fecha = normalizarFechaYMD_(datos.fecha) || ahoraColombia_('yyyy-MM-dd');
  const kmFin = Number(datos.km_final);
  const kmFinRound = Math.round(kmFin);

  if (!vId) throw new Error('Vehículo no especificado.');
  if (!isFinite(kmFin) || kmFinRound <= 0) throw new Error('El kilometraje final debe ser mayor a cero.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_(['Vehiculos', 'Control_Kilometraje']);
    const veh = ctx.vehiculosRows.find(v => String(v.vehiculo_id || '').trim() === vId);
    if (!veh) throw new Error('Vehículo no encontrado: ' + vId);
    if (String(veh.activo || '').trim().toUpperCase() !== 'SI') {
      throw new Error('No se puede registrar jornada en un vehículo inactivo (' + veh.placa + ').');
    }

    const ahora = ahoraColombia_();
    const jornadasVeh = ctx.jornadasRows.filter(j => String(j.vehiculo_id || '').trim() === vId);
    const jExistente = jornadasVeh.find(j => normalizarFechaYMD_(j.fecha) === fecha);
    let kmRecorridos = 0;

    if (jExistente) {
      const kmIni = Number(jExistente.km_inicial || 0);
      if (kmFinRound < kmIni) {
        throw new Error('El Km Final (' + kmFinRound + ') no puede ser menor al Km Inicial (' + kmIni + ').');
      }
      kmRecorridos = kmFinRound - kmIni;
      const patch = {
        km_final: kmFinRound,
        km_recorridos: kmRecorridos,
        registrado_por: u.email,
        fecha_registro: ahora
      };
      if (datos.observaciones !== undefined) patch.observaciones = String(datos.observaciones || '').trim();
      update_('Control_Kilometraje', jExistente._row, patch);
      audit_(u, 'Control_Kilometraje', jExistente.registro_id, 'CERRAR_JORNADA', 'km_final', String(jExistente.km_final || 0), String(kmFinRound), veh.placa + ' ' + fecha);
      Object.assign(jExistente, patch);
    } else {
      const kmIni = obtenerOdometroPrevioCronologicoFlota_(veh, fecha, jornadasVeh);
      if (kmIni <= 0) {
        throw new Error('No hay Salida ni odómetro base configurado para el ' + fecha + '. Registra primero la Salida o edita el vehículo.');
      }
      if (kmFinRound < kmIni) {
        throw new Error('El Km Final (' + kmFinRound + ') no puede ser menor al odómetro previo (' + kmIni + ').');
      }
      kmRecorridos = kmFinRound - kmIni;
      const regId = generarIdRegistroFlota_('KM-');
      const tec = resolverTecnicoFlota_(datos.tecnico_id || veh.tecnico_id, datos.tecnico_nombre || veh.tecnico_nombre);
      const nuevaJornada = {
        registro_id: regId,
        fecha: fecha,
        vehiculo_id: vId,
        placa: veh.placa,
        tipo_vehiculo: veh.tipo || 'MOTO',
        tecnico_id: tec.id,
        tecnico_nombre: tec.nombre,
        km_inicial: kmIni,
        km_final: kmFinRound,
        km_recorridos: kmRecorridos,
        observaciones: String(datos.observaciones || '').trim(),
        registrado_por: u.email,
        fecha_registro: ahora
      };
      append_('Control_Kilometraje', nuevaJornada);
      audit_(u, 'Control_Kilometraje', regId, 'CERRAR_JORNADA_DIRECTA', 'km_final', String(kmIni), String(kmFinRound), veh.placa + ' ' + fecha);
      const filaRealFin = (typeof sh_ === 'function' && sh_('Control_Kilometraje')) ? sh_('Control_Kilometraje').getLastRow() : (ctx.jornadasRows.length + 2);
      ctx.jornadasRows.push(Object.assign({ _row: filaRealFin }, nuevaJornada));
    }

    recalcularOdometroVehiculo_(vId, undefined, ctx);
    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, false);
    return {
      ok: true,
      mensaje: 'Jornada cerrada para ' + veh.placa + ': ' + kmRecorridos + ' Km recorridos.',
      km_recorridos: kmRecorridos,
      vehiculo_id: vId,
      vehiculos: pub.vehiculos
    };
  });
}

function registrarTanqueadaFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  if (!datos) throw new Error('Datos incompletos.');

  const vId = String(datos.vehiculo_id || '').trim();
  if (datos.fecha && !normalizarFechaYMD_(datos.fecha)) throw new Error('Fecha inválida (formato esperado YYYY-MM-DD).');
  const fecha = normalizarFechaYMD_(datos.fecha) || ahoraColombia_('yyyy-MM-dd');
  const galRaw = datos.galones;
  const galones = (galRaw === '' || galRaw === null || galRaw === undefined) ? 0 : Number(galRaw);
  const valRaw = Number(datos.valor_total);
  const valClean = Math.round(valRaw);

  if (!vId) throw new Error('Vehículo no especificado.');
  if (!isFinite(galones) || galones < 0) throw new Error('La cantidad de galones no puede ser negativa.');
  if (!isFinite(valRaw) || valClean <= 0) throw new Error('El valor pagado debe ser mayor a cero.');

  const kmOdoRaw = datos.km_odometro;
  const kmOdoClean = (kmOdoRaw === '' || kmOdoRaw === null || kmOdoRaw === undefined) ? 0 : Math.round(Number(kmOdoRaw));
  if (!isFinite(kmOdoClean) || kmOdoClean < 0) throw new Error('El odómetro no puede ser negativo.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_(['Control_Combustible']);
    const veh = ctx.vehiculosRows.find(v => String(v.vehiculo_id || '').trim() === vId);
    if (!veh) throw new Error('Vehículo no encontrado: ' + vId);
    if (String(veh.activo || '').trim().toUpperCase() !== 'SI') {
      throw new Error('No se puede registrar tanqueo en un vehículo inactivo (' + veh.placa + ').');
    }

    const galClean = galones > 0 ? Number(galones.toFixed(2)) : 0;
    const valorGalon = galClean > 0 ? Number((valClean / galClean).toFixed(2)) : 0;
    const regId = generarIdRegistroFlota_('GAS-');
    const ahora = ahoraColombia_();
    const tec = resolverTecnicoFlota_(datos.tecnico_id || veh.tecnico_id, datos.tecnico_nombre || veh.tecnico_nombre);

    const nuevaTanq = {
      tanqueada_id: regId,
      fecha: fecha,
      vehiculo_id: vId,
      placa: veh.placa,
      tipo_vehiculo: veh.tipo || 'MOTO',
      tecnico_id: tec.id,
      tecnico_nombre: tec.nombre,
      km_odometro: kmOdoClean,
      galones: galClean,
      valor_total: valClean,
      valor_galon: valorGalon,
      estacion_servicio: String(datos.estacion_servicio || '').trim(),
      observaciones: String(datos.observaciones || '').trim(),
      registrado_por: u.email,
      fecha_registro: ahora
    };

    append_('Control_Combustible', nuevaTanq);
    const detAudit = galClean > 0 ? ('$' + valClean + ' / ' + galClean + ' gal') : ('$' + valClean + ' (sin gal.)');
    audit_(u, 'Control_Combustible', regId, 'REGISTRAR_TANQUEO', 'valor_total/galones', '', detAudit, veh.placa + ' ' + fecha);
    const filaRealTanq = (typeof sh_ === 'function' && sh_('Control_Combustible')) ? sh_('Control_Combustible').getLastRow() : (ctx.tanqueadasRows.length + 2);
    ctx.tanqueadasRows.push(Object.assign({ _row: filaRealTanq }, nuevaTanq));

    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, false);
    const detMsg = galClean > 0 ? ('$' + valClean + ' · ' + galClean + ' gal') : ('$' + valClean);
    return {
      ok: true,
      mensaje: 'Recibo registrado: ' + detMsg + ' para ' + veh.placa,
      vehiculo_id: vId,
      vehiculos: pub.vehiculos
    };
  });
}

// ============================================================
// 3. EDICIÓN Y ELIMINACIÓN AUDITADA DE BITÁCORAS (CON RECÁLCULO)
// ============================================================

function editarJornadaKmFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  const regId = String((datos && datos.registro_id) || '').trim();
  if (!regId) throw new Error('Registro de jornada no especificado.');

  const fecha = normalizarFechaYMD_(datos.fecha);
  if (!fecha) throw new Error('Fecha inválida.');
  const kmIni = Math.round(Number(datos.km_inicial));
  const kmFinRaw = datos.km_final;
  const kmFin = (kmFinRaw === '' || kmFinRaw === null || kmFinRaw === undefined) ? 0 : Math.round(Number(kmFinRaw));

  if (!isFinite(kmIni) || kmIni <= 0) throw new Error('El Km Inicial debe ser mayor a cero.');
  if (!isFinite(kmFin) || kmFin < 0) throw new Error('El Km Final no puede ser negativo.');
  if (kmFin > 0 && kmFin < kmIni) {
    throw new Error('El Km Final (' + kmFin + ') no puede ser menor al Km Inicial (' + kmIni + ').');
  }

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_(['Vehiculos', 'Control_Kilometraje']);
    const row = ctx.jornadasRows.find(j => String(j.registro_id || '').trim() === regId);
    if (!row) throw new Error('Jornada no encontrada: ' + regId);

    const vId = String(row.vehiculo_id || '').trim();
    const duplicadaFecha = ctx.jornadasRows.find(j =>
      String(j.registro_id || '').trim() !== regId &&
      String(j.vehiculo_id || '').trim() === vId &&
      normalizarFechaYMD_(j.fecha) === fecha
    );
    if (duplicadaFecha) {
      throw new Error('Ya existe otra jornada registrada para el ' + fecha + ' (' + duplicadaFecha.registro_id + ').');
    }

    const kmRec = kmFin > 0 ? (kmFin - kmIni) : 0;
    const patch = {
      fecha: fecha,
      km_inicial: kmIni,
      km_final: kmFin,
      km_recorridos: kmRec,
      observaciones: String(datos.observaciones !== undefined ? datos.observaciones : (row.observaciones || '')).trim(),
      registrado_por: u.email,
      fecha_registro: ahoraColombia_()
    };
    if (datos.tecnico_id !== undefined) {
      const tec = resolverTecnicoFlota_(datos.tecnico_id, datos.tecnico_nombre);
      patch.tecnico_id = tec.id;
      patch.tecnico_nombre = tec.nombre;
    }

    update_('Control_Kilometraje', row._row, patch);
    audit_(u, 'Control_Kilometraje', regId, 'EDITAR_JORNADA', 'km_inicial/km_final', row.km_inicial + '->' + row.km_final, kmIni + '->' + kmFin, row.placa + ' ' + fecha);
    Object.assign(row, patch);

    const nuevoOdo = recalcularOdometroVehiculo_(vId, undefined, ctx);
    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, true);
    return {
      ok: true,
      mensaje: 'Jornada actualizada. Odómetro recalculado: ' + nuevoOdo + ' Km.',
      vehiculo_id: vId,
      vehiculos: pub.vehiculos,
      historial: pub.historial
    };
  });
}

function eliminarJornadaKmFlota(registroId) {
  const u = permitir_(['ADMIN', 'JEFE_SOPORTE']);
  inicializarHojasCombustible_();
  const regId = String(registroId || '').trim();
  if (!regId) throw new Error('Registro no especificado.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_(['Vehiculos', 'Control_Kilometraje']);
    const row = ctx.jornadasRows.find(j => String(j.registro_id || '').trim() === regId);
    if (!row) throw new Error('Jornada no encontrada: ' + regId);

    const vId = String(row.vehiculo_id || '').trim();
    const deletedRow = row._row;
    const shKm = sh_('Control_Kilometraje');
    if (shKm.getLastRow() <= 2 && deletedRow === 2) {
      shKm.getRange(2, 1, 1, Math.max(1, shKm.getLastColumn())).clearContent();
    } else {
      shKm.deleteRow(deletedRow);
    }
    SpreadsheetApp.flush();
    limpiarMemRowsCache_('Control_Kilometraje', false, true);
    audit_(u, 'Control_Kilometraje', regId, 'ELIMINAR_JORNADA', 'registro', normalizarFechaYMD_(row.fecha) + ' ' + row.km_inicial + '->' + row.km_final, '', row.placa);

    ctx.jornadasRows = ctx.jornadasRows.filter(j => String(j.registro_id || '').trim() !== regId);
    ctx.jornadasRows.forEach(j => { if (Number(j._row || 0) > deletedRow) j._row -= 1; });

    const nuevoOdo = recalcularOdometroVehiculo_(vId, undefined, ctx);
    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, true);
    return {
      ok: true,
      mensaje: 'Jornada eliminada. Odómetro actualizado a ' + nuevoOdo + ' Km.',
      vehiculo_id: vId,
      vehiculos: pub.vehiculos,
      historial: pub.historial
    };
  });
}

function editarTanqueadaFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  const regId = String((datos && datos.tanqueada_id) || '').trim();
  if (!regId) throw new Error('Tanqueada no especificada.');

  const fecha = normalizarFechaYMD_(datos.fecha);
  if (!fecha) throw new Error('Fecha inválida.');
  const galRaw = datos.galones;
  const galones = (galRaw === '' || galRaw === null || galRaw === undefined) ? 0 : Number(galRaw);
  const valorTotal = Math.round(Number(datos.valor_total));

  if (!isFinite(galones) || galones < 0) throw new Error('La cantidad de galones no puede ser negativa.');
  if (!isFinite(valorTotal) || valorTotal <= 0) throw new Error('El valor total debe ser mayor a cero.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_(['Control_Combustible']);
    const row = ctx.tanqueadasRows.find(t => String(t.tanqueada_id || '').trim() === regId);
    if (!row) throw new Error('Recibo no encontrado: ' + regId);

    const vId = String(row.vehiculo_id || '').trim();
    const galClean = galones > 0 ? Number(galones.toFixed(2)) : 0;
    const valorGalon = galClean > 0 ? Number((valorTotal / galClean).toFixed(2)) : 0;
    const patch = {
      fecha: fecha,
      galones: galClean,
      valor_total: valorTotal,
      valor_galon: valorGalon,
      registrado_por: u.email,
      fecha_registro: ahoraColombia_()
    };
    if (datos.km_odometro !== undefined) {
      const kmOdo = (datos.km_odometro === '' || datos.km_odometro === null) ? 0 : Math.round(Number(datos.km_odometro));
      if (!isFinite(kmOdo) || kmOdo < 0) throw new Error('El odómetro no puede ser negativo.');
      patch.km_odometro = kmOdo;
    }
    if (datos.estacion_servicio !== undefined) {
      patch.estacion_servicio = String(datos.estacion_servicio || '').trim();
    }
    if (datos.observaciones !== undefined) {
      patch.observaciones = String(datos.observaciones || '').trim();
    }
    if (datos.tecnico_id !== undefined) {
      const tec = resolverTecnicoFlota_(datos.tecnico_id, datos.tecnico_nombre);
      patch.tecnico_id = tec.id;
      patch.tecnico_nombre = tec.nombre;
    }

    update_('Control_Combustible', row._row, patch);
    const antTxt = '$' + row.valor_total + (Number(row.galones || 0) > 0 ? ' / ' + row.galones + ' gal' : '');
    const nvoTxt = '$' + valorTotal + (galClean > 0 ? ' / ' + galClean + ' gal' : '');
    audit_(u, 'Control_Combustible', regId, 'EDITAR_TANQUEO', 'valor_total/galones', antTxt, nvoTxt, row.placa + ' ' + fecha);
    Object.assign(row, patch);

    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, true);
    const detMsg = galClean > 0 ? ('$' + valorTotal + ' · ' + galClean + ' gal') : ('$' + valorTotal);
    return {
      ok: true,
      mensaje: 'Recibo actualizado (' + detMsg + ').',
      vehiculo_id: vId,
      vehiculos: pub.vehiculos,
      historial: pub.historial
    };
  });
}

function eliminarTanqueadaFlota(tanqueadaId) {
  const u = permitir_(['ADMIN', 'JEFE_SOPORTE']);
  inicializarHojasCombustible_();
  const regId = String(tanqueadaId || '').trim();
  if (!regId) throw new Error('Recibo no especificado.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_(['Control_Combustible']);
    const row = ctx.tanqueadasRows.find(t => String(t.tanqueada_id || '').trim() === regId);
    if (!row) throw new Error('Recibo no encontrado: ' + regId);

    const vId = String(row.vehiculo_id || '').trim();
    const deletedRow = row._row;
    const shTanq = sh_('Control_Combustible');
    if (shTanq.getLastRow() <= 2 && deletedRow === 2) {
      shTanq.getRange(2, 1, 1, Math.max(1, shTanq.getLastColumn())).clearContent();
    } else {
      shTanq.deleteRow(deletedRow);
    }
    SpreadsheetApp.flush();
    limpiarMemRowsCache_('Control_Combustible', false, true);
    const auditVal = Number(row.galones || 0) > 0 ? (row.galones + 'gal/$' + row.valor_total) : ('$' + row.valor_total);
    audit_(u, 'Control_Combustible', regId, 'ELIMINAR_TANQUEO', 'registro', normalizarFechaYMD_(row.fecha) + ' ' + auditVal, '', row.placa);

    ctx.tanqueadasRows = ctx.tanqueadasRows.filter(t => String(t.tanqueada_id || '').trim() !== regId);
    ctx.tanqueadasRows.forEach(t => { if (Number(t._row || 0) > deletedRow) t._row -= 1; });

    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, true);
    return {
      ok: true,
      mensaje: 'Recibo eliminado y métricas actualizadas.',
      vehiculo_id: vId,
      vehiculos: pub.vehiculos,
      historial: pub.historial
    };
  });
}
