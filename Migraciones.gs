/**
 * Migraciones.gs — Esquema Canónico, Mantenimiento de Base de Datos y Población Inicial.
 * Consolidado desde Migraciones_Schema.gs, Migraciones_Datos.gs y Migraciones_PoblacionFrecuencias.gs.
 */

/* --- SOURCE: Migraciones_Schema.gs --- */
/**
 * Migraciones_Schema.gs — Sincronización estructural y validación del esquema de BD.
 * Controla columnas, encabezados, creación de hojas y reparación estructural de Tickets.
 */
/**
 * Repara posibles filas de la hoja Tickets desfasadas por la inserción previa
 * de 'personal_requerido' y asegura la columna canónica al final.
 */
function repararDesfaseTickets() {
  return conLock_(() => {
    try {
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      const rep = repararDesfaseTickets_interno_(ss);
      return { ok: true, filasReparadas: rep };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
}

function repararDesfaseTickets_interno_(ss) {
  const sh = ss.getSheetByName('Tickets');
  if (!sh) return 0;
  const ultCol = sh.getLastColumn();
  const ultFila = sh.getLastRow();
  if (ultFila < 2 || ultCol < 1) return 0;

  let encabezados = sh.getRange(1, 1, 1, ultCol).getValues()[0];
  let colPersonal = buscarColumna_(encabezados, ['personal_requerido', 'tecnicos_requeridos']);
  if (colPersonal < 0) {
    colPersonal = crearColumna_(sh, encabezados, 'personal_requerido');
  }

  const colEstado = buscarColumna_(encabezados, ['estado']);
  const colPuntos = buscarColumna_(encabezados, ['puntos_otorgados']);
  const colMateriales = buscarColumna_(encabezados, ['materiales']);
  const colEvidencias = buscarColumna_(encabezados, ['evidencias_url']);
  const colCreadoPor = buscarColumna_(encabezados, ['creado_por']);
  const colActualizadoPor = buscarColumna_(encabezados, ['actualizado_por']);
  const colFechaAct = buscarColumna_(encabezados, ['fecha_actualizacion']);

  if (colEstado < 0 || colPuntos < 0) return 0;

  const rango = sh.getRange(2, 1, ultFila - 1, sh.getLastColumn());
  const valores = rango.getValues();
  let reparados = 0;
  const ESTADOS_VALIDOS = ['CREADO', 'PROGRAMADO', 'PENDIENTE', 'CERRADO', 'CANCELADO'];

  for (let i = 0; i < valores.length; i++) {
    const fila = valores[i];
    const valEstado = String(fila[colEstado] == null ? '' : fila[colEstado]).trim();
    const valPuntos = String(fila[colPuntos] == null ? '' : fila[colPuntos]).trim();

    const esNumeroEstado = /^\d+$/.test(valEstado);
    const esTextoEstadoEnPuntos = ESTADOS_VALIDOS.includes(valPuntos.toUpperCase());

    if (esNumeroEstado && esTextoEstadoEnPuntos) {
      reparados++;
      const numPersonal = Number(valEstado) || 1;
      const estadoReal = valPuntos;

      fila[colPersonal] = numPersonal;
      fila[colEstado] = estadoReal;
      if (colMateriales >= 0) fila[colPuntos] = fila[colMateriales];
      if (colEvidencias >= 0) fila[colMateriales] = fila[colEvidencias];
      if (colCreadoPor >= 0) fila[colEvidencias] = fila[colCreadoPor];
      if (colActualizadoPor >= 0) fila[colCreadoPor] = fila[colActualizadoPor];
      if (colFechaAct >= 0) fila[colActualizadoPor] = fila[colFechaAct];
    } else {
      if (esVacio_(fila[colPersonal])) {
        fila[colPersonal] = 1;
      }
    }
  }

  rango.setValues(valores);
  return reparados;
}

/* ------------------------------------------------------------------ *
 * Auxiliares
 * ------------------------------------------------------------------ */

/** Normaliza un encabezado: trim + minúsculas. */
function normalizarEncabezado_(h) {
  return String(h === null || h === undefined ? '' : h).trim().toLowerCase();
}

/** Índice (0-based) de la primera columna cuyo encabezado normalizado esté en `nombres`. */
function buscarColumna_(encabezados, nombres) {
  for (let i = 0; i < encabezados.length; i++) {
    if (nombres.indexOf(normalizarEncabezado_(encabezados[i])) >= 0) return i;
  }
  return -1;
}

/** Crea una columna canónica al final (encabezado con el estilo del proyecto) y devuelve su índice 0-based. */
function crearColumna_(sh, encabezados, nombreCol) {
  const necesarias = encabezados.length + 1;
  if (sh.getMaxColumns() < necesarias) {
    sh.insertColumnsAfter(sh.getMaxColumns(), necesarias - sh.getMaxColumns());
  }
  sh.getRange(1, necesarias).setValue(nombreCol).setFontWeight('bold').setBackground('#0d6efd').setFontColor('#fff');
  encabezados.push(nombreCol);
  return necesarias - 1;
}

/** ¿Está vacío? (null, undefined o string en blanco). */
function esVacio_(v) {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim() === '';
  return false;
}

/** Normaliza undefined/null a '' para poder escribir por lotes con setValues. */
function salida_(v) {
  return v === undefined || v === null ? '' : v;
}

/** ¿El valor actual ya coincide con el nuevo (sin forzar cambio de tipo)? */
function mismoValor_(actual, nuevo) {
  if (nuevo === '') return esVacio_(actual);
  if (esVacio_(actual)) return false;
  if (typeof nuevo === 'number') return Number(actual) === nuevo;
  return String(actual) === String(nuevo);
}

/** Redondea a 8 decimales para evitar artefactos de coma flotante (idempotente). */
function redondear_(n) {
  if (!isFinite(n)) return NaN;
  return Math.round(n * 1e8) / 1e8;
}

/** Texto limpio de una celda cruda de coordenadas. */
function textoCoord_(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return '';
  if (typeof v === 'number') return isFinite(v) ? String(v) : '';
  return String(v).trim();
}

/**
 * ============================================================================
 * ACTUALIZACIÓN INTEGRAL DE LA BASE DE DATOS (MIGRACIÓN Y SANEAMIENTO)
 * ============================================================================
 * Función pública diseñada para ejecutarse con UN SOLO CLIC desde el editor de
 * Google Apps Script (menú de funciones) o desde la consola administrativa.
 *
 * Características (100% IDEMPOTENTE y SEGURA):
 *  1. LockService garantizado (conLock_ con try/finally).
 *  2. Verifica e inserta cualquier hoja faltante de HEADERS (Config.gs).
 *  3. Compara fila 1 de cada hoja y agrega automáticamente cualquier columna
 *     faltante (ej. telefono_respaldo, contacto_respaldo_nombre, contacto_respaldo_cargo)
 *     al final con estilo canónico (#0d6efd, negrita, texto blanco).
 *  4. Normaliza mayúsculas de encabezados si coinciden con las canónicas.
 *  5. Inmoviliza la fila 1 (setFrozenRows(1)) en todas las hojas.
 *  6. Rellena celdas vacías de 'activo' con 'SI'.
 *  7. Consolida coordenadas duplicadas en 'latitud' y 'longitud' (Clientes, Escuelas, Infraestructura).
 *  8. Limpia descripciones y valores decimales en Actividades.
 *  9. Repara desfases históricos en Tickets (personal_requerido).
 * 10. Invalida todas las cachés de servidor (CacheService) de forma inmediata.
 *
 * @return {Object} Reporte detallado de todas las operaciones realizadas.
 */
function actualizarBaseDeDatos() {
  return conLock_(() => {
    const inicio = new Date();
    Logger.log('============================================================');
    Logger.log('INICIANDO ACTUALIZACIÓN Y SINCRONIZACIÓN DE BASE DE DATOS');
    Logger.log('============================================================');

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const resultado = {
      ok: true,
      fecha: inicio.toISOString(),
      hojasCreadas: [],
      columnasAgregadas: {},
      encabezadosNormalizados: {},
      saneamiento: {
        activoRellenado: 0,
        coordsNormalizadas: 0,
        nombreActividadCopiado: 0,
        valoresNormalizados: 0,
        desfaseTicketsReparado: 0
      },
      duracionSegundos: 0
    };

    const nombresHojas = Object.keys(HEADERS);

    // 1. Verificación e inserción de hojas / columnas
    nombresHojas.forEach(nombreHoja => {
      const columnasCanonicas = HEADERS[nombreHoja] || [];
      let sh = ss.getSheetByName(nombreHoja);

      // Si la hoja no existe, la crea con su esquema completo
      if (!sh) {
        sh = ss.insertSheet(nombreHoja);
        sh.appendRow(columnasCanonicas);
        try { sh.setFrozenRows(1); } catch (e) {}
        sh.getRange(1, 1, 1, columnasCanonicas.length)
          .setFontWeight('bold')
          .setBackground('#0d6efd')
          .setFontColor('#ffffff');
        resultado.hojasCreadas.push(nombreHoja);
        Logger.log('[+] Hoja creada: ' + nombreHoja + ' con ' + columnasCanonicas.length + ' columnas.');
        return;
      }

      // Si la hoja existe, congelar cabecera
      try { sh.setFrozenRows(1); } catch (e) {}

      const ultCol = Math.max(sh.getLastColumn(), 1);
      const rangoCabecera = sh.getRange(1, 1, 1, ultCol);
      const valoresCabecera = rangoCabecera.getValues()[0];

      // Normalizar encabezados con mayúsculas o espacios que coincidan con columnas canónicas
      const cabecerasNormalizadas = [];
      let normalizadosEnHoja = 0;

      for (let c = 0; c < valoresCabecera.length; c++) {
        const raw = String(valoresCabecera[c] || '').trim();
        const norm = raw.toLowerCase();
        cabecerasNormalizadas.push(norm);

        // Si el texto crudo tenía mayúsculas o espacios pero equivale a una columna canónica, corregirlo
        if (raw !== norm && columnasCanonicas.indexOf(norm) >= 0) {
          sh.getRange(1, c + 1).setValue(norm);
          normalizadosEnHoja++;
        }
      }
      if (normalizadosEnHoja > 0) {
        resultado.encabezadosNormalizados[nombreHoja] = normalizadosEnHoja;
        Logger.log('[*] ' + nombreHoja + ': ' + normalizadosEnHoja + ' encabezados normalizados a minúsculas.');
      }

      // Si la hoja es Frecuencias_Nodos, eliminar columna obsoleta 'azimut' si existe
      if (nombreHoja === 'Frecuencias_Nodos') {
        const idxAz = cabecerasNormalizadas.indexOf('azimut');
        if (idxAz >= 0) {
          sh.deleteColumn(idxAz + 1);
          cabecerasNormalizadas.splice(idxAz, 1);
          Logger.log('[*] Frecuencias_Nodos: Columna obsoleta azimut eliminada correctamente.');
        }
      }

      // Identificar columnas faltantes
      const faltantes = columnasCanonicas.filter(col => cabecerasNormalizadas.indexOf(col.toLowerCase()) === -1);

      if (faltantes.length > 0) {
        const totalNecesario = ultCol + faltantes.length;
        if (sh.getMaxColumns() < totalNecesario) {
          sh.insertColumnsAfter(sh.getMaxColumns(), totalNecesario - sh.getMaxColumns());
        }
        const rngNuevas = sh.getRange(1, ultCol + 1, 1, faltantes.length);
        rngNuevas.setValues([faltantes])
          .setFontWeight('bold')
          .setBackground('#0d6efd')
          .setFontColor('#ffffff');

        resultado.columnasAgregadas[nombreHoja] = faltantes;
        Logger.log('[+] ' + nombreHoja + ': agregadas ' + faltantes.length + ' columnas faltantes: ' + faltantes.join(', '));
      } else {
        Logger.log('[OK] ' + nombreHoja + ': estructura de columnas completa (' + ultCol + ' cols).');
      }
    });

    // 2. Ejecutar saneamiento de datos sobre el contenido
    nombresHojas.forEach(nombreHoja => {
      const sh = ss.getSheetByName(nombreHoja);
      if (!sh) return;
      const ultFila = sh.getLastRow();
      const ultCol = sh.getLastColumn();
      if (ultFila < 2 || ultCol < 1) return;

      const encabezados = sh.getRange(1, 1, 1, ultCol).getValues()[0];
      const cuerpo = sh.getRange(2, 1, ultFila - 1, ultCol).getValues();

      // a) Rellenar activo vacío con 'SI'
      const nActivo = rellenarActivo_(sh, encabezados, cuerpo);
      resultado.saneamiento.activoRellenado += nActivo;

      // b) Consolidar coordenadas canónicas (Clientes, Escuelas, Infraestructura)
      if (HOJAS_COORDS_.indexOf(nombreHoja) >= 0) {
        const nCoords = saneamientoCoords_(sh, encabezados, cuerpo);
        resultado.saneamiento.coordsNormalizadas += nCoords;
      }

      // c) Corregir Actividades
      if (nombreHoja === 'Actividades') {
        const nNom = copiarDescripcionEnNombre_(sh, encabezados, cuerpo);
        resultado.saneamiento.nombreActividadCopiado += nNom;
        const nVal = normalizarValorActividad_(sh, encabezados, cuerpo);
        resultado.saneamiento.valoresNormalizados += nVal;
      }
    });

    // d) Reparar desfase en Tickets si existiera
    try {
      resultado.saneamiento.desfaseTicketsReparado = repararDesfaseTickets_interno_(ss);
      resultado.saneamiento.puntosTicketsSincronizados = sincronizarPuntosTickets_interno_(ss);
    } catch (e) {
      Logger.log('[-] Aviso reparando Tickets: ' + e.message);
    }

    // 3. Invalidar todas las cachés
    try {
      if (typeof invalidarCacheEntidad_ === 'function') {
        nombresHojas.forEach(ent => invalidarCacheEntidad_(ent));
      }
      CacheService.getScriptCache().removeAll([
        'prog_default',
        'puntajes_tecnicos',
        'mapa_zonas_entidades',
        'mapa_telefonos_entidades',
        'mapa_telefonos_entidades_v2',
        'flota_schema_ok_v1',
        'usr_activos_v1'
      ]);
      if (typeof invalidarCacheFlota_ === 'function') {
        invalidarCacheFlota_();
      }
      Logger.log('[OK] Cachés de servidor invalidadas.');
    } catch (e) {
      Logger.log('[-] Aviso invalidando cachés: ' + e.message);
    }

    const duracion = ((new Date() - inicio) / 1000).toFixed(2);
    resultado.duracionSegundos = Number(duracion);

    Logger.log('============================================================');
    Logger.log('ACTUALIZACIÓN COMPLETADA CON ÉXITO EN ' + duracion + ' s');
    Logger.log('Resumen: ' + JSON.stringify(resultado));
    Logger.log('============================================================');

    return resultado;
  });
}

/**
 * Migración Segura e Idempotente: Elimina la columna obsoleta 'azimut' de Frecuencias_Nodos.
 * Preserva intacta la columna 'referencia_equipo'.
 */
function migrarEliminarColumnaAzimutFrecuencias() {
  return conLock_(() => {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sh = ss.getSheetByName('Frecuencias_Nodos');
    if (!sh) return { ok: false, error: 'No se encontró la hoja Frecuencias_Nodos' };
    const ultCol = sh.getLastColumn();
    if (ultCol < 1) return { ok: true, mensaje: 'Hoja vacía' };
    const encabezados = sh.getRange(1, 1, 1, ultCol).getValues()[0];
    const idxAzimut = encabezados.findIndex(h => String(h || '').trim().toLowerCase() === 'azimut');
    if (idxAzimut >= 0) {
      const colNum = idxAzimut + 1;
      sh.deleteColumn(colNum);
      limpiarMemRowsCache_('Frecuencias_Nodos');
      invalidarCacheEntidad_('Frecuencias_Nodos');
      try { CacheService.getScriptCache().remove('rf_resumen_nodos_v1'); } catch (_) {}
      Logger.log('[*] Columna azimut eliminada exitosamente en posición ' + colNum);
      return { ok: true, eliminado: true, columna: colNum, mensaje: 'Columna azimut eliminada correctamente.' };
    }
    return { ok: true, eliminado: false, mensaje: 'La columna azimut ya no existe en la hoja Frecuencias_Nodos.' };
  });
}

/* --- SOURCE: Migraciones_Datos.gs --- */
/**
 * Migraciones_Datos.gs — Saneamiento y corrección de datos en hojas canónicas.
 * Controla limpieza de coordenadas, normalización de valores y sincronización de puntos.
 */

const HOJAS_COORDS_ = ['Clientes', 'Escuelas', 'Infraestructura'];

function saneamientoDatos() {
  permitir_(['ADMIN']);
  return actualizarBaseDeDatos();
}


/* ------------------------------------------------------------------ *
 * 1) ACTIVO
 * ------------------------------------------------------------------ */

/** Escribe 'SI' únicamente en las celdas vacías de la columna `activo`. */
function rellenarActivo_(sh, encabezados, cuerpo) {
  const col = buscarColumna_(encabezados, ['activo']);
  if (col < 0 || !cuerpo.length) return 0;
  let n = 0;
  const columna = cuerpo.map(f => {
    const v = f[col];
    if (esVacio_(v)) {
      n++;
      return 'SI';
    }
    return salida_(v);
  });
  if (n > 0) sh.getRange(2, col + 1, cuerpo.length, 1).setValues(columna.map(v => [v]));
  return n;
}

/* ------------------------------------------------------------------ *
 * 2) COORDENADAS
 * ------------------------------------------------------------------ */

/**
 * Consolida todas las columnas de coordenadas en `latitud` / `longitud`.
 * - Detecta encabezados con trim+lower: latitud, lat / longitud, lon, lng.
 * - La primera columna exacta (`latitud`/`longitud`) es la canónica; si no existe se crea al final.
 * - Las demás (ej. 'Latitud', 'Longitud', 'lat', 'lng') son fuentes de lectura; NO se borran.
 * - Combina el mejor valor disponible por fila, probando primero las duplicadas con datos.
 * @return {number} celdas modificadas.
 */
function saneamientoCoords_(sh, encabezados, cuerpo) {
  if (!cuerpo.length) return 0;

  const claves = encabezados.map(normalizarEncabezado_);
  // La columna canónica es exactamente `latitud`/`longitud`; el resto (lat, lon, lng,
  // 'Latitud', 'Longitud'…) se usan solo como fuente de lectura.
  let colLat = claves.indexOf('latitud');
  let colLon = claves.indexOf('longitud');

  const dupLat = [];
  const dupLon = [];
  claves.forEach((k, i) => {
    if (k === 'latitud' || k === 'lat') {
      if (i !== colLat) dupLat.push(i);
    } else if (k === 'longitud' || k === 'lon' || k === 'lng') {
      if (i !== colLon) dupLon.push(i);
    }
  });

  // Si la columna canónica no existe, se crea al final (sin borrar nada).
  if (colLat < 0) colLat = crearColumna_(sh, encabezados, 'latitud');
  if (colLon < 0) colLon = crearColumna_(sh, encabezados, 'longitud');

  // Orden de preferencia: duplicadas con datos primero, canónicas al final.
  const pares = [];
  dupLat.forEach(a => dupLon.forEach(b => pares.push([a, b])));
  dupLat.forEach(a => pares.push([a, colLon]));
  dupLon.forEach(b => pares.push([colLat, b]));
  pares.push([colLat, colLon]);

  const colLatOut = [];
  const colLonOut = [];
  let cambiosLat = 0;
  let cambiosLon = 0;

  cuerpo.forEach(f => {
    let mejor = null;
    for (let p = 0; p < pares.length && !mejor; p++) {
      mejor = parsearCoords_(f[pares[p][0]], f[pares[p][1]]);
    }
    const latNuevo = mejor ? mejor.lat : '';
    const lonNuevo = mejor ? mejor.lon : '';

    const latIgual = mismoValor_(f[colLat], latNuevo);
    const lonIgual = mismoValor_(f[colLon], lonNuevo);
    colLatOut.push(latIgual ? salida_(f[colLat]) : latNuevo);
    colLonOut.push(lonIgual ? salida_(f[colLon]) : lonNuevo);
    if (!latIgual) cambiosLat++;
    if (!lonIgual) cambiosLon++;
  });

  if (cambiosLat > 0) sh.getRange(2, colLat + 1, cuerpo.length, 1).setValues(colLatOut.map(v => [v]));
  if (cambiosLon > 0) sh.getRange(2, colLon + 1, cuerpo.length, 1).setValues(colLonOut.map(v => [v]));
  return cambiosLat + cambiosLon;
}

/**
 * Normaliza un par de celdas crudas a { lat, lon }.
 * Reglas:
 *  a) Formato DMS (7°21'56.58"N 72°59'1.74"W) en cualquiera de las dos celdas.
 *  b) Una celda con DOS números (separados por coma, espacio, ';' o '°'): el primero es
 *     latitud y el segundo longitud.
 *  c) Un número por celda (acepta coma o punto decimal, letras N/S/E/W y '°').
 *  d) Valida rangos (lat ∈ [-90,90], lon ∈ [-180,180]), descarta basura (teléfonos,
 *     enteros de 3 dígitos, ceros) e invierte la longitud si parece Colombia.
 * @return {{lat:number,lon:number}|null} null si no hay par válido.
 */
function parsearCoords_(latRaw, lonRaw) {
  const a = textoCoord_(latRaw);
  const b = textoCoord_(lonRaw);

  // a) DMS (undefined = "no es DMS"; null = "es DMS pero no validó")
  const dmsA = dmsACoordenadas_(a);
  if (dmsA) return dmsA;
  const dmsB = dmsACoordenadas_(b);
  if (dmsB) return dmsB;

  const na = dmsA === undefined ? numerosEn_(a) : [];
  const nb = dmsB === undefined ? numerosEn_(b) : [];

  // b) Pares contenidos en UNA sola celda (la celda de latitud primero):
  //    "7.584539, 73.584667", "6,167493 , -73,449348", "6.945575-72.779550", "6°, 6.035556".
  const candidatos = [];
  if (dmsA === undefined) paresDeCelda_(a, na).forEach(p => candidatos.push(p));
  if (dmsB === undefined) paresDeCelda_(b, nb).forEach(p => candidatos.push(p));
  for (let i = 0; i < candidatos.length; i++) {
    const r = validarPar_(candidatos[i][0], candidatos[i][1]);
    if (r) return r;
  }

  // c) Un número en cada celda (acepta coma o punto decimal, N/S/E/W y '°').
  if (na.length === 1 && nb.length === 1) return validarPar_(na[0], nb[0]);
  return null;
}

/**
 * Candidatos de par (lat, lon) extraídos de UNA celda, en orden de preferencia:
 * 1) dos números clásicos, 2) dos números con coma decimal, 3) los dos primeros números.
 */
function paresDeCelda_(txt, na) {
  const lista = [];
  if (na.length === 2) lista.push(na);
  const dec = parDecimalComa_(txt);
  if (dec) lista.push(dec);
  if (na.length > 2) lista.push(na.slice(0, 2));
  return lista;
}

/** Interpreta la celda COMPLETA como dos números (acepta coma o punto decimal, '°', ';' y espacios). */
function parDecimalComa_(txt) {
  if (!txt) return null;
  const m = String(txt).match(/^\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s°]+\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s°]*\s*$/);
  if (!m) return null;
  const a = numeroToken_(m[1]);
  const b = numeroToken_(m[2]);
  if (!a || !b) return null;
  return [a, b];
}

/** Convierte el par de tokens ya extraídos en coordenadas válidas (o null). */
function validarPar_(tokA, tokB) {
  const lat = redondear_(aplicarHemisferio_(tokA, true));
  let lon = redondear_(aplicarHemisferio_(tokB, false));
  if (!isFinite(lat) || !isFinite(lon)) return null;
  if (esBasura_(lat) || esBasura_(lon)) return null;   // teléfonos, enteros de 3 dígitos
  if (lat === 0 || lon === 0) return null;             // 0/0 y ceros sueltos
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  if (lon > 0 && lat >= -5 && lat <= 13) lon = -lon;    // Colombia: longitud oeste
  if (Math.abs(lon) > 180) return null;
  return { lat: lat, lon: lon };
}

/** ¿Es un número claramente basura (código telefónico, entero de 3 dígitos)? */
function esBasura_(n) {
  if (!isFinite(n)) return true;
  const abs = Math.abs(n);
  if (abs >= 1000) return true;                                    // 3.1E9, 3138686870…
  if (Number.isInteger(n) && abs >= 100) return true;              // 147, 585, 811…
  return false;
}

/**
 * Detecta formato DMS en el texto.
 * @return {{lat:number,lon:number}|undefined|null} par, undefined si no es DMS, null si no validó.
 */
function dmsACoordenadas_(txt) {
  if (!txt || txt.indexOf('°') < 0) return undefined;
  const re = /(\d{1,3})\s*[°\s]\s*(\d{1,2})\s*['′]\s*(\d+(?:\.\d+)?)\s*["″]?\s*([NSEW])?/gi;
  const partes = [];
  let m = re.exec(txt);
  while (m !== null) {
    partes.push(m);
    m = re.exec(txt);
  }
  if (partes.length < 2) return undefined;   // "6.553632°-73.130598°" no es DMS
  const a = partes[0];
  const b = partes[1];
  const lat = Number(a[1]) + Number(a[2]) / 60 + Number(a[3]) / 3600;
  const lon = Number(b[1]) + Number(b[2]) / 60 + Number(b[3]) / 3600;
  return validarPar_({ n: lat, letra: (a[4] || '').toUpperCase() }, { n: lon, letra: (b[4] || '').toUpperCase() });
}

/** Extrae todos los números de un texto como [{n, letra}] (letra = hemisferio N/S/E/W). */
function numerosEn_(txt) {
  if (!txt) return [];
  // "6.945575-72.779550": guion que separa dos números (el signo negativo real va tras
  // coma/espacio/_inicio, por lo que no se toca).
  const normalizado = String(txt).replace(/(\d)-(?=\d)/g, '$1 -');
  const tokens = normalizado.split(/[\s;,'°"″′]+/);
  const salida = [];
  tokens.forEach(t => {
    const v = numeroToken_(t);
    if (v) salida.push(v);
  });
  return salida;
}

/** Convierte un token ("6.553632", "-73.1", "56.58N", "6.448361.") en {n, letra} o null. */
function numeroToken_(tok) {
  let t = String(tok == null ? '' : tok).trim();
  if (!t) return null;
  t = t.replace(/^[(["'«\[]+/, '').replace(/[)"'»\]]+$/, '');
  let letra = '';
  const conLetra = t.match(/^([NSEW])(-?\d[\d.,]*)$/i) || t.match(/^(-?\d[\d.,]*)([NSEW])$/i);
  if (conLetra) {
    if (/^[nsew]$/i.test(conLetra[1])) {
      letra = conLetra[1].toUpperCase();
      t = conLetra[2];
    } else {
      letra = conLetra[2].toUpperCase();
      t = conLetra[1];
    }
  }
  t = t.replace(/[.,]+$/, '');                       // "6.448361." → "6.448361"
  if (/^-?\d+,\d+$/.test(t)) t = t.replace(',', '.'); // coma decimal
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  if (!isFinite(n)) return null;
  return { n: n, letra: letra };
}

/** Aplica el hemisferio (N/S para latitud, E/W para longitud). */
function aplicarHemisferio_(tok, esLat) {
  if (!tok || !isFinite(tok.n)) return NaN;
  const l = tok.letra;
  if (!l) return tok.n;
  if (esLat) {
    if (l === 'S') return -Math.abs(tok.n);
    if (l === 'N') return Math.abs(tok.n);
    return tok.n;
  }
  if (l === 'W') return -Math.abs(tok.n);
  if (l === 'E') return Math.abs(tok.n);
  return tok.n;
}

/* ------------------------------------------------------------------ *
 * 3) ACTIVIDADES
 * ------------------------------------------------------------------ */

/** Copia `descripcion` en `nombre_actividad` cuando este último está vacío. */
function copiarDescripcionEnNombre_(sh, encabezados, cuerpo) {
  const colNombre = buscarColumna_(encabezados, ['nombre_actividad']);
  const colDesc = buscarColumna_(encabezados, ['descripcion']);
  if (colNombre < 0 || colDesc < 0 || !cuerpo.length) return 0;
  let n = 0;
  const columna = cuerpo.map(f => {
    const nombre = f[colNombre];
    const desc = f[colDesc];
    if (esVacio_(nombre) && !esVacio_(desc)) {
      n++;
      return salida_(desc);
    }
    return salida_(nombre);
  });
  if (n > 0) sh.getRange(2, colNombre + 1, cuerpo.length, 1).setValues(columna.map(v => [v]));
  return n;
}

/** Convierte valores de texto con coma decimal ("0,5") en números (0.5). */
function normalizarValorActividad_(sh, encabezados, cuerpo) {
  const col = buscarColumna_(encabezados, ['valor']);
  if (col < 0 || !cuerpo.length) return 0;
  let n = 0;
  const columna = cuerpo.map(f => {
    const v = f[col];
    if (typeof v === 'string') {
      const t = v.trim();
      if (/^-?\d+,\d+$/.test(t)) {
        const num = Number(t.replace(',', '.'));
        if (isFinite(num)) {
          n++;
          return num;
        }
      }
    }
    return salida_(v);
  });
  if (n > 0) sh.getRange(2, col + 1, cuerpo.length, 1).setValues(columna.map(v => [v]));
  return n;
}

/**
 * Pobla `tipo_entidad` en la hoja Actividades a partir de `actividad_id`.
 *
 * Reglas:
 *  - Idempotente y no destructivo: SOLO escribe en celdas VACÍAS de `tipo_entidad`;
 *    nunca sobrescribe un valor existente y no borra filas ni columnas.
 *  - Si la columna `tipo_entidad` no existe, la crea al final con `crearColumna_`
 *    (mismo estilo bold/azul del resto de encabezados).
 *  - Localiza las columnas por encabezado normalizado (trim + minúsculas), no por posición.
 *  - Escribe por lotes: una sola llamada a setValues sobre toda la columna.
 *  - Solo toca la hoja Actividades (no Tickets ni Asignaciones).
 *
 * Mapa por actividad_id (comparado como String con trim):
 *   ESCUELA → 5698, 5738, 5793, 5807, 5839
 *   INFRAESTRUCTURA → 5711, 5760, 5799, 5832, 5864, 5870
 *   CLIENTE → 5720, 5729, 5743, 5750, 5757, 5766, 5772, 5781, 5786, 5813, 5819, 5825, 5846, 5852, 5857
 *   Cualquier otro ID (incl. 5873 y actividades nuevas) → 'TODAS'.
 *
 * @return {{ok:true,cambios:{tipoEntidadAsignado:number}}|{ok:false,error:string}}
 */
function poblarTipoEntidadActividades() {
  permitir_(['ADMIN']);
  return conLock_(() => {
    try {
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      const sh = ss.getSheetByName('Actividades');
      if (!sh) return { ok: false, error: 'No se encontró la hoja Actividades.' };

      const MAPA_TIPO_ACTIVIDAD = {
        ESCUELA: ['5698', '5738', '5793', '5807', '5839'],
        INFRAESTRUCTURA: ['5711', '5760', '5799', '5832', '5864', '5870'],
        CLIENTE: ['5720', '5729', '5743', '5750', '5757', '5766', '5772', '5781', '5786', '5813', '5819', '5825', '5846', '5852', '5857']
      };
      // Índice inverso id → tipo (default 'TODAS' para cualquier otro ID).
      const TIPO_POR_ID_ = {};
      Object.keys(MAPA_TIPO_ACTIVIDAD).forEach(tipo => {
        MAPA_TIPO_ACTIVIDAD[tipo].forEach(id => { TIPO_POR_ID_[id] = tipo; });
      });

      // Índices de columna por encabezado normalizado (no se asume orden).
      let encabezados = sh.getLastColumn() > 0
        ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
        : [];
      const colId = buscarColumna_(encabezados, ['actividad_id']);
      if (colId < 0) return { ok: false, error: 'No existe la columna actividad_id en Actividades.' };
      let colTipo = buscarColumna_(encabezados, ['tipo_entidad']);
      if (colTipo < 0) colTipo = crearColumna_(sh, encabezados, 'tipo_entidad');

      const ultimaFila = sh.getLastRow();
      if (ultimaFila < 2) return { ok: true, cambios: { tipoEntidadAsignado: 0 } };

      const cuerpo = sh.getRange(2, 1, ultimaFila - 1, encabezados.length).getValues();

      let n = 0;
      const columna = cuerpo.map(f => {
        const actual = f[colTipo];
        if (!esVacio_(actual)) return salida_(actual);   // jamás sobrescribe lo existente
        const id = String(f[colId] === null || f[colId] === undefined ? '' : f[colId]).trim();
        if (!id) return salida_(actual);                 // fila sin id: se deja vacía
        n++;
        // Coincidencia directa; si falla, fallback: extraer los dígitos del id (ej. 'ACT-5698' → '5698').
        let tipo = TIPO_POR_ID_[id];
        if (!tipo) {
          const m = id.match(/\d+/);
          if (m) tipo = TIPO_POR_ID_[m[0]];
        }
        return tipo || 'TODAS';
      });

      // Escritura única por lote (solo si hay cambios).
      if (n > 0) sh.getRange(2, colTipo + 1, cuerpo.length, 1).setValues(columna.map(v => [v]));
      return { ok: true, cambios: { tipoEntidadAsignado: n } };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
}

/**
/**
 * Sincroniza y hereda los puntos de la actividad (valor) a la columna puntos_otorgados
 * en la hoja Tickets para todos los tickets donde esté en 0 o vacío (excepto tickets internos).
 */
function sincronizarPuntosTickets() {
  permitir_(['ADMIN']);
  return conLock_(() => {
    return sincronizarPuntosTickets_interno_(ss_());
  });
}

function sincronizarPuntosTickets_interno_(ss) {
  const sh = ss.getSheetByName('Tickets');
  if (!sh) return 0;
  const ult = sh.getLastRow();
  const ultCol = sh.getLastColumn();
  if (ult < 2 || ultCol < 1) return 0;

  const encabezados = sh.getRange(1, 1, 1, ultCol).getValues()[0];
  const colPuntos = buscarColumna_(encabezados, ['puntos_otorgados']);
  const colActId = buscarColumna_(encabezados, ['actividad_id']);
  const colActNom = buscarColumna_(encabezados, ['actividad_nombre']);
  const colTipo = buscarColumna_(encabezados, ['tipo_ticket']);
  if (colPuntos < 0 || (colActId < 0 && colActNom < 0)) return 0;

  const actividades = rows_('Actividades');
  const norm = v => String(v == null ? '' : v).trim().toLowerCase();
  const mapaAct = {};
  actividades.forEach(a => {
    if (a.actividad_id) mapaAct['id_' + norm(a.actividad_id)] = Number(a.valor || 0);
    if (a.nombre_actividad) mapaAct['nom_' + norm(a.nombre_actividad)] = Number(a.valor || 0);
  });

  const rango = sh.getRange(2, 1, ult - 1, ultCol);
  const valores = rango.getValues();
  let actualizados = 0;

  for (let i = 0; i < valores.length; i++) {
    const f = valores[i];
    const tipo = String(colTipo >= 0 ? f[colTipo] : '').toUpperCase().trim();
    if (tipo === 'INTERNO') continue;
    const pts = Number(f[colPuntos] || 0);
    if (pts === 0) {
      const actId = colActId >= 0 ? norm(f[colActId]) : '';
      const actNom = colActNom >= 0 ? norm(f[colActNom]) : '';
      const valor = mapaAct['id_' + actId] !== undefined ? mapaAct['id_' + actId] : mapaAct['nom_' + actNom];
      if (valor !== undefined && valor > 0) {
        f[colPuntos] = valor;
        actualizados++;
      }
    }
  }
  if (actualizados > 0) {
    rango.setValues(valores);
  }
  return actualizados;
}

/**
 * Obtiene el conteo actual de filas y columnas de todas las hojas de la hoja de cálculo.
 */
function obtenerConteoHojasActual() {
  permitir_(['ADMIN']);
  const ss = ss_();
  const hojas = ss.getSheets();
  const res = {};
  hojas.forEach(sh => {
    res[sh.getName()] = {
      filas: sh.getLastRow(),
      columnas: sh.getLastColumn()
    };
  });
  return res;
}

/**
 * Sincroniza un lote de filas saneadas hacia la hoja correspondiente en Google Sheets.
 * Protege contra sobreescritura accidental de hojas operativas vivas.
 */
function sincronizarCatalogoSaneado(nombreHoja, filas, reemplazar) {
  permitir_(['ADMIN']);
  return conLock_(() => {
    const permitidas = ['Clientes', 'Escuelas', 'Infraestructura', 'Materiales', 'Actividades', 'Tecnicos', 'Frecuencias_Nodos', 'Usuarios'];
    if (!permitidas.includes(nombreHoja)) {
      throw new Error('Hoja no permitida para sincronización directa: ' + nombreHoja);
    }
    if (!filas || !Array.isArray(filas) || !filas.length) {
      return { ok: false, mensaje: 'Sin filas para sincronizar' };
    }
    const ss = ss_();
    let sh = ss.getSheetByName(nombreHoja);
    if (!sh) {
      sh = ss.insertSheet(nombreHoja);
    }

    if (reemplazar) {
      sh.clearContents();
    }

    const startRow = reemplazar ? 1 : sh.getLastRow() + 1;
    const numRows = filas.length;
    const numCols = filas[0].length;

    sh.getRange(startRow, 1, numRows, numCols).setValues(filas);

    if (reemplazar) {
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, numCols).setFontWeight('bold');
    }

    try {
      if (typeof limpiarMemRowsCache_ === 'function') {
        limpiarMemRowsCache_(nombreHoja);
      }
      if (typeof invalidarCacheEntidad_ === 'function') {
        invalidarCacheEntidad_(nombreHoja);
      }
    } catch (_) {}

    return {
      ok: true,
      hoja: nombreHoja,
      filasInsertadas: numRows,
      totalFilas: sh.getLastRow()
    };
  });
}

/* ------------------------------------------------------------------ *
 * 6) REINICIO CONTROLADO DE HISTORIAL DE TICKETS A 0 (OPCIONES A + B)
 * ------------------------------------------------------------------ */

const HOJAS_RESET_TICKETS_ = [
  'Tickets',
  'Asignaciones',
  'Registro_Cambios',
  'Auditoria',
  'Notificaciones_Log',
  'Tickets_Historico',
  'Asignaciones_Historico',
  'Registro_Cambios_Historico'
];

/**
 * Ejecuta el respaldo completo previo, limpieza de hojas operativas/históricas de tickets
 * (conservando fila 1 de encabezados y dejando 100% intactos los catálogos maestros y Flota)
 * y envío a la Papelera de Drive del contenido de `Evidencias_Tickets`.
 */
function ejecutarResetHistorialTicketsCero_() {
  return conLock_(() => {
    const tz = Session.getScriptTimeZone() || 'America/Bogota';
    const ts = Utilities.formatDate(new Date(), tz, 'yyyyMMdd_HHmmss');
    const backupNombre = 'BACKUP_PRE_RESET_TICKETS_' + ts;

    // 1. Respaldo obligatorio previo; si falla, se aborta sin borrar ningún dato.
    const archivoOriginal = DriveApp.getFileById(SPREADSHEET_ID);
    const copiaBackup = archivoOriginal.makeCopy(backupNombre);
    const backupId = copiaBackup.getId();
    const backupUrl = copiaBackup.getUrl();
    if (!backupId || !backupUrl) {
      throw Error('No se pudo confirmar la creación del respaldo previo en Google Drive. Operación abortada.');
    }

    // 2. Limpieza selectiva únicamente de hojas operativas/históricas de tickets (filas 2..N).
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
        if (lastRow > 2) {
          try {
            sh.deleteRows(3, lastRow - 2);
          } catch (_) {
            // Si la hoja tiene filas congeladas o restricciones de grilla, clearContent ya dejó el rango vacío.
          }
        }
        totalFilasEliminadas += filas;
        detalleHojas.push({ hoja: nombreHoja, filasEliminadas: filas });
      } else {
        detalleHojas.push({ hoja: nombreHoja, filasEliminadas: 0 });
      }
    });

    SpreadsheetApp.flush();

    // 3. Envío a Papelera de Google Drive del contenido de Evidencias_Tickets (conservando la carpeta raíz).
    let driveArchivosPapelera = 0;
    let driveCarpetasPapelera = 0;
    const driveErrores = [];

    try {
      const itRaiz = DriveApp.getRootFolder().getFoldersByName(ROOT_EVIDENCIAS);
      while (itRaiz.hasNext()) {
        const carpetaRaiz = itRaiz.next();
        const itArchivos = carpetaRaiz.getFiles();
        while (itArchivos.hasNext()) {
          const archivo = itArchivos.next();
          try {
            archivo.setTrashed(true);
            driveArchivosPapelera++;
          } catch (errArc) {
            driveErrores.push(archivo.getName() + ': ' + errArc.message);
          }
        }
        const itSub = carpetaRaiz.getFolders();
        while (itSub.hasNext()) {
          const sub = itSub.next();
          try {
            sub.setTrashed(true);
            driveCarpetasPapelera++;
          } catch (errSub) {
            driveErrores.push(sub.getName() + ': ' + errSub.message);
          }
        }
      }
    } catch (errDrive) {
      driveErrores.push(ROOT_EVIDENCIAS + ': ' + errDrive.message);
    }

    // 4. Invalidación completa de cachés en servidor.
    if (typeof limpiarMemRowsCache_ === 'function') {
      limpiarMemRowsCache_(null, false);
    }
    if (typeof invalidarCacheProgramacion_ === 'function') {
      invalidarCacheProgramacion_();
    }
    if (typeof invalidarPuntajesTecnicos_ === 'function') {
      invalidarPuntajesTecnicos_();
    }
    try {
      const cache = CacheService.getScriptCache();
      cache.remove('puntajes_tecnicos');
      cache.remove('version_estado');
    } catch (_) {}

    return {
      ok: true,
      backupNombre: backupNombre,
      backupId: backupId,
      backupUrl: backupUrl,
      totalFilasEliminadas: totalFilasEliminadas,
      detalleHojas: detalleHojas,
      driveArchivosPapelera: driveArchivosPapelera,
      driveCarpetasPapelera: driveCarpetasPapelera,
      driveErrores: driveErrores,
      fecha: new Date().toISOString()
    };
  });
}

/**
 * Opción A: Función ejecutable directamente desde el editor de Google Apps Script.
 */
function reiniciarHistorialTicketsCero() {
  const res = ejecutarResetHistorialTicketsCero_();
  Logger.log(
    'Reinicio de tickets a 0 completado. Filas eliminadas: ' + res.totalFilasEliminadas +
    ' | Drive archivos a papelera: ' + res.driveArchivosPapelera +
    ' | Drive subcarpetas a papelera: ' + res.driveCarpetasPapelera +
    ' | Backup URL: ' + res.backupUrl
  );
  return res;
}

/**
 * Opción B: Endpoint API web exclusivo para ADMIN real con doble confirmación explícita.
 */
function reiniciarHistorialTicketsCeroApi(confirmacion) {
  const u = permitir_(['ADMIN']);
  if (u && u.rolReal && u.rolReal !== 'ADMIN') {
    throw Error('Solo un Administrador real puede ejecutar el reinicio.');
  }
  if (String(confirmacion || '').trim().toUpperCase() !== 'REINICIAR') {
    throw Error('Confirmación inválida. Debe escribir exactamente REINICIAR.');
  }
  return ejecutarResetHistorialTicketsCero_();
}

/* --- SOURCE: Migraciones_PoblacionFrecuencias.gs --- */
/**
 * Migraciones_PoblacionFrecuencias.gs — Repoblación de Radiofrecuencias Oficiales
 * Extraídas y homologadas directamente desde FRECUENCIA OCATICS.xlsx (19 nodos oficiales).
 */

const FILAS_FRECUENCIAS_EXCEL_ORIGINAL_ = [["frecuencia_id", "nodo_nombre", "ap_nombre", "canal_mhz", "frecuencia_mhz", "min_mhz", "max_mhz", "referencia_equipo", "estado", "activo", "actualizado_por", "fecha_actualizacion"], ["FRQ-0001", "NODO TORRE BUENOS AIRES", "AP CUCHAROS", 20.0, 5315.0, 5305.0, 5325.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0002", "NODO TORRE BUENOS AIRES", "AP CLIENTES CURITI", 20.0, 5280.0, 5270.0, 5290.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0003", "NODO TORRE BUENOS AIRES", "AP GUAYACAN", 20.0, 5555.0, 5545.0, 5565.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0004", "NODO TORRE CURITI", "PUENTE TIERRA", 40.0, 5170.0, 5150.0, 5190.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0005", "NODO TORRE CURITI", "VERSALLES", 20.0, 5065.0, 5055.0, 5075.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0006", "NODO TORRE CURITI", "ARBOL SOLO", 40.0, 5415.0, 5395.0, 5435.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0007", "NODO TORRE CURITI", "PALMAR", 40.0, 5865.0, 5845.0, 5885.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0008", "NODO TORRE CURITI", "EL COMUN", 20.0, 5380.0, 5370.0, 5390.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0009", "NODO TORRE CURITI", "SAN SEBASTIAN", 40.0, 4810.0, 4790.0, 4830.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0010", "NODO TORRE CURITI", "PTP VILLANUEVA", 20.0, 6095.0, 6085.0, 6105.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0011", "NODO TORRE CURITI", "SAN FRANCISCO", 40.0, 5960.0, 5940.0, 5980.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0012", "SALTO VILLANUEVA", "AP PUEBLO NUEVO", 40.0, 5385.0, 5365.0, 5405.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0013", "SALTO VILLANUEVA", "AP CHAPALA", 40.0, 5435.0, 5415.0, 5455.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0014", "SALTO VILLANUEVA", "AP LAS JOYAS", 40.0, 5760.0, 5740.0, 5780.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0015", "SALTO VILLANUEVA", "PTP CURITI", 80.0, 5835.0, 5795.0, 5875.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0016", "NODO TORRE SAN PEDRO", "PTP CLAVELLINAS", 20.0, 5220.0, 5210.0, 5230.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0017", "NODO TORRE SAN PEDRO", "AP NACAREGUA", 40.0, 5865.0, 5845.0, 5885.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0018", "NODO TORRE SAN PEDRO", "PTP CHIFLAS", 40.0, 5895.0, 5875.0, 5915.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0019", "NODO TORRE SAN PEDRO", "AP BUTAREGUA", 80.0, 6150.0, 6110.0, 6190.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0020", "NODO TORRE SAN PEDRO", "AP FATIMA", 40.0, 5770.0, 5750.0, 5790.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0021", "NODO TORRE SAN PEDRO", "PTP UMPALA", 50.0, 6050.0, 6025.0, 6075.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0022", "NODO TORRE SAN PEDRO", "AP CEBA", 50.0, 6180.0, 6155.0, 6205.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0023", "NODO TORRE SAN PEDRO", "PTP PURNIA", 20.0, 5620.0, 5610.0, 5630.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0024", "NODO TORRE SAN PEDRO", "PTP SANTA CRUZ", 40.0, 5875.0, 5855.0, 5895.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0025", "NODO TORRE SAN PEDRO", "AP LOS TERES", 40.0, 6285.0, 6265.0, 6305.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0026", "NODO TORRE SAN PEDRO", "AP CL VILLANUEVA", 40.0, 5795.0, 5775.0, 5815.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0027", "TORRE TONA", "PALO GORDO AIRFIBER", 50.0, 5420.0, 5395.0, 5445.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0028", "TORRE TONA", "PALONEGRO", 40.0, 5745.0, 5725.0, 5765.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0029", "TORRE TONA", "AGUIRRE", 40.0, 5860.0, 5840.0, 5880.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0030", "TORRE TONA", "NODO NATURA 1", 40.0, 5015.0, 4995.0, 5035.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0031", "TORRE TONA", "NODO NATURA 2", 40.0, 5650.0, 5630.0, 5670.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0032", "TORRE TONA", "LLANO DE ADENTRO TONA", 40.0, 5560.0, 5540.0, 5580.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0033", "TORRE TONA", "AP LLANADAS", 40.0, 6180.0, 6160.0, 6200.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0034", "TORRE TONA", "PURNIA", 40.0, 5305.0, 5285.0, 5325.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0035", "NODO TORRE LEBRIJA", "AP SALTO SANTA CRUZ", 20.0, 5220.0, 5210.0, 5230.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0036", "NODO TORRE LEBRIJA", "AP SAN RAFAEL", 40.0, 5865.0, 5845.0, 5885.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0037", "NODO TORRE LEBRIJA", "AP CUZAMAN", 40.0, 5895.0, 5875.0, 5915.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0038", "NODO TORRE LEBRIJA", "AP TORRE PORTUGAL", 80.0, 6150.0, 6110.0, 6190.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0039", "NODO TORRE LEBRIJA", "AP SALTO SANTO DOMINGO", 40.0, 5770.0, 5750.0, 5790.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0040", "NODO TORRE LEBRIJA", "ST NATURA (F1)", 50.0, 6050.0, 6025.0, 6075.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0041", "NODO TORRE LEBRIJA", "ST NATURA (F2)", 50.0, 6180.0, 6155.0, 6205.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0042", "NODO TORRE LEBRIJA", "AP SAN BENITO", 20.0, 5620.0, 5610.0, 5630.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0043", "NODO TORRE LEBRIJA", "AP PIEDECUESTA", 40.0, 5875.0, 5855.0, 5895.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0044", "NODO TORRE LEBRIJA", "AP TONA", 40.0, 6285.0, 6265.0, 6305.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0045", "NODO TORRE LEBRIJA", "AP NUEVO GIRON", 40.0, 5795.0, 5775.0, 5815.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0046", "NODO TORRE LEBRIJA", "AP PUYANA", 40.0, 5770.0, 5750.0, 5790.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0047", "NODO TORRE LEBRIJA", "AP NICOLAS ALTO", 40.0, 5480.0, 5460.0, 5500.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0048", "NODO TORRE LEBRIJA", "SECTORIAL 2", 40.0, 5165.0, 5145.0, 5185.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0049", "NODO TORRE LEBRIJA", "PTP PURNIA", 40.0, 6360.0, 6340.0, 6380.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0050", "NODO TORRE LEBRIJA", "AP VICTORIA", 40.0, 5705.0, 5685.0, 5725.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0051", "TORRE PORTUGAL", "AP LORENZO", 10.0, 5825.0, 5820.0, 5830.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0052", "TORRE PORTUGAL", "AP BARRO AMARILLO", 80.0, 5605.0, 5565.0, 5645.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0053", "TORRE PORTUGAL", "AP PORTUGAL", 40.0, 5745.0, 5725.0, 5765.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0054", "TORRE PORTUGAL", "AP RIO SUCIO", 20.0, 5430.0, 5420.0, 5440.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0055", "TORRE PORTUGAL", "AP ANGELINOS", 20.0, 5260.0, 5250.0, 5270.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0056", "TORRE PORTUGAL", "AP DIAMANTE", 40.0, 5875.0, 5855.0, 5895.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0057", "TORRE PORTUGAL", "AP AGUIRRE", 20.0, 5555.0, 5545.0, 5565.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0058", "TORRE PORTUGAL", "AP FILO", 20.0, 5735.0, 5725.0, 5745.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0059", "TORRE PORTUGAL", "AP ESMERALDA", 40.0, 5140.0, 5120.0, 5160.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0060", "TORRE PORTUGAL", "TONCAL POZO NUTRIAS", 80.0, 6320.0, 6280.0, 6360.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0061", "TORRE PORTUGAL", "TRONCAL SABANA FREC1", 40.0, 5375.0, 5355.0, 5395.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0062", "TORRE PORTUGAL", "TRONCAL SABANA FREC2", 40.0, 5935.0, 5915.0, 5955.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0063", "TORRE PORTUGAL", "AP ALTAMIRA", 20.0, 5535.0, 5525.0, 5545.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0064", "TORRE PORTUGAL", "TRONCAL SAN VICENTE", 80.0, 6015.0, 5975.0, 6055.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0065", "TORRE PORTUGAL", "AP CUESTA RICA", 40.0, 5015.0, 4995.0, 5035.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0066", "TORRE PORTUGAL", "TRONCAL LEBRIJA", 80.0, 6150.0, 6110.0, 6190.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0067", "TORRE POZO NUTRIAS", "PTP PORTUGAL", 80.0, 6320.0, 6280.0, 6360.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0068", "TORRE POZO NUTRIAS", "AP REBOTE LA LIZAMA", 40.0, 5425.0, 5405.0, 5445.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0069", "TORRE POZO NUTRIAS", "AP RAFAEL DE PAYOA", 80.0, 5225.0, 5185.0, 5265.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0070", "TORRE POZO NUTRIAS", "AP NUESTRA SENORA DE LA CON", 40.0, 5150.0, 5130.0, 5170.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0071", "TORRE POZO NUTRIAS", "AP GOLONDRINAS", 20.0, 5315.0, 5305.0, 5325.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0072", "TORRE POZO NUTRIAS", "AP MARGARITAS", 20.0, 5690.0, 5680.0, 5700.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0073", "TORRE POZO NUTRIAS", "AP SEC 1", 40.0, 5870.0, 5850.0, 5890.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0074", "TORRE POZO NUTRIAS", "CHAPARRAL", 40.0, 6025.0, 6005.0, 6045.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0075", "TORRE POZO NUTRIAS", "AP LA ESTRELLA", 10.0, 5805.0, 5800.0, 5810.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0076", "TORRE POZO NUTRIAS", "AP KM32", 20.0, 5465.0, 5455.0, 5475.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0077", "TORRE POZO NUTRIAS", "AP TEMPESTUOSA", 20.0, 5825.0, 5815.0, 5835.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0078", "TORRE POZO NUTRIAS", "AP AGUAMIELUDA", 20.0, 5620.0, 5610.0, 5630.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0079", "TORRE POZO NUTRIAS", "AP  REBOTE LA FLOR", 40.0, 5110.0, 5090.0, 5130.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0080", "TORRE POZO NUTRIAS", "PTP BARRANCA", 80.0, 5950.0, 5910.0, 5990.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0081", "TORRE POZO NUTRIAS", "AP ALTO GRANDE", 40.0, 5520.0, 5500.0, 5540.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0082", "TORRE SAN VICENTE", "AP MERIDA DE CARPINTEROS", 20.0, 5245.0, 5235.0, 5255.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0083", "TORRE SAN VICENTE", "AP LOMA REDONDA", 40.0, 5735.0, 5715.0, 5755.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0084", "TORRE SAN VICENTE", "TORRE SAN VICENTE SECTORAIL #3", 20.0, 5765.0, 5755.0, 5775.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0085", "TORRE SAN VICENTE", "AP EL BOSQUE", 80.0, 4795.0, 4755.0, 4835.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0086", "TORRE SAN VICENTE", "SECTORIAL", 40.0, 5850.0, 5830.0, 5870.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0087", "TORRE SAN VICENTE", "AP SAN JOSE DE LA PRADERA", 40.0, 5660.0, 5640.0, 5680.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0088", "TORRE SAN VICENTE", "SECTORIAL #2", 40.0, 5365.0, 5345.0, 5385.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0089", "TORRE SAN VICENTE", "AP LA ESPERANZA", 20.0, 5795.0, 5785.0, 5805.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0090", "TORRE SAN VICENTE", "AP ARRUGAS", 20.0, 5615.0, 5605.0, 5625.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0091", "TORRE SAN VICENTE", "AP LEON", 20.0, 5140.0, 5130.0, 5150.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0092", "TORRE SAN VICENTE", "AP SAN CRISTOBAL", 20.0, 5485.0, 5475.0, 5495.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0093", "TORRE SAN VICENTE", "AP CAMILO TORRES", 40.0, 5945.0, 5925.0, 5965.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0094", "TORRE SAN VICENTE", "SECTORIAL 1", 40.0, 5885.0, 5865.0, 5905.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0095", "TORRE SAN VICENTE", "PTP BARRANCA", 80.0, 6140.0, 6100.0, 6180.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0096", "TORRE SAN VICENTE", "SECTORIAL 4", 40.0, 5805.0, 5785.0, 5825.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0097", "TORRE SAN VICENTE", "AP SANTO DOMINGO SAN PEDRO", 20.0, 5555.0, 5545.0, 5565.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0098", "TORRE SAN VICENTE", "TORRE ANDES", 80.0, 4905.0, 4865.0, 4945.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0099", "TORRE SAN VICENTE", "PORTUGAL", 80.0, 6015.0, 5975.0, 6055.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0100", "TORRE ANDES", "AP SECTORIAL CASCAJALES", 40.0, 5325.0, 5305.0, 5345.0, "ROCKET PRISMA 5AC", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0101", "TORRE ANDES", "AP REPOSO", 40.0, 5650.0, 5630.0, 5670.0, "POWERBEAM 5 AC", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0102", "TORRE ANDES", "AP AIDA", 20.0, 5660.0, 5650.0, 5670.0, "POWERBEAM M5", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0103", "TORRE ANDES", "AP MILITOSA", 20.0, 5690.0, 5680.0, 5700.0, "ROCKET 5 AC LITE", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0104", "TORRE ANDES", "AP CLIENTES ZAPATA", 40.0, 5460.0, 5440.0, 5480.0, "POWERBEAM 5 AC", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0105", "TORRE ANDES", "AP YARIMA", 40.0, 5710.0, 5690.0, 5730.0, "ROCKET PRISMA 5AC", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0106", "TORRE ANDES", "AP YARIMA COLEGIOS", 20.0, 5600.0, 5590.0, 5610.0, "ROCKET 5 AC LITE", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0107", "TORRE ANDES", "AP TULCAN", 20.0, 5190.0, 5180.0, 5200.0, "ROCKET 5 AC LITE", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0108", "TORRE ANDES", "AP MARQUETALIA + BELLAVISTA", 20.0, 5525.0, 5515.0, 5535.0, "ROCKET 5 AC LITE", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0109", "TORRE ANDES", "AP SANTO DOMINGO DEL RAMO", 40.0, 4765.0, 4745.0, 4785.0, "Rocket Prism 5AC", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0110", "TORRE TOBOSO", "AP CERRO NEGRO", 20.0, 5620.0, 5610.0, 5630.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0111", "TORRE TOBOSO", "SECTORIAL 1", 40.0, 5530.0, 5510.0, 5550.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0112", "TORRE TOBOSO", "SECTORIAL 2", 40.0, 5270.0, 5250.0, 5290.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0113", "TORRE TOBOSO", "PTP CASCO URBANO", 80.0, 6330.0, 6290.0, 6370.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0114", "TORRE TOBOSO", "PTP ANDES", 20.0, 4805.0, 4795.0, 4815.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0115", "TORRE CASCO URBANO", "PTP TOBOSO", 80.0, 6330.0, 6290.0, 6370.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0116", "TORRE CASCO URBANO", "AP DELICIAS ALTO", 20.0, 5605.0, 5595.0, 5615.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0117", "TORRE CASCO URBANO", "AP COLEGIOS EL CARMEN", 20.0, 5420.0, 5410.0, 5430.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0118", "TORRE CASCO URBANO", "AP CONCENTRACION", 40.0, 6070.0, 6050.0, 6090.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0119", "TORRE CASCO URBANO", "AP HONDURAS ALTO", 40.0, 5820.0, 5800.0, 5840.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0120", "TORRE CASCO URBANO", "AP SAN LUIS GONZAGA", 40.0, 4850.0, 4830.0, 4870.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0121", "TORRE CASCO URBANO", "AP CIRALES", 40.0, 5715.0, 5695.0, 5735.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0122", "TORRE CASCO URBANO", "AP SECTORIAL 1", 20.0, 5235.0, 5225.0, 5245.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0123", "TORRE CASCO URBANO", "AP CASCAJALES", 40.0, 5290.0, 5270.0, 5310.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0124", "TORRE PLAYON", "SABANA", 80.0, 4715.0, 4675.0, 4755.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0125", "TORRE PLAYON", "EMELINA", 40.0, 4810.0, 4790.0, 4830.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0126", "TORRE PLAYON", "TORRE RIONEGRO", 80.0, 4895.0, 4855.0, 4935.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0127", "TORRE PLAYON", "JUAN PABLO SEGUNDO", 40.0, 5020.0, 5000.0, 5040.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0128", "TORRE PLAYON", "20 DE JULIO", 20.0, 5050.0, 5040.0, 5060.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0129", "TORRE PLAYON", "EL CAIMAN", 20.0, 5070.0, 5060.0, 5080.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0130", "TORRE PLAYON", "CALICHANA", 40.0, 5105.0, 5085.0, 5125.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0131", "TORRE PLAYON", "AP SAN PEDRO", 20.0, 5140.0, 5130.0, 5150.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0132", "TORRE PLAYON", "QUINTA", 40.0, 5170.0, 5150.0, 5190.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0133", "TORRE PLAYON", "BOCA DE LA TIGRA", 20.0, 5215.0, 5205.0, 5225.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0134", "TORRE PLAYON", "GLORIA", 40.0, 5275.0, 5255.0, 5295.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0135", "TORRE PLAYON", "MATA DE PLATANO", 40.0, 5340.0, 5320.0, 5360.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0136", "TORRE PLAYON", "CUTIGA", 20.0, 5380.0, 5370.0, 5390.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0137", "TORRE PLAYON", "TAMBO QUEMADO", 40.0, 5420.0, 5400.0, 5440.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0138", "TORRE PLAYON", "NARANJERA", 20.0, 5475.0, 5465.0, 5485.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0139", "TORRE PLAYON", "ESPUMA", 40.0, 5505.0, 5485.0, 5525.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0140", "TORRE PLAYON", "SAN AGUSTIN", 40.0, 5530.0, 5510.0, 5550.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0141", "TORRE PLAYON", "SAN IGNACIO", 40.0, 5580.0, 5560.0, 5600.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0142", "TORRE PLAYON", "SABANETA", 20.0, 5635.0, 5625.0, 5645.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0143", "TORRE PLAYON", "NEGREÑA", 20.0, 5680.0, 5670.0, 5690.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0144", "TORRE PLAYON", "PUERTO SANTOS", 40.0, 5730.0, 5710.0, 5750.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0145", "TORRE PLAYON", "VILLA MERY", 20.0, 5770.0, 5760.0, 5780.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0146", "TORRE PLAYON", "EL TAMBOR", 20.0, 5800.0, 5790.0, 5810.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0147", "TORRE PLAYON", "TALADRO", 20.0, 5820.0, 5810.0, 5830.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0148", "TORRE PLAYON", "SECTORIAL TAMBO QUEMADO", 20.0, 5840.0, 5830.0, 5850.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0149", "TORRE PLAYON", "SALAZAREZ", 40.0, 5870.0, 5850.0, 5890.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0150", "TORRE PLAYON", "AP AGROPECUARIO", 40.0, 5920.0, 5900.0, 5940.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0151", "TORRE PLAYON", "VIJAGUAL", 40.0, 5960.0, 5940.0, 5980.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0152", "TORRE PLAYON", "DELICIAS MONCADA", 20.0, 6095.0, 6085.0, 6105.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0153", "TORRE PLAYON", "CHORROS", 40.0, 6160.0, 6140.0, 6180.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0154", "TORRE PLAYON", "CARLOS JULIO GARCIA", 40.0, 6320.0, 6300.0, 6340.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0155", "TORRE PLAYON", "CUCHILLA", 80.0, 6385.0, 6345.0, 6425.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0156", "TORRE CERRO ARMAS", "TRONCAL BARRANCA", 80.0, 5045.0, 5005.0, 5085.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0157", "TORRE CERRO ARMAS", "AP LA VICTORIA", 40.0, 5132.0, 5112.0, 5152.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0158", "TORRE CERRO ARMAS", "AP AHUYAMERA BOLIVAR", 40.0, 5180.0, 5160.0, 5200.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0159", "TORRE CERRO ARMAS", "AP SECTORIAL 3", 20.0, 5220.0, 5210.0, 5230.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0160", "TORRE CERRO ARMAS", "REBOTE SANTO DOMINGO", 20.0, 5250.0, 5240.0, 5260.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0161", "TORRE CERRO ARMAS", "PLATANILLO", 40.0, 5280.0, 5260.0, 5300.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0162", "TORRE CERRO ARMAS", "AP ANDALUCIA", 40.0, 5370.0, 5350.0, 5390.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0163", "TORRE CERRO ARMAS", "AP REBOTE DANTAS", 40.0, 5440.0, 5420.0, 5460.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0164", "TORRE CERRO ARMAS", "GUAYABITO BAJO", 40.0, 5490.0, 5470.0, 5510.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0165", "TORRE CERRO ARMAS", "SAN ISIDRO", 40.0, 5545.0, 5525.0, 5565.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0166", "TORRE CERRO ARMAS", "REBOTE SANTA ROSA", 40.0, 5590.0, 5570.0, 5610.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0167", "TORRE CERRO ARMAS", "PLAZA NUEVA", 40.0, 5630.0, 5610.0, 5650.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0168", "TORRE CERRO ARMAS", "REBOTE LA JOTA", 40.0, 5705.0, 5685.0, 5725.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0169", "TORRE CERRO ARMAS", "AP CORRALES", 20.0, 5740.0, 5730.0, 5750.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0170", "TORRE CERRO ARMAS", "AP HORTA MEDIOS", 40.0, 5770.0, 5750.0, 5790.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0171", "TORRE CERRO ARMAS", "AP CAIMANA HORTA MEDIO", 30.0, 5845.0, 5830.0, 5860.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0172", "TORRE CERRO ARMAS", "TORRE SAN FERNANDO", 50.0, 5900.0, 5875.0, 5925.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0173", "TORRE CERRO ARMAS", "TORRE SABANA GRANDE", 60.0, 5965.0, 5935.0, 5995.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0174", "TORRE CERRO ARMAS", "CERRO ARMAS STARLINK", 40.0, 6025.0, 6005.0, 6045.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0175", "TORRE CERRO ARMAS", "VENTILADOR", 40.0, 6070.0, 6050.0, 6090.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0176", "TORRE CERRO ARMAS", "TORRE CAJICA", 40.0, 6110.0, 6090.0, 6130.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0177", "TORRE SABANA GRANDE", "PTP SALTO LANDAZURI", 80.0, 6310.0, 6270.0, 6350.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0178", "TORRE SABANA GRANDE", "PTP CERRO ARMAS", 60.0, 5970.0, 5940.0, 6000.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0179", "TORRE SABANA GRANDE", "PTP CACHITO", 80.0, 4945.0, 4905.0, 4985.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0180", "TORRE SABANA GRANDE", "PTP SALTO LA BELLEZA", 80.0, 6075.0, 6035.0, 6115.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0181", "TORRE SABANA GRANDE", "AP LAS CRUES", 40.0, 5415.0, 5395.0, 5435.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0182", "TORRE SABANA GRANDE", "AP BERDORAMA", 20.0, 5185.0, 5175.0, 5195.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0183", "TORRE SABANA GRANDE", "AP JAZMIN", 40.0, 5605.0, 5585.0, 5625.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0184", "TORRE SABANA GRANDE", "AP REBOTE LA ESMERALDA", 20.0, 5455.0, 5445.0, 5465.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0185", "TORRE SABANA GRANDE", "AP MONTEBELLO", 40.0, 5510.0, 5490.0, 5530.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0186", "TORRE SABANA GRANDE", "AP EL TESORO", 40.0, 5860.0, 5840.0, 5880.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0187", "TORRE SABANA GRANDE", "AP EL PORVENIR", 40.0, 5810.0, 5790.0, 5830.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0188", "SALTO BETANIA", "PTP ANDES", 40.0, 6130.0, 6110.0, 6150.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0189", "SALTO BETANIA", "AP CHONTARALES", 40.0, 5305.0, 5285.0, 5325.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0190", "SALTO BETANIA", "SECTORIAL 2", 40.0, 5490.0, 5470.0, 5510.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0191", "SALTO BETANIA", "AP RIOBLANCO", 40.0, 5730.0, 5710.0, 5750.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0192", "SALTO BETANIA", "AP LA HONDA", 20.0, 5545.0, 5535.0, 5555.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0193", "SALTO BETANIA", "SECTORIAL 1", 40.0, 5815.0, 5795.0, 5835.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0194", "SALTO BETANIA", "AP LA IBERIA", 20.0, 5570.0, 5560.0, 5580.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0195", "TORRE SAN FERNANDO", "PTP CERRO ARMAS", 50.0, 5900.0, 5875.0, 5925.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0196", "TORRE SAN FERNANDO", "AP OLAYA", 40.0, 5800.0, 5780.0, 5820.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0197", "TORRE SAN FERNANDO", "AP SIMON BOLIVAR", 40.0, 5510.0, 5490.0, 5530.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0198", "TORRE SAN FERNANDO", "AP REBOTE CAMPO SECO", 20.0, 5290.0, 5280.0, 5300.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0199", "TORRE SAN FERNANDO", "AP YE DE LA TORRE", 20.0, 5610.0, 5600.0, 5620.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0200", "TORRE SAN FERNANDO", "AP CASA SAN FERNANDO", 40.0, 5420.0, 5400.0, 5440.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0201", "TORRE VENTILADOR", "PTP ARMAS", 40.0, 5170.0, 5150.0, 5190.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0202", "TORRE VENTILADOR", "AP MARANATHA", 20.0, 5440.0, 5430.0, 5450.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0203", "TORRE VENTILADOR", "AP BUENOS AIRES", 40.0, 5475.0, 5455.0, 5495.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0204", "TORRE VENTILADOR", "AP VENTILADOR", 20.0, 5225.0, 5215.0, 5235.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0205", "TORRE CAJICA", "PTP ARMAS", 80.0, 4675.0, 4635.0, 4715.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0206", "TORRE CAJICA", "AP AGUALINDA", 40.0, 5725.0, 5705.0, 5745.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0207", "TORRE CAJICA", "AP VINAGRE", 20.0, 5860.0, 5850.0, 5870.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0208", "TORRE CAJICA", "AP LA INDIA", 40.0, 5615.0, 5595.0, 5635.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"], ["FRQ-0209", "TORRE CAJICA", "AP ESCUELAS", 40.0, 5525.0, 5505.0, 5545.0, "", "ACTIVO", "SI", "MIGRACION_EXCEL_ORIGINAL", "2026-11-20 19:00:00"]];

/**
 * Repuebla de forma atómica y completa la hoja 'Frecuencias_Nodos' con los 209 enlaces base.
 * Exclusivo para: ADMIN.
 */
function poblarHojaFrecuenciasDesdeExcelOriginal() {
  permitir_(['ADMIN']);
  const res = ejecutarPoblacionFrecuenciasInterna_();
  try {
    PropertiesService.getScriptProperties().setProperty('poblacion_excel_v81_completada', 'SI');
  } catch (_) {}
  return res;
}

/**
 * Verificación y auto-ejecución transparente de la repoblación de frecuencias.
 * Se ejecuta de forma idempotente una sola vez.
 */
function asegurarPoblacionFrecuenciasUnaVez_() {
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('poblacion_excel_v81_completada') !== 'SI') {
      const res = ejecutarPoblacionFrecuenciasInterna_();
      props.setProperty('poblacion_excel_v81_completada', 'SI');
      return res;
    }
  } catch (err) {
    Logger.log('Aviso en asegurarPoblacionFrecuenciasUnaVez_: ' + err.message);
  }
  return { ok: true, ya_ejecutado: true };
}

function ejecutarPoblacionFrecuenciasInterna_() {
  return conLock_(() => {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    let sh = ss.getSheetByName('Frecuencias_Nodos');
    if (!sh) {
      sh = ss.insertSheet('Frecuencias_Nodos');
    }
    
    // Limpiar contenido previo para eliminar datos residuales o columnas obsoletas
    sh.clearContents();
    sh.clearFormats();
    
    const rows = FILAS_FRECUENCIAS_EXCEL_ORIGINAL_;
    const numRows = rows.length;
    const numCols = rows[0].length;
    
    // Inserción masiva de una sola operación
    sh.getRange(1, 1, numRows, numCols).setValues(rows);
    try { sh.setFrozenRows(1); } catch (_) {}
    
    // Formato de cabecera canónica
    sh.getRange(1, 1, 1, numCols)
      .setFontWeight('bold')
      .setBackground('#0d6efd')
      .setFontColor('#ffffff');
      
    SpreadsheetApp.flush();
    
    // Invalidación total de cachés de frecuencias
    limpiarMemRowsCache_('Frecuencias_Nodos');
    invalidarCacheEntidad_('Frecuencias_Nodos');
    try { CacheService.getScriptCache().remove('rf_resumen_nodos_v1'); } catch (_) {}
    
    Logger.log('[OK] Frecuencias_Nodos repoblada internamente con ' + (numRows - 1) + ' enlaces.');
    return {
      ok: true,
      total_enlaces: numRows - 1,
      columnas: numCols,
      mensaje: 'Base de datos Frecuencias_Nodos repoblada exitosamente con ' + (numRows - 1) + ' enlaces oficiales.'
    };
  });
}
