/**
 * Modulo_Frecuencias.gs — Gestión de Frecuencias de Radioenlaces por Nodo/Torre.
 * Soporta auditoría de espectro, cálculo de ancho de canal, alertas de colisión RF
 * con algoritmo de 3 colores (Verde / Naranja / Rojo), conmutador de energía persistente
 * y lectura directa en tiempo real desde la base de datos Google Sheets.
 */

/**
 * Asegura la existencia de la hoja Frecuencias_Nodos sin inyectar datos fijos en memoria.
 * Lee exclusivamente la base de datos viva.
 */
function asegurarHojaFrecuencias_(ss) {
  ss = ss || SpreadsheetApp.openById(SPREADSHEET_ID);
  
  // Asegurar repoblación de frecuencias oficial si está pendiente
  if (typeof asegurarPoblacionFrecuenciasUnaVez_ === 'function') {
    try { asegurarPoblacionFrecuenciasUnaVez_(); } catch (_) {}
  }

  let sh = ss.getSheetByName('Frecuencias_Nodos');
  const cols = HEADERS.Frecuencias_Nodos;
  if (!sh) {
    sh = ss.insertSheet('Frecuencias_Nodos');
    sh.appendRow(cols);
    try { sh.setFrozenRows(1); } catch (e) {}
    sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#0d6efd').setFontColor('#ffffff');
  } else {
    // Saneamiento automático e idempotente: eliminar columna obsoleta 'azimut' si aún existe
    try {
      const ultCol = sh.getLastColumn();
      if (ultCol > 0) {
        const encabezados = sh.getRange(1, 1, 1, ultCol).getValues()[0];
        const idxAzimut = encabezados.findIndex(h => String(h || '').trim().toLowerCase() === 'azimut');
        if (idxAzimut >= 0) {
          sh.deleteColumn(idxAzimut + 1);
          limpiarMemRowsCache_('Frecuencias_Nodos');
          invalidarCacheEntidad_('Frecuencias_Nodos');
        }
      }
    } catch (_) {}
  }
  return sh;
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

  return frecuencias.map((a, idxA) => {
    const estaActivoA = String(a.activo || 'SI').toUpperCase() === 'SI' && String(a.estado || 'ACTIVO').toUpperCase() !== 'INACTIVO';
    const canalA = Number(a.canal_mhz || 20);
    const frecA = Number(a.frecuencia_mhz || 0);
    const iniA = frecA - (canalA / 2);
    const finA = frecA + (canalA / 2);

    if (!estaActivoA) {
      return Object.assign({}, a, {
        ini_mhz: iniA,
        fin_mhz: finA,
        esta_activo: false,
        colisiones: [],
        tiene_colision: false,
        tiene_advertencia: false,
        nivel_alerta: 'APAGADO'
      });
    }

    const colisiones = [];

    frecuencias.forEach((b, idxB) => {
      if (idxA === idxB) return;
      const estaActivoB = String(b.activo || 'SI').toUpperCase() === 'SI' && String(b.estado || 'ACTIVO').toUpperCase() !== 'INACTIVO';
      if (!estaActivoB) return;

      const canalB = Number(b.canal_mhz || 20);
      const frecB = Number(b.frecuencia_mhz || 0);
      const iniB = frecB - (canalB / 2);
      const finB = frecB + (canalB / 2);

      const solapMin = Math.max(iniA, iniB);
      const solapMax = Math.min(finA, finB);
      const solapMHz = Math.max(0, solapMax - solapMin);

      if (solapMHz > 0) {
        const canalMasAngosto = Math.min(canalA, canalB);
        const limiteLeve = canalMasAngosto * 0.5;
        const esCritico = solapMHz > limiteLeve;
        const esMismaFrecuencia = Math.abs(frecA - frecB) < 0.1;

        colisiones.push({
          ap_objetivo: b.ap_nombre,
          frecuencia_objetivo: frecB,
          canal_objetivo: canalB,
          solapamiento_mhz: solapMHz,
          limite_leve_mhz: limiteLeve,
          rango_solapamiento: [solapMin, solapMax],
          severidad: esCritico ? 'ROJO' : 'NARANJA',
          tipo: esMismaFrecuencia ? 'FRECUENCIA_DUPLICADA' : (esCritico ? 'COLISION_CRITICA' : 'SOLAPAMIENTO_LEVE')
        });
      }
    });

    const tieneRojo = colisiones.some(c => c.severidad === 'ROJO');
    const tieneNaranja = colisiones.some(c => c.severidad === 'NARANJA');
    const nivelAlerta = tieneRojo ? 'ROJO' : (tieneNaranja ? 'NARANJA' : 'VERDE');

    return Object.assign({}, a, {
      ini_mhz: iniA,
      fin_mhz: finA,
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

/**
 * Obtiene todas las frecuencias de un nodo específico con análisis RF completo.
 * Accesible estrictamente para: ADMIN, NOC, JEFE_NOC, SOPORTE, JEFE_SOPORTE.
 */
function obtenerFrecuenciasPorNodo(nodoNombre) {
  if (Array.isArray(nodoNombre)) nodoNombre = nodoNombre[0];
  permitir_(['ADMIN', 'NOC', 'JEFE_NOC', 'SOPORTE', 'JEFE_SOPORTE']);
  const ss = ss_();
  asegurarHojaFrecuencias_(ss);

  const raw = rows_('Frecuencias_Nodos').filter(r => String(r.estado || '').toUpperCase() !== 'ELIMINADO');
  const busqueda = String(nodoNombre || '').trim().toUpperCase();
  const raizBusqueda = normalizarRaizNodo_(busqueda);

  const filtrados = raw.filter(r => {
    const n = String(r.nodo_nombre || '').trim().toUpperCase();
    if (!busqueda) return true;
    if (n === busqueda) return true;
    if (n.indexOf(busqueda) >= 0 || busqueda.indexOf(n) >= 0) return true;
    const raizFrec = normalizarRaizNodo_(n);
    if (raizBusqueda && raizFrec) {
      if (raizBusqueda === raizFrec) return true;
      if (raizBusqueda.length >= 3 && raizFrec.length >= 3) {
        if (raizBusqueda.indexOf(raizFrec) >= 0 || raizFrec.indexOf(raizBusqueda) >= 0) return true;
      }
    }
    return false;
  });

  const analizados = detectarColisionesRF_(filtrados);
  const totalRojo = analizados.filter(a => a.nivel_alerta === 'ROJO').length;
  const totalNaranja = analizados.filter(a => a.nivel_alerta === 'NARANJA').length;
  const totalVerde = analizados.filter(a => a.nivel_alerta === 'VERDE').length;
  const totalApagados = analizados.filter(a => a.nivel_alerta === 'APAGADO').length;

  return serializarParaCliente_({
    ok: true,
    nodo: nodoNombre || 'TODOS',
    total_enlaces: analizados.length,
    total_colisiones: totalRojo,
    total_advertencias: totalNaranja,
    total_limpios: totalVerde,
    total_apagados: totalApagados,
    frecuencias: analizados
  });
}

/**
 * Resumen de todos los nodos/torres de la red con conteo y severidad RF.
 * Accesible estrictamente para: ADMIN, NOC, JEFE_NOC, SOPORTE, JEFE_SOPORTE.
 */
function obtenerResumenNodosFrecuencias() {
  permitir_(['ADMIN', 'NOC', 'JEFE_NOC', 'SOPORTE', 'JEFE_SOPORTE']);
  let rfCache = null;
  try {
    rfCache = CacheService.getScriptCache();
    const hit = rfCache ? rfCache.get('rf_resumen_nodos_v1') : null;
    if (hit) return JSON.parse(hit);
  } catch (_) {}

  const ss = ss_();
  asegurarHojaFrecuencias_(ss);

  const rawFrec = rows_('Frecuencias_Nodos').filter(r => String(r.estado || '').toUpperCase() !== 'ELIMINADO');
  const rawInfra = (typeof catalogoActivo_ === 'function' ? catalogoActivo_('Infraestructura') : null)
    || rows_('Infraestructura').filter(r => String(r.activo || 'SI').toUpperCase() === 'SI');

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

  const listaNodos = Object.keys(mapaNodos).map(nombre => {
    const item = mapaNodos[nombre];
    const analizados = detectarColisionesRF_(item.aps);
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

  const resRF = serializarParaCliente_({
    ok: true,
    total_nodos: listaNodos.length,
    nodos: listaNodos
  });
  try {
    const jsonRF = JSON.stringify(resRF);
    if (rfCache && jsonRF.length < 95000) rfCache.put('rf_resumen_nodos_v1', jsonRF, 300);
  } catch (_) {}
  return resRF;
}

/**
 * Elimina un enlace de radio AP de forma definitiva de la hoja Frecuencias_Nodos.
 * Exclusivo para: ADMIN, NOC, JEFE_NOC.
 */
function eliminarRadioAP(frecuenciaId) {
  if (Array.isArray(frecuenciaId)) frecuenciaId = frecuenciaId[0];
  const u = permitir_(['ADMIN', 'NOC', 'JEFE_NOC']);
  const idStr = String(frecuenciaId || '').trim();
  if (!idStr) throw new Error('ID de frecuencia requerido.');

  return conLock_(() => {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sh = asegurarHojaFrecuencias_(ss);
    const valores = sh.getDataRange().getValues();

    let fila = -1;
    let apNombre = '';
    let nodoNombre = '';
    for (let i = 1; i < valores.length; i++) {
      if (String(valores[i][0]).trim() === idStr) {
        fila = i + 1;
        nodoNombre = String(valores[i][1]).trim();
        apNombre = String(valores[i][2]).trim();
        break;
      }
    }

    if (fila < 0) throw new Error('No se encontró el enlace con ID ' + idStr);

    sh.deleteRow(fila);
    SpreadsheetApp.flush();
    limpiarMemRowsCache_('Frecuencias_Nodos');
    if (typeof invalidarIndiceO1_ === 'function') invalidarIndiceO1_('Frecuencias_Nodos');
    if (typeof invalidarVersionEstado_ === 'function') invalidarVersionEstado_();
    invalidarCacheEntidad_('Frecuencias_Nodos');
    try { CacheService.getScriptCache().remove('rf_resumen_nodos_v1'); } catch (_) {}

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
 * Exclusivo para: ADMIN, NOC, JEFE_NOC.
 */
function cambiarEstadoRadioAP(frecuenciaId, nuevoEstado) {
  if (Array.isArray(frecuenciaId)) {
    nuevoEstado = frecuenciaId[1];
    frecuenciaId = frecuenciaId[0];
  }
  const u = permitir_(['ADMIN', 'NOC', 'JEFE_NOC']);
  const idStr = String(frecuenciaId || '').trim();
  if (!idStr) throw new Error('ID de frecuencia requerido.');

  const activar = String(nuevoEstado || 'SI').toUpperCase() === 'SI' || nuevoEstado === true || String(nuevoEstado).toLowerCase() === 'true' || String(nuevoEstado).toUpperCase() === 'ACTIVO';
  const valActivo = activar ? 'SI' : 'NO';
  const valEstado = activar ? 'ACTIVO' : 'INACTIVO';
  const ahora = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm:ss');

  return conLock_(() => {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sh = asegurarHojaFrecuencias_(ss);
    const valores = sh.getDataRange().getValues();
    const cols = HEADERS.Frecuencias_Nodos;

    let fila = -1;
    let nodoNombre = '';
    for (let i = 1; i < valores.length; i++) {
      if (String(valores[i][0]).trim() === idStr) {
        fila = i + 1;
        nodoNombre = String(valores[i][1]).trim();
        break;
      }
    }

    if (fila < 0) throw new Error('No se encontró el enlace con ID ' + idStr);

    const idxEstado = cols.indexOf('estado') + 1;
    const idxActivo = cols.indexOf('activo') + 1;
    const idxUsuario = cols.indexOf('actualizado_por') + 1;
    const idxFecha = cols.indexOf('fecha_actualizacion') + 1;

    if (idxEstado > 0) sh.getRange(fila, idxEstado).setValue(valEstado);
    if (idxActivo > 0) sh.getRange(fila, idxActivo).setValue(valActivo);
    if (idxUsuario > 0) sh.getRange(fila, idxUsuario).setValue(u.email);
    if (idxFecha > 0) sh.getRange(fila, idxFecha).setValue(ahora);

    SpreadsheetApp.flush();
    limpiarMemRowsCache_('Frecuencias_Nodos');
    invalidarCacheEntidad_('Frecuencias_Nodos');
    try { CacheService.getScriptCache().remove('rf_resumen_nodos_v1'); } catch (_) {}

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
 * Exclusivo para: ADMIN, NOC, JEFE_NOC.
 */
function crearNodoInfraestructuraRF(datos) {
  if (Array.isArray(datos)) datos = datos[0];
  const u = permitir_(['ADMIN', 'NOC', 'JEFE_NOC']);
  if (!datos || typeof datos !== 'object') throw new Error('Datos de infraestructura inválidos.');

  const nombre = String(datos.nombre || '').trim().toUpperCase();
  const municipio = String(datos.municipio || '').trim().toUpperCase();
  const tipo = String(datos.infraestructura || 'TORRES').trim().toUpperCase();

  if (!nombre) throw new Error('El nombre de la torre o nodo es obligatorio.');
  if (!municipio) throw new Error('El municipio es obligatorio.');

  const permitidos = ['TORRES', 'NODOS', 'REBOTES', 'SALTOS'];
  const infraTipo = permitidos.includes(tipo) ? tipo : 'TORRES';

  // Guardar en BD_INFRAESTRUCTURA a través de la función estándar de Admin
  const payload = {
    nombre: nombre,
    municipio: municipio,
    infraestructura: infraTipo,
    zona: datos.zona || 'URBANA',
    activo: 'SI'
  };

  const resAdmin = guardarEntidadAdmin('Infraestructura', payload);
  invalidarCacheEntidad_('Infraestructura');

  return {
    ok: true,
    nombre: nombre,
    municipio: municipio,
    tipo: infraTipo,
    infra_id: resAdmin.id || '',
    mensaje: 'Nodo de infraestructura creado exitosamente en BD_INFRAESTRUCTURA.'
  };
}

/**
 * Guarda o actualiza un registro de frecuencia por enlace.
 * Exclusivo para: ADMIN, NOC, JEFE_NOC.
 */
function guardarFrecuenciaNodo(datos) {
  if (Array.isArray(datos)) datos = datos[0];
  const u = permitir_(['ADMIN', 'NOC', 'JEFE_NOC']);
  if (!datos || typeof datos !== 'object') throw new Error('Datos de frecuencia inválidos.');

  const nodo = String(datos.nodo_nombre || '').trim().toUpperCase();
  const ap = String(datos.ap_nombre || '').trim().toUpperCase();
  const canal = Number(datos.canal_mhz || 20);
  const frec = Number(datos.frecuencia_mhz || 0);

  if (!nodo) throw new Error('El nombre del nodo o torre es obligatorio.');
  if (!ap) throw new Error('El nombre del AP o enlace es obligatorio.');
  if (frec < 4000 || frec > 7000) throw new Error('La frecuencia en MHz debe estar en el rango de 4000 a 7000 MHz.');

  const medioCanal = canal / 2;
  const min = frec - medioCanal;
  const max = frec + medioCanal;
  const ahora = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm:ss');

  return conLock_(() => {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sh = asegurarHojaFrecuencias_(ss);
    const valores = sh.getDataRange().getValues();
    const cols = HEADERS.Frecuencias_Nodos;

    let idFrecuencia = String(datos.frecuencia_id || '').trim();
    let filaModificar = -1;

    if (idFrecuencia) {
      for (let i = 1; i < valores.length; i++) {
        if (String(valores[i][0]).trim() === idFrecuencia) {
          filaModificar = i + 1;
          break;
        }
      }
    }

    if (filaModificar > 0) {
      // Modificar existente (respetar estado/activo si ya existía y no viene en payload)
      const valAntEstado = String(valores[filaModificar - 1][cols.indexOf('estado')] || 'ACTIVO');
      const valAntActivo = String(valores[filaModificar - 1][cols.indexOf('activo')] || 'SI');
      sh.getRange(filaModificar, 1, 1, cols.length).setValues([[
        idFrecuencia, nodo, ap, canal, frec, min, max,
        datos.referencia_equipo || '',
        datos.estado || valAntEstado, datos.activo || valAntActivo,
        u.email, ahora
      ]]);
    } else {
      // Inserción nuevo enlace
      idFrecuencia = id_('FRQ-', 'Frecuencias_Nodos', 'frecuencia_id');
      sh.appendRow([
        idFrecuencia, nodo, ap, canal, frec, min, max,
        datos.referencia_equipo || '',
        datos.estado || 'ACTIVO', datos.activo || 'SI',
        u.email, ahora
      ]);
    }

    SpreadsheetApp.flush();
    limpiarMemRowsCache_('Frecuencias_Nodos');
    invalidarCacheEntidad_('Frecuencias_Nodos');
    try { CacheService.getScriptCache().remove('rf_resumen_nodos_v1'); } catch (_) {}
    return {
      ok: true,
      frecuencia_id: idFrecuencia,
      mensaje: 'Frecuencia guardada exitosamente.',
      nodo: nodo
    };
  });
}
