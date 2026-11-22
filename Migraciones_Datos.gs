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
