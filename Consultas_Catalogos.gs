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

  let regs = rows_(hoja).filter(x => String(x.activo).toUpperCase() === 'SI');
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
      cedula: t.cedula,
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
  usuario_();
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
    const CHUNK_SIZE = 85000;
    const chunks = Math.ceil(json.length / CHUNK_SIZE);
    const lote = {};
    lote[key + '_chunks'] = String(chunks);
    for (let i = 0; i < chunks; i++) {
      lote[key + '_' + i] = json.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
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
    const numChunksStr = cache.get(key + '_chunks');
    if (!numChunksStr) return null;
    const chunks = Number(numChunksStr);
    const keys = [];
    for (let i = 0; i < chunks; i++) keys.push(key + '_' + i);
    const res = cache.getAll(keys);
    let json = '';
    for (let i = 0; i < chunks; i++) {
      const part = res[key + '_' + i];
      if (!part) return null;
      json += part;
    }
    return JSON.parse(json);
  } catch (e) {
    return null;
  }
}

function invalidarCacheGrandes_(key) {
  try {
    const cache = CacheService.getScriptCache();
    if (!cache) return;
    const keys = [key + '_chunks'];
    for (let i = 0; i < 20; i++) keys.push(key + '_' + i);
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
// Carga en 3 lecturas totales getDataRange() (en vez de 50+ getRange) y
// almacena en caché distribuido de 30 min. Expansión ultra-rápida en RAM (< 15 ms).
function maestroEntidades_() {
  if (_memMaestroEntidades) return _memMaestroEntidades;

  const cacheKey = 'maestro_entidades_v5';
  let lista = cacheGetGrandes_(cacheKey);

  if (!lista || !Array.isArray(lista) || !lista.length) {
    lista = [];
    const nombreCol_ = v => String(nuevaCol_(String(v == null ? '' : v).trim())).toLowerCase();

    const leerHoja = (hoja, prefijo, colId, colsTel, colsZona, colNom, colSede) => {
      const sh = sh_(hoja);
      const vals = sh.getDataRange().getValues();
      if (vals.length < 2) return;
      const headers = vals[0].map(nombreCol_);
      const iId = headers.indexOf(colId);
      if (iId < 0) return;

      let iTel = -1;
      for (let k = 0; k < colsTel.length; k++) {
        const p = headers.indexOf(colsTel[k]);
        if (p >= 0) { iTel = p; break; }
      }
      const iTelResp = headers.indexOf('telefono_respaldo');
      const iRespNom = headers.indexOf('contacto_respaldo_nombre');
      const iRespCar = headers.indexOf('contacto_respaldo_cargo');
      const iLat = headers.indexOf('latitud');
      const iLng = headers.indexOf('longitud');
      const iZona = colsZona.map(c => headers.indexOf(c)).filter(p => p >= 0);
      const iNom = colNom ? headers.indexOf(colNom) : -1;
      const iSede = colSede ? headers.indexOf(colSede) : -1;

      for (let f = 1; f < vals.length; f++) {
        const fila = vals[f];
        const id = String(fila[iId] == null ? '' : fila[iId]).trim();
        if (!id) continue;

        let z = '';
        for (let k = 0; k < iZona.length && !z; k++) {
          z = String(fila[iZona[k]] == null ? '' : fila[iZona[k]]).trim();
        }
        const lat = iLat >= 0 ? String(fila[iLat] == null ? '' : fila[iLat]).trim() : '';
        const lng = iLng >= 0 ? String(fila[iLng] == null ? '' : fila[iLng]).trim() : '';
        const tel = iTel >= 0 ? String(fila[iTel] == null ? '' : fila[iTel]).trim() : '';
        const telResp = iTelResp >= 0 ? String(fila[iTelResp] == null ? '' : fila[iTelResp]).trim() : '';
        const respNom = iRespNom >= 0 ? String(fila[iRespNom] == null ? '' : fila[iRespNom]).trim() : '';
        const respCar = iRespCar >= 0 ? String(fila[iRespCar] == null ? '' : fila[iRespCar]).trim() : '';

        let nom = '';
        const nPrincipal = iNom >= 0 ? String(fila[iNom] == null ? '' : fila[iNom]).trim() : '';
        const nSede = iSede >= 0 ? String(fila[iSede] == null ? '' : fila[iSede]).trim() : '';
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
      ? rows_('Infraestructura').filter(x => String(x.activo).toUpperCase() === 'SI')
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
    if (typeof limpiarMemRowsCache_ === 'function') limpiarMemRowsCache_(entidad);
    if ((entidad === 'Usuarios' || entidad === 'Tecnicos') && typeof invalidarCacheUsuario_ === 'function') invalidarCacheUsuario_();
    const campos = (HEADERS[entidad] || []).map(c => 'opts_' + entidad + '_' + c);
    campos.push('cat_activos_' + entidad);
    campos.push('indice_' + entidad); // índice de búsqueda en memoria del módulo ADMIN
    campos.push('mapa_zonas_entidades');
    campos.push('mapa_zonas_entidades_v2');
    campos.push('mapa_telefonos_entidades');
    campos.push('mapa_telefonos_entidades_v2');
    campos.push('cat_ligero_' + String(entidad || '').toLowerCase());
    campos.push('cat_ligero_v2_' + String(entidad || '').toLowerCase());
    campos.push('cat_ligero_v3_' + String(entidad || '').toLowerCase());
    campos.push('cat_ligero_v4_' + String(entidad || '').toLowerCase());
    campos.push('rf_resumen_nodos_v1');
    if (campos.length) CacheService.getScriptCache().removeAll(campos);
    invalidarCacheGrandes_('maestro_entidades_v3');
    invalidarCacheGrandes_('maestro_entidades_v4');
    invalidarCacheGrandes_('maestro_entidades_v5');
    invalidarCacheGrandes_('cat_activos_' + entidad);
    invalidarCacheGrandes_('cat_ligero_v4_' + String(entidad || '').toLowerCase());
    invalidarCacheGrandes_('indice_' + entidad);
    invalidarCacheGrandes_('rows_admin_v1_' + entidad);
    _memMaestroEntidades = null;
    _memMaestroZonas = null;
  } catch (e) {}
}
const CAMPOS_SELECT_PERMITIDOS_ = {
  Clientes: ['zona', 'municipio', 'tecnologia', 'nodo', 'ancho_banda'],
  Escuelas: ['zona', 'municipio', 'tecnologia', 'nodo', 'ancho_banda', 'proveedor_red'],
  Infraestructura: ['zona', 'municipio', 'infraestructura', 'contratista', 'tipo_sistema_energia'],
  Actividades: ['tipo_entidad'],
  Materiales: ['tipo', 'unidad', 'marca', 'tecnologia'],
  Tecnicos: ['zona_cobertura', 'especialidad'],
  Frecuencias_Nodos: ['nodo_nombre', 'canal_mhz', 'referencia_equipo', 'estado']
};

function obtenerOpcionesSelect(entidad, campo){
  usuario_();
  const permitidos = CAMPOS_SELECT_PERMITIDOS_[entidad];
  if (!permitidos || permitidos.indexOf(campo) < 0) {
    throw new Error('Campo no permitido para selector: ' + entidad + '.' + campo);
  }
  const key = 'opts_' + entidad + '_' + campo;
  let cache = null;
  try { cache = CacheService.getScriptCache(); const hit = cache.get(key); if (hit) return JSON.parse(hit); } catch (e) {}
  const hoja = sh_(entidad);
  const ult = hoja.getLastRow();
  const set = {};
  if (ult >= 2) {
    const h = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
    const idx = h.indexOf(campo);
    if (idx < 0) throw new Error('Columna no encontrada: ' + campo);
    const vals = hoja.getRange(2, idx + 1, ult - 1, 1).getValues();
    vals.forEach(f => { const v = String(f[0] == null ? '' : f[0]).trim(); if (v) set[v] = 1; });
  }
  const arr = Object.keys(set).sort();
  try { if (cache) cache.put(key, JSON.stringify(arr), 3600); } catch (e) {}
  return arr;
}
