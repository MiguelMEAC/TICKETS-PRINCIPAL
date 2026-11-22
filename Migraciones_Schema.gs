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



