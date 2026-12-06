/**
 * Modulo_Frecuencias.gs — Gestión de Frecuencias de Radioenlaces por Nodo/Torre.
 * Soporta auditoría de espectro, cálculo de ancho de canal, alertas de colisión RF
 * con algoritmo de 3 colores (Verde / Naranja / Rojo), conmutador de energía persistente
 * y lectura directa en tiempo real desde la base de datos Google Sheets.
 */

let _frecuenciasSchemaOkMem = false;

function obtenerVersionCacheRF_() {
  try {
    const c = CacheService.getScriptCache();
    const v = c ? c.get('rf_ver_v1') : '';
    if (v) return v;
    const nueva = 'rfv_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    if (c) c.put('rf_ver_v1', nueva, 1800);
    return nueva;
  } catch (_) {
    return '';
  }
}

function invalidarCacheFrecuenciasRapido_(incluirIndicesYHeaders) {
  if (typeof limpiarMemRowsCache_ === 'function') {
    limpiarMemRowsCache_('Frecuencias_Nodos', !!incluirIndicesYHeaders, !!incluirIndicesYHeaders);
  }
  try {
    const c = CacheService.getScriptCache();
    if (c) {
      const nuevaVer = 'rfv_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
      c.put('rf_ver_v1', nuevaVer, 1800);
      const keys = [
        'rf_resumen_nodos_v1',
        'cat_activos_Frecuencias_Nodos',
        'indice_Frecuencias_Nodos',
        'meta_admin_v1_Frecuencias_Nodos'
      ];
      if (incluirIndicesYHeaders) keys.push('idx_o1_Frecuencias_Nodos', 'hdr_o1_Frecuencias_Nodos');
      c.removeAll(keys);
    }
    if (typeof invalidarCacheGrandes_ === 'function') {
      invalidarCacheGrandes_('rf_resumen_nodos_v1');
      invalidarCacheGrandes_('cat_activos_Frecuencias_Nodos');
      invalidarCacheGrandes_('indice_Frecuencias_Nodos');
      invalidarCacheGrandes_('rows_admin_v1_Frecuencias_Nodos');
    }
  } catch (_) {}
}

/**
 * Asegura la existencia de la hoja Frecuencias_Nodos sin inyectar datos fijos en memoria.
 * Lee exclusivamente la base de datos viva (memoizado por worker y verificado bajo conLock_).
 */
function asegurarHojaFrecuencias_(ss, soloVerificar) {
  ss = ss || ss_();
  if (_frecuenciasSchemaOkMem) {
    const shMem = ss.getSheetByName('Frecuencias_Nodos');
    if (shMem) return shMem;
  }
  if (soloVerificar) {
    try {
      const c = CacheService.getScriptCache();
      if (c && c.get('frecuencias_schema_ok_v1') === '1') {
        _frecuenciasSchemaOkMem = true;
        return ss.getSheetByName('Frecuencias_Nodos');
      }
    } catch (_) {}
  }

  return conLock_(() => {
    let sh = ss.getSheetByName('Frecuencias_Nodos');
    if (_frecuenciasSchemaOkMem && sh) return sh;
    if (typeof asegurarPoblacionFrecuenciasUnaVez_ === 'function') {
      try { asegurarPoblacionFrecuenciasUnaVez_(); } catch (_) {}
    }
    sh = ss.getSheetByName('Frecuencias_Nodos');
    const cols = HEADERS.Frecuencias_Nodos;
    if (!sh) {
      sh = ss.insertSheet('Frecuencias_Nodos');
      sh.appendRow(cols);
      try { sh.setFrozenRows(1); } catch (e) {}
      sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#0d6efd').setFontColor('#ffffff');
    } else {
      try {
        const ultCol = sh.getLastColumn();
        if (ultCol > 0) {
          let encabezados = sh.getRange(1, 1, 1, ultCol).getValues()[0];
          const idxAzimut = encabezados.findIndex(h => String(h || '').trim().toLowerCase() === 'azimut');
          if (idxAzimut >= 0) {
            sh.deleteColumn(idxAzimut + 1);
            invalidarCacheFrecuenciasRapido_(true);
            encabezados = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
          }
          const encAct = encabezados.map(h => String(h || '').trim().toLowerCase());
          if (!encAct.includes('ip_antena')) {
            const nuevaCol = encAct.length + 1;
            if (sh.getMaxColumns() < nuevaCol) sh.insertColumnsAfter(sh.getMaxColumns(), nuevaCol - sh.getMaxColumns());
            sh.getRange(1, nuevaCol).setValue('ip_antena').setFontWeight('bold').setBackground('#0d6efd').setFontColor('#ffffff');
            invalidarCacheFrecuenciasRapido_(true);
          }
        }
      } catch (_) {}
    }
    _frecuenciasSchemaOkMem = true;
    try { CacheService.getScriptCache().put('frecuencias_schema_ok_v1', '1', 3600); } catch (_) {}
    return sh;
  });
}

/**
 * Motor Matemático de Análisis de Radiofrecuencia (RF) con Regla de 3 Colores.
 * 
 * 1. Rango por AP: [Frecuencia Central - (Canal / 2)] hasta [Frecuencia Central + (Canal / 2)]
 * 2. Cálculo intersección: Max(0, Min(finA, finB) - Max(iniA, iniB))
 * 3. Clasificación:
 *    - VERDE: 0 MHz de solapamiento.
 *    - NARANJA: 0 < Solapamiento <= 50% del canal más angosto.
 *    - ROJO: Solapamiento > 50% del canal más angosto.
 */
function detectarColisionesRF_(frecuencias) {
  if (!Array.isArray(frecuencias) || frecuencias.length === 0) return [];

  const meta = frecuencias.map(item => {
    const estaActivo = String(item.activo || 'SI').trim().toUpperCase() === 'SI' && String(item.estado || 'ACTIVO').trim().toUpperCase() !== 'INACTIVO';
    const canal = Number(item.canal_mhz || 20);
    const frec = Number(item.frecuencia_mhz);
    const valido = Number.isFinite(frec) && frec > 0 && Number.isFinite(canal) && canal > 0;
    const ini = valido ? (frec - (canal / 2)) : 0;
    const fin = valido ? (frec + (canal / 2)) : 0;
    return { item, estaActivo, canal, frec, valido, ini, fin };
  });

  return meta.map((aM, idxA) => {
    const a = aM.item;
    if (!aM.estaActivo) {
      return Object.assign({}, a, {
        ini_mhz: aM.ini,
        fin_mhz: aM.fin,
        esta_activo: false,
        colisiones: [],
        tiene_colision: false,
        tiene_advertencia: false,
        nivel_alerta: 'APAGADO'
      });
    }
    if (!aM.valido) {
      return Object.assign({}, a, {
        ini_mhz: 0,
        fin_mhz: 0,
        esta_activo: true,
        colisiones: [],
        tiene_colision: false,
        tiene_advertencia: false,
        nivel_alerta: 'SIN_FRECUENCIA'
      });
    }

    const colisiones = [];
    for (let idxB = 0; idxB < meta.length; idxB++) {
      if (idxA === idxB) continue;
      const bM = meta[idxB];
      if (!bM.estaActivo || !bM.valido) continue;

      const solapMin = Math.max(aM.ini, bM.ini);
      const solapMax = Math.min(aM.fin, bM.fin);
      const solapMHz = Math.round(Math.max(0, solapMax - solapMin) * 100) / 100;

      if (solapMHz > 0) {
        const canalMasAngosto = Math.min(aM.canal, bM.canal);
        const limiteLeve = canalMasAngosto * 0.5;
        const esCritico = solapMHz > limiteLeve;
        const esMismaFrecuencia = Math.abs(aM.frec - bM.frec) < 0.1;

        colisiones.push({
          ap_objetivo: bM.item.ap_nombre,
          frecuencia_objetivo: bM.frec,
          canal_objetivo: bM.canal,
          solapamiento_mhz: solapMHz,
          limite_leve_mhz: limiteLeve,
          rango_solapamiento: [solapMin, solapMax],
          severidad: esCritico ? 'ROJO' : 'NARANJA',
          tipo: esMismaFrecuencia ? 'FRECUENCIA_DUPLICADA' : (esCritico ? 'COLISION_CRITICA' : 'SOLAPAMIENTO_LEVE')
        });
      }
    }

    const tieneRojo = colisiones.some(c => c.severidad === 'ROJO');
    const tieneNaranja = colisiones.some(c => c.severidad === 'NARANJA');
    const nivelAlerta = tieneRojo ? 'ROJO' : (tieneNaranja ? 'NARANJA' : 'VERDE');

    return Object.assign({}, a, {
      ini_mhz: aM.ini,
      fin_mhz: aM.fin,
      esta_activo: true,
      colisiones: colisiones,
      tiene_colision: tieneRojo,
      tiene_advertencia: tieneNaranja,
      nivel_alerta: nivelAlerta
    });
  });
}

/**
 * Normaliza un nombre de nodo/torre a su raíz comparativa eliminando prefijos, paréntesis y tildes.
 * Ej: "TORRE CERRO ARMAS (CIMITARRA)" -> "CERROARMAS"
 *     "ARMAS"                         -> "ARMAS"
 */
function normalizarRaizNodo_(str) {
  return String(str || '')
    .toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^(TORRE|NODO|REBOTE|SALTO)\s+/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

/**
 * Busca de forma tolerante el nodo oficial en Infraestructura para un nombre de frecuencia dado.
 */
function construirIndiceNodosOficiales_(listaOficiales) {
  const exactos = new Set();
  const mapaRaices = {};
  const raicesLista = [];
  (listaOficiales || []).forEach(o => {
    const clean = String(o || '').trim().toUpperCase();
    if (!clean) return;
    exactos.add(clean);
    const raiz = normalizarRaizNodo_(clean);
    if (raiz) {
      if (!mapaRaices[raiz]) mapaRaices[raiz] = clean;
      if (raiz.length >= 3) raicesLista.push({ raiz: raiz, oficial: clean });
    }
  });
  raicesLista.sort((a, b) => b.raiz.length - a.raiz.length);
  return { exactos: exactos, mapaRaices: mapaRaices, raicesLista: raicesLista };
}

function encontrarNodoDestinoOficial_(rawNom, listaOIndice) {
  const nomLimpio = String(rawNom || '').trim().toUpperCase();
  if (!nomLimpio) return 'SIN_NODO';

  const idx = Array.isArray(listaOIndice) ? construirIndiceNodosOficiales_(listaOIndice) : listaOIndice;
  if (idx.exactos.has(nomLimpio)) return nomLimpio;

  const raizFrec = normalizarRaizNodo_(nomLimpio);
  if (raizFrec && idx.mapaRaices[raizFrec]) return idx.mapaRaices[raizFrec];

  if (raizFrec.length >= 3) {
    for (let i = 0; i < idx.raicesLista.length; i++) {
      const item = idx.raicesLista[i];
      if (item.raiz.indexOf(raizFrec) >= 0 || raizFrec.indexOf(item.raiz) >= 0) {
        return item.oficial;
      }
    }
  }

  return nomLimpio;
}

function armarPayloadAnalizadoRF_(nodoNombre, analizados) {
  const totalRojo = analizados.filter(a => a.nivel_alerta === 'ROJO').length;
  const totalNaranja = analizados.filter(a => a.nivel_alerta === 'NARANJA').length;
  const totalVerde = analizados.filter(a => a.nivel_alerta === 'VERDE').length;
  const totalApagados = analizados.filter(a => a.nivel_alerta === 'APAGADO').length;
  return {
    ok: true,
    nodo: nodoNombre || 'TODOS',
    total_enlaces: analizados.length,
    total_colisiones: totalRojo,
    total_advertencias: totalNaranja,
    total_limpios: totalVerde,
    total_apagados: totalApagados,
    frecuencias: analizados
  };
}

function obtenerIndiceNodosRFActual_() {
  const rawInfra = (typeof catalogoActivo_ === 'function' ? catalogoActivo_('Infraestructura') : null)
    || (tableCachedO1_('Infraestructura', 300) || []).filter(r => String(r.activo || 'SI').trim().toUpperCase() === 'SI');
  const nombresOficiales = rawInfra.map(i => String(i.nombre || '').trim().toUpperCase()).filter(Boolean);
  return construirIndiceNodosOficiales_(nombresOficiales);
}

function construirRespuestaNodoRF_(nodoNombre, rawRows, indiceNodosOpt) {
  const activos = (rawRows || []).filter(r => String(r.estado || '').toUpperCase() !== 'ELIMINADO');
  const busqueda = String(nodoNombre || '').trim().toUpperCase();
  const indiceNodos = indiceNodosOpt || obtenerIndiceNodosRFActual_();

  if (!busqueda) {
    // Agrupar por nodo destino para jamás mezclar enlaces de torres diferentes en detectarColisionesRF_
    const grupos = {};
    activos.forEach(r => {
      const rawNom = String(r.nodo_nombre || '').trim().toUpperCase();
      if (!rawNom) return;
      const dest = encontrarNodoDestinoOficial_(rawNom, indiceNodos);
      if (!grupos[dest]) grupos[dest] = [];
      grupos[dest].push(r);
    });
    const analizadosTodos = [];
    Object.keys(grupos).forEach(dest => {
      detectarColisionesRF_(grupos[dest]).forEach(item => analizadosTodos.push(item));
    });
    return serializarParaCliente_(armarPayloadAnalizadoRF_('TODOS', analizadosTodos));
  }

  const nodoDestinoBusq = encontrarNodoDestinoOficial_(busqueda, indiceNodos);
  const filtrados = activos.filter(r => {
    const n = String(r.nodo_nombre || '').trim().toUpperCase();
    if (!n) return false;
    if (n === busqueda) return true;
    const destRow = encontrarNodoDestinoOficial_(n, indiceNodos);
    return destRow === nodoDestinoBusq || destRow === busqueda;
  });

  const analizados = detectarColisionesRF_(filtrados);
  return serializarParaCliente_(armarPayloadAnalizadoRF_(nodoNombre, analizados));
}

/**
 * Obtiene todas las frecuencias de un nodo específico con análisis RF completo.
 * Accesible estrictamente para: ADMIN, NOC, JEFE_NOC, SOPORTE, JEFE_SOPORTE.
 */
function obtenerFrecuenciasPorNodo(nodoNombre) {
  if (Array.isArray(nodoNombre)) nodoNombre = nodoNombre[0];
  permitir_(['ADMIN', 'NOC', 'JEFE_NOC', 'SOPORTE', 'JEFE_SOPORTE']);
  const ss = ss_();
  asegurarHojaFrecuencias_(ss, true);

  const rfVer = obtenerVersionCacheRF_();
  const nodoNormKey = String(nodoNombre || 'TODOS').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_').slice(0, 80);
  const nodoCacheKey = rfVer ? ('rf_nodo_v1_' + rfVer + '_' + nodoNormKey).slice(0, 220) : '';
  if (nodoCacheKey) {
    try {
      const c = CacheService.getScriptCache();
      const rawHit = c ? c.get(nodoCacheKey) : null;
      if (rawHit) {
        const parsed = JSON.parse(rawHit);
        if (parsed && parsed.ok) return parsed;
      }
      if (typeof cacheGetGrandes_ === 'function') {
        const bigHit = cacheGetGrandes_(nodoCacheKey);
        if (bigHit && bigHit.ok) return bigHit;
      }
    } catch (_) {}
  }

  const raw = tableCachedO1_('Frecuencias_Nodos', 300) || [];
  const res = construirRespuestaNodoRF_(nodoNombre, raw);
  if (nodoCacheKey) {
    try {
      const c = CacheService.getScriptCache();
      const j = JSON.stringify(res);
      if (c && j.length < 90000) c.put(nodoCacheKey, j, 300);
      else if (typeof cachePutGrandes_ === 'function') cachePutGrandes_(nodoCacheKey, res, 300);
    } catch (_) {}
  }
  return res;
}

/**
 * Resumen de todos los nodos/torres de la red con conteo y severidad RF.
 * Incluye datos_nodo_inicial para eliminar el 2do viaje secuencial en apertura.
 * Accesible estrictamente para: ADMIN, NOC, JEFE_NOC, SOPORTE, JEFE_SOPORTE.
 */
function obtenerResumenNodosFrecuencias(nodoSugerido) {
  if (Array.isArray(nodoSugerido)) nodoSugerido = nodoSugerido[0];
  permitir_(['ADMIN', 'NOC', 'JEFE_NOC', 'SOPORTE', 'JEFE_SOPORTE']);
  const buscar = String(nodoSugerido || '').trim().toLowerCase();

  let rfCache = null;
  try {
    rfCache = CacheService.getScriptCache();
    let parsed = (typeof cacheGetGrandes_ === 'function') ? cacheGetGrandes_('rf_resumen_nodos_v1') : null;
    if (!parsed && rfCache) {
      const hit = rfCache.get('rf_resumen_nodos_v1');
      if (hit) parsed = JSON.parse(hit);
    }
    if (parsed && parsed.ok && Array.isArray(parsed.nodos)) {
      if (buscar && parsed.nodos.length) {
        const hallado = parsed.nodos.find(n => String(n.nombre || '').toLowerCase().includes(buscar));
        if (hallado && String(parsed.nodo_inicial || '') !== String(hallado.nombre || '')) {
          const rawC = tableCachedO1_('Frecuencias_Nodos', 300) || [];
          parsed.nodo_inicial = hallado.nombre;
          parsed.datos_nodo_inicial = construirRespuestaNodoRF_(hallado.nombre, rawC);
        }
      }
      return parsed;
    }
  } catch (_) {}

  const ss = ss_();
  asegurarHojaFrecuencias_(ss, true);

  const rawFrec = (tableCachedO1_('Frecuencias_Nodos', 300) || []).filter(r => String(r.estado || '').toUpperCase() !== 'ELIMINADO');
  const rawInfra = (typeof catalogoActivo_ === 'function' ? catalogoActivo_('Infraestructura') : null)
    || (tableCachedO1_('Infraestructura', 300) || []).filter(r => String(r.activo || 'SI').toUpperCase() === 'SI');

  const nombresOficiales = rawInfra.map(i => String(i.nombre || '').trim().toUpperCase()).filter(Boolean);
  const indiceNodos = construirIndiceNodosOficiales_(nombresOficiales);
  const infoInfraPorNombre = {};
  rawInfra.forEach(inf => {
    const n = String(inf.nombre || '').trim().toUpperCase();
    if (n) infoInfraPorNombre[n] = inf;
  });

  const mapaNodos = {};

  // 1. Registrar primero TODAS las infraestructuras oficiales de la base de datos
  rawInfra.forEach(inf => {
    const n = String(inf.nombre || '').trim().toUpperCase();
    if (!n) return;
    mapaNodos[n] = {
      nombre: n,
      municipio: inf.municipio || '',
      tipo: inf.infraestructura || inf.tipo || 'TORRE',
      aps: []
    };
  });

  // 2. Asociar cada frecuencia de la base de datos a su nodo oficial unificado
  rawFrec.forEach(r => {
    const rawNom = String(r.nodo_nombre || 'SIN_NODO').trim().toUpperCase();
    const nodoDestino = encontrarNodoDestinoOficial_(rawNom, indiceNodos);
    const infraInfo = infoInfraPorNombre[nodoDestino] || {};

    if (!mapaNodos[nodoDestino]) {
      mapaNodos[nodoDestino] = {
        nombre: nodoDestino,
        municipio: infraInfo.municipio || '',
        tipo: infraInfo.infraestructura || infraInfo.tipo || 'TORRE',
        aps: []
      };
    }
    mapaNodos[nodoDestino].aps.push(r);
  });

  const analizadosPorNombre = {};
  const listaNodos = Object.keys(mapaNodos).map(nombre => {
    const item = mapaNodos[nombre];
    const analizados = detectarColisionesRF_(item.aps);
    analizadosPorNombre[nombre] = analizados;
    const colisionesRojo = analizados.filter(a => a.nivel_alerta === 'ROJO').length;
    const advertenciasNaranja = analizados.filter(a => a.nivel_alerta === 'NARANJA').length;
    const activos = analizados.filter(a => a.esta_activo).length;

    let estado = 'OPTIMO';
    if (colisionesRojo > 0) estado = 'CRITICO';
    else if (advertenciasNaranja > 0) estado = 'ADVERTENCIA';

    return {
      nombre: nombre,
      municipio: item.municipio,
      tipo: item.tipo,
      total_aps: item.aps.length,
      activos: activos,
      colisiones_rojo: colisionesRojo,
      advertencias_naranja: advertenciasNaranja,
      estado: estado
    };
  }).sort((a, b) => {
    // Priorizar en la parte superior los nodos que ya tienen enlaces configurados
    if (b.total_aps !== a.total_aps) {
      return b.total_aps - a.total_aps;
    }
    return a.nombre.localeCompare(b.nombre);
  });

  const nodoDefecto = listaNodos.length ? listaNodos[0].nombre : '';
  let nodoTarget = nodoDefecto;
  if (buscar && listaNodos.length) {
    const hallado = listaNodos.find(n => String(n.nombre || '').toLowerCase().includes(buscar));
    if (hallado) nodoTarget = hallado.nombre;
  }

  const datosNodoDefecto = nodoDefecto
    ? serializarParaCliente_(armarPayloadAnalizadoRF_(nodoDefecto, analizadosPorNombre[nodoDefecto] || []))
    : null;
  const datosNodoTarget = (nodoTarget && nodoTarget !== nodoDefecto)
    ? serializarParaCliente_(armarPayloadAnalizadoRF_(nodoTarget, analizadosPorNombre[nodoTarget] || []))
    : datosNodoDefecto;

  const resBaseCache = serializarParaCliente_({
    ok: true,
    total_nodos: listaNodos.length,
    nodos: listaNodos,
    nodo_inicial: nodoDefecto,
    datos_nodo_inicial: datosNodoDefecto
  });
  try {
    if (typeof cachePutGrandes_ === 'function') {
      cachePutGrandes_('rf_resumen_nodos_v1', resBaseCache, 300);
    } else if (rfCache) {
      const jsonRF = JSON.stringify(resBaseCache);
      if (jsonRF.length < 90000) rfCache.put('rf_resumen_nodos_v1', jsonRF, 300);
    }
  } catch (_) {}

  if (nodoTarget && nodoTarget !== nodoDefecto) {
    return Object.assign({}, resBaseCache, {
      nodo_inicial: nodoTarget,
      datos_nodo_inicial: datosNodoTarget
    });
  }
  return resBaseCache;
}

/**
 * Elimina un enlace de radio AP de forma definitiva de la hoja Frecuencias_Nodos.
 * Accesible para: ADMIN, NOC, JEFE_NOC, SOPORTE, JEFE_SOPORTE.
 */
function eliminarRadioAP(frecuenciaId) {
  if (Array.isArray(frecuenciaId)) frecuenciaId = frecuenciaId[0];
  const u = permitir_(['ADMIN', 'NOC', 'JEFE_NOC', 'SOPORTE', 'JEFE_SOPORTE']);
  const idStr = String(frecuenciaId || '').trim();
  if (!idStr) throw new Error('ID de frecuencia requerido.');

  return conLock_(() => {
    const ss = ss_();
    const sh = asegurarHojaFrecuencias_(ss);
    const reg = leerFilaPorIdO1_('Frecuencias_Nodos', 'frecuencia_id', idStr);
    if (!reg || !reg._row) throw new Error('No se encontró el enlace con ID ' + idStr);

    const fila = reg._row;
    const nodoNombre = String(reg.nodo_nombre || '').trim();
    const apNombre = String(reg.ap_nombre || '').trim();

    sh.deleteRow(fila);
    SpreadsheetApp.flush();
    audit_(u, 'Frecuencias_Nodos', idStr, 'ELIMINACION_RADIO_AP', 'estado', reg.estado || 'ACTIVO', 'ELIMINADO', 'Nodo: ' + nodoNombre + ' | AP: ' + apNombre);
    invalidarCacheFrecuenciasRapido_(true);
    if (typeof invalidarVersionEstado_ === 'function') invalidarVersionEstado_();

    return {
      ok: true,
      frecuencia_id: idStr,
      nodo: nodoNombre,
      ap_nombre: apNombre,
      mensaje: 'Enlace ' + (apNombre || idStr) + ' eliminado exitosamente.'
    };
  });
}

/**
 * Conmuta el estado de energía (ON/OFF) de un radio AP de forma persistente.
 * Accesible para: ADMIN, NOC, JEFE_NOC, SOPORTE, JEFE_SOPORTE.
 */
function cambiarEstadoRadioAP(frecuenciaId, nuevoEstado) {
  if (Array.isArray(frecuenciaId)) {
    nuevoEstado = frecuenciaId[1];
    frecuenciaId = frecuenciaId[0];
  }
  const u = permitir_(['ADMIN', 'NOC', 'JEFE_NOC', 'SOPORTE', 'JEFE_SOPORTE']);
  const idStr = String(frecuenciaId || '').trim();
  if (!idStr) throw new Error('ID de frecuencia requerido.');

  const rawEstadoInput = (nuevoEstado === undefined || nuevoEstado === null) ? 'SI' : nuevoEstado;
  const activar = rawEstadoInput === true || ['SI', 'TRUE', 'ACTIVO', '1'].includes(String(rawEstadoInput).trim().toUpperCase());
  const valActivo = activar ? 'SI' : 'NO';
  const valEstado = activar ? 'ACTIVO' : 'INACTIVO';
  const ahora = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm:ss');

  return conLock_(() => {
    const ss = ss_();
    asegurarHojaFrecuencias_(ss);
    const reg = leerFilaPorIdO1_('Frecuencias_Nodos', 'frecuencia_id', idStr);
    if (!reg || !reg._row) throw new Error('No se encontró el enlace con ID ' + idStr);

    const fila = reg._row;
    const nodoNombre = String(reg.nodo_nombre || '').trim();

    update_('Frecuencias_Nodos', fila, {
      estado: valEstado,
      activo: valActivo,
      actualizado_por: u.email,
      fecha_actualizacion: ahora
    });
    audit_(u, 'Frecuencias_Nodos', idStr, 'CAMBIO_ESTADO_RADIO_AP', 'activo', reg.activo || 'SI', valActivo, 'Nodo: ' + nodoNombre + ' | AP: ' + (reg.ap_nombre || ''));
    invalidarCacheFrecuenciasRapido_(false);

    return {
      ok: true,
      frecuencia_id: idStr,
      nodo: nodoNombre,
      nuevo_estado: valEstado,
      nuevo_activo: valActivo,
      mensaje: activar ? 'Radio activado exitosamente.' : 'Radio retirado/apagado (espectro liberado).'
    };
  });
}

/**
 * Crea una nueva infraestructura (TORRES, NODOS, REBOTES, SALTOS) en BD_INFRAESTRUCTURA
 * de forma sincronizada con el módulo de frecuencias.
 * Accesible para: ADMIN, NOC, JEFE_NOC, SOPORTE, JEFE_SOPORTE.
 */
function crearNodoInfraestructuraRF(datos) {
  if (Array.isArray(datos)) datos = datos[0];
  const u = permitir_(['ADMIN', 'NOC', 'JEFE_NOC', 'SOPORTE', 'JEFE_SOPORTE']);
  if (!datos || typeof datos !== 'object') throw new Error('Datos de infraestructura inválidos.');

  const nombre = String(datos.nombre || '').trim().toUpperCase();
  const municipio = String(datos.municipio || '').trim().toUpperCase();
  const tipo = String(datos.infraestructura || 'TORRES').trim().toUpperCase();

  if (!nombre) throw new Error('El nombre de la torre o nodo es obligatorio.');
  if (!municipio) throw new Error('El municipio es obligatorio.');

  const permitidos = ['TORRES', 'NODOS', 'REBOTES', 'SALTOS'];
  const infraTipo = permitidos.includes(tipo) ? tipo : 'TORRES';

  return conLock_(() => {
    limpiarMemRowsCache_('Infraestructura', false, true);
    const infrasExistentes = rows_('Infraestructura') || [];
    const yaExiste = infrasExistentes.find(inf => {
      if (!inf || String(inf.activo || 'SI').trim().toUpperCase() === 'NO') return false;
      const nEx = String(inf.nombre || '').trim().toUpperCase();
      return nEx === nombre;
    });
    if (yaExiste) {
      throw new Error('Ya existe un nodo de infraestructura registrado con el nombre "' + nombre + '".');
    }

    // Guardar en BD_INFRAESTRUCTURA a través de la función estándar de Admin (ya invalida cachés)
    const payload = {
      nombre: nombre,
      municipio: municipio,
      infraestructura: infraTipo,
      zona: datos.zona || 'URBANA',
      activo: 'SI'
    };

    const resAdmin = guardarEntidadAdmin('Infraestructura', payload);

    return {
      ok: true,
      nombre: nombre,
      municipio: municipio,
      tipo: infraTipo,
      infra_id: resAdmin.id || '',
      mensaje: 'Nodo de infraestructura creado exitosamente en BD_INFRAESTRUCTURA.'
    };
  });
}

/**
 * Guarda o actualiza un registro de frecuencia por enlace.
 * Exclusivo para: ADMIN, NOC, JEFE_NOC.
 */
function sanearIpAntenaBackend_(rawVal) {
  let s = String(rawVal == null ? '' : rawVal).trim();
  if (!s) return '';
  s = s.replace(/\s+/g, '');
  const validarHostPuertoRuta = (host, puertoStr, ruta) => {
    if (/^\d+(?:\.\d+)*$/.test(host)) {
      const parts = host.split('.');
      if (parts.length !== 4 || parts.some(p => !/^\d{1,3}$/.test(p) || Number(p) < 0 || Number(p) > 255)) {
        throw new Error('La IP de la antena contiene octetos inválidos (rango 0-255).');
      }
    }
    if (puertoStr) {
      const pNum = Number(puertoStr.slice(1));
      if (!Number.isInteger(pNum) || pNum < 1 || pNum > 65535) {
        throw new Error('El puerto de la antena es inválido (rango 1-65535).');
      }
    }
    if (ruta && !/^\/[a-zA-Z0-9._~:/?#[\]@!$&()*+,;=%-]*$/.test(ruta)) {
      throw new Error('La ruta de la URL contiene caracteres no permitidos.');
    }
  };
  if (/^https?:\/\//i.test(s)) {
    const mUrl = s.match(/^https?:\/\/([a-zA-Z0-9.\-]+)(:\d{1,5})?(\/.*)?$/i);
    if (!mUrl) throw new Error('La URL de la antena no tiene un formato válido (ej. https://172.16.96.2/).');
    validarHostPuertoRuta(mUrl[1], mUrl[2] || '', mUrl[3] || '');
    return s;
  }
  const mHost = s.match(/^([a-zA-Z0-9][a-zA-Z0-9.\-]+)(:\d{1,5})?(\/.*)?$/);
  if (mHost) {
    validarHostPuertoRuta(mHost[1], mHost[2] || '', mHost[3] || '');
    return s;
  }
  throw new Error('IP o URL de antena inválida. Ejemplo válido: 172.16.96.2 o https://172.16.96.2/');
}

function guardarFrecuenciaNodo(datos) {
  if (Array.isArray(datos)) datos = datos[0];
  const u = permitir_(['ADMIN', 'NOC', 'JEFE_NOC', 'SOPORTE', 'JEFE_SOPORTE']);
  if (!datos || typeof datos !== 'object') throw new Error('Datos de frecuencia inválidos.');

  const nodo = String(datos.nodo_nombre || '').trim().toUpperCase();
  const ap = String(datos.ap_nombre || '').trim().toUpperCase();
  const canal = (datos.canal_mhz === undefined || datos.canal_mhz === null || datos.canal_mhz === '') ? 20 : Number(datos.canal_mhz);
  const frec = (datos.frecuencia_mhz === undefined || datos.frecuencia_mhz === null || datos.frecuencia_mhz === '') ? NaN : Number(datos.frecuencia_mhz);
  const ipAntena = sanearIpAntenaBackend_(datos.ip_antena || '');

  if (!nodo) throw new Error('El nombre del nodo o torre es obligatorio.');
  if (!ap) throw new Error('El nombre del AP o enlace es obligatorio.');
  if (!Number.isFinite(frec) || frec < 4000 || frec > 7000) throw new Error('La frecuencia en MHz debe estar en el rango de 4000 a 7000 MHz.');
  if (!Number.isFinite(canal) || canal <= 0 || canal > 320) throw new Error('El ancho de canal en MHz debe ser un número válido entre 1 y 320.');

  const medioCanal = canal / 2;
  const min = frec - medioCanal;
  const max = frec + medioCanal;
  const ahora = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm:ss');
  const normEstadoFrec = (estIn, actIn) => {
    const eU = String(estIn || 'ACTIVO').trim().toUpperCase();
    const aU = String(actIn || 'SI').trim().toUpperCase();
    const esInactivo = (eU === 'INACTIVO' || aU === 'NO');
    return { estado: esInactivo ? 'INACTIVO' : 'ACTIVO', activo: esInactivo ? 'NO' : 'SI' };
  };

  const resLock = conLock_(() => {
    const ss = ss_();
    const sh = asegurarHojaFrecuencias_(ss);
    let cols = obtenerHeadersHoja_('Frecuencias_Nodos').map(c => String(c || '').trim());
    if (!cols.some(c => c.toLowerCase() === 'ip_antena')) {
      const ultCol = sh.getLastColumn();
      cols = ultCol > 0 ? sh.getRange(1, 1, 1, ultCol).getValues()[0].map(c => String(c || '').trim()) : HEADERS.Frecuencias_Nodos.slice();
      if (!cols.some(c => c.toLowerCase() === 'ip_antena')) {
        if (sh.getMaxColumns() < cols.length + 1) sh.insertColumnsAfter(sh.getMaxColumns(), (cols.length + 1) - sh.getMaxColumns());
        sh.getRange(1, cols.length + 1).setValue('ip_antena').setFontWeight('bold').setBackground('#0d6efd').setFontColor('#ffffff');
        cols.push('ip_antena');
      }
      invalidarCacheFrecuenciasRapido_(true);
    }

    let idFrecuencia = String(datos.frecuencia_id || '').trim();
    const existente = idFrecuencia ? leerFilaPorIdO1_('Frecuencias_Nodos', 'frecuencia_id', idFrecuencia) : null;
    const filaModificar = (existente && existente._row) ? existente._row : -1;
    const esNuevo = !(filaModificar > 0);
    let rowObj = null;

    if (!esNuevo) {
      const estInFrec = datos.estado !== undefined
        ? datos.estado
        : (datos.activo !== undefined ? (String(datos.activo).trim().toUpperCase() === 'NO' ? 'INACTIVO' : 'ACTIVO') : existente.estado);
      const actInFrec = datos.activo !== undefined
        ? datos.activo
        : (datos.estado !== undefined ? (String(datos.estado).trim().toUpperCase() === 'INACTIVO' ? 'NO' : 'SI') : existente.activo);
      const normEA = normEstadoFrec(estInFrec, actInFrec);
      const valAntIp = datos.ip_antena !== undefined ? ipAntena : String(existente.ip_antena || '');
      const valRefEq = datos.referencia_equipo !== undefined ? datos.referencia_equipo : (existente.referencia_equipo || '');
      rowObj = {
        frecuencia_id: idFrecuencia,
        nodo_nombre: nodo,
        ap_nombre: ap,
        canal_mhz: canal,
        frecuencia_mhz: frec,
        min_mhz: min,
        max_mhz: max,
        referencia_equipo: valRefEq,
        estado: normEA.estado,
        activo: normEA.activo,
        actualizado_por: u.email,
        fecha_actualizacion: ahora,
        ip_antena: valAntIp
      };
      const filaVals = cols.map(c => {
        const k = String(c || '').trim();
        const val = rowObj[k] !== undefined ? rowObj[k] : (existente[k] !== undefined ? existente[k] : '');
        return typeof sanitizarCeldaSheet_ === 'function' ? sanitizarCeldaSheet_(val) : val;
      });
      sh.getRange(filaModificar, 1, 1, cols.length).setValues([filaVals]);
      audit_(u, 'Frecuencias_Nodos', idFrecuencia, 'ACTUALIZACION_RADIO_AP', 'frecuencia_mhz', existente.frecuencia_mhz || '', frec, 'Nodo: ' + nodo + ' | AP: ' + ap + ' | Canal: ' + canal);
    } else {
      idFrecuencia = id_('FRQ-', 'Frecuencias_Nodos', 'frecuencia_id');
      const normEA = normEstadoFrec(datos.estado || 'ACTIVO', datos.activo || 'SI');
      rowObj = {
        frecuencia_id: idFrecuencia,
        nodo_nombre: nodo,
        ap_nombre: ap,
        canal_mhz: canal,
        frecuencia_mhz: frec,
        min_mhz: min,
        max_mhz: max,
        referencia_equipo: datos.referencia_equipo || '',
        estado: normEA.estado,
        activo: normEA.activo,
        actualizado_por: u.email,
        fecha_actualizacion: ahora,
        ip_antena: ipAntena
      };
      const filaVals = cols.map(c => {
        const k = String(c || '').trim();
        const val = rowObj[k] !== undefined ? rowObj[k] : '';
        return typeof sanitizarCeldaSheet_ === 'function' ? sanitizarCeldaSheet_(val) : val;
      });
      sh.appendRow(filaVals);
      audit_(u, 'Frecuencias_Nodos', idFrecuencia, 'CREACION_RADIO_AP', 'frecuencia_mhz', '', frec, 'Nodo: ' + nodo + ' | AP: ' + ap + ' | Canal: ' + canal);
    }

    SpreadsheetApp.flush();
    invalidarCacheFrecuenciasRapido_(esNuevo);
    if (typeof invalidarVersionEstado_ === 'function') invalidarVersionEstado_();
    return {
      idFrecuencia: idFrecuencia,
      rowConNum: Object.assign({}, rowObj, { _row: esNuevo ? sh.getLastRow() : filaModificar })
    };
  });

  let datosNodo = null;
  try {
    const baseRows = (tableCachedO1_('Frecuencias_Nodos', 300) || []).slice();
    const idxHit = baseRows.findIndex(r => String(r.frecuencia_id || '').trim() === resLock.idFrecuencia);
    if (idxHit >= 0) baseRows[idxHit] = Object.assign({}, baseRows[idxHit], resLock.rowConNum);
    else baseRows.push(resLock.rowConNum);
    datosNodo = construirRespuestaNodoRF_(nodo, baseRows);
  } catch (_) {}

  return {
    ok: true,
    frecuencia_id: resLock.idFrecuencia,
    mensaje: 'Frecuencia guardada exitosamente.',
    nodo: nodo,
    datos_nodo: datosNodo
  };
}
