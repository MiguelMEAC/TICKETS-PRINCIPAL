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
  Frecuencias_Nodos: ['frecuencia_id', 'nodo_nombre', 'ap_nombre', 'frecuencia_mhz']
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
  if (['JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION'].includes(r)) return ['Clientes', 'Escuelas', 'Infraestructura', 'Actividades', 'Materiales', 'Tecnicos', 'Frecuencias_Nodos'];
  if (r === 'NOC') return ['Clientes', 'Escuelas', 'Infraestructura', 'Materiales', 'Frecuencias_Nodos'];
  if (r === 'SOPORTE') return ['Clientes', 'Escuelas', 'Materiales', 'Frecuencias_Nodos'];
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

  // Construcción del índice en UNA sola pasada sobre la única lectura de la hoja.
  const registros = rows_(entidad);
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


function reportePuntosTecnicos(filtros) {
  permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION']);
  filtros = filtros || {};
  const desde = filtros.desde ? new Date(filtros.desde + 'T00:00:00') : null;
  const hasta = filtros.hasta ? new Date(filtros.hasta + 'T23:59:59') : null;
  const acumulado = {};

  // 1. Cargar todos los técnicos activos del catálogo para que la nómina y el leaderboard sean 100% completos
  let tecnicosLista = [];
  try {
    if (typeof catalogoActivo_ === 'function') {
      tecnicosLista = catalogoActivo_('Tecnicos') || [];
    }
  } catch (_) {}
  if (!tecnicosLista.length) {
    tecnicosLista = rows_('Tecnicos') || [];
  }

  (tecnicosLista || []).forEach(t => {
    const id = String(t.tecnico_id || '').trim();
    const nom = String(t.nombre || '').trim();
    if (!id && !nom) return;
    const clave = id || nom;
    acumulado[clave] = {
      tecnicoId: id,
      tecnico: nom || 'Técnico Desconocido',
      zona: t.zona_cobertura || 'SANTANDER',
      especialidad: t.especialidad || 'SOPORTE',
      activo: String(t.activo || 'SI').toUpperCase() === 'SI',
      ticketsCerrados: 0,
      puntos: 0
    };
  });

  // Mapa de tickets vigentes en estado Cerrado (excluye Cancelados, reabiertos e Internos Regla #7)
  const todosTickets = rows_('Tickets') || [];
  const ticketsCerradosMap = {};
  for (let i = 0; i < todosTickets.length; i++) {
    const tk = todosTickets[i];
    if (!tk || !tk.ticket_id) continue;
    const estU = String(tk.estado || tk.Estado || '').trim().toUpperCase();
    const tipoU = String(tk.tipo_ticket || '').trim().toUpperCase();
    const idStr = String(tk.ticket_id).trim();
    if (estU === 'CERRADO' && tipoU !== 'INTERNO' && !idStr.toUpperCase().startsWith('INT')) {
      ticketsCerradosMap[idStr] = tk;
    }
  }

  // 2. Acumular eventos de cierre con puntos auditados desde Asignaciones (orden inverso para deduplicar al cierre más reciente)
  const asigs = rows_('Asignaciones') || [];
  const cierresVistos = {};
  for (let i = asigs.length - 1; i >= 0; i--) {
    const a = asigs[i];
    if (!['CIERRE', 'CIERRE_AUDITADO'].includes(a.evento)) continue;
    const tkId = String(a.ticket_id || '').trim();
    if (!tkId || !ticketsCerradosMap[tkId]) continue;
    const pto = Number(a.puntos_otorgados || 0);
    if (pto <= 0) continue;
    if (desde || hasta) {
      if (!a.fecha_registro) continue;
      const f = new Date(a.fecha_registro);
      if (desde && f < desde) continue;
      if (hasta && f > hasta) continue;
    }
    const aId = String(a.tecnico_id || '').trim();
    const aNom = String(a.tecnico_nombre || '').trim();
    const claveDedup = tkId + '|' + (aId || aNom.toLowerCase());
    if (cierresVistos[claveDedup]) continue;
    cierresVistos[claveDedup] = true;

    let target = null;
    if (aId && acumulado[aId]) {
      target = acumulado[aId];
    } else if (aNom) {
      const match = Object.values(acumulado).find(x => x.tecnico.toLowerCase() === aNom.toLowerCase());
      if (match) target = match;
    }

    if (!target) {
      const nuevaClave = aId || aNom || ('TEC_EXTRA_' + i);
      acumulado[nuevaClave] = {
        tecnicoId: aId,
        tecnico: aNom || 'Técnico Desconocido',
        zona: 'SANTANDER',
        especialidad: 'SOPORTE',
        activo: true,
        ticketsCerrados: 0,
        puntos: 0
      };
      target = acumulado[nuevaClave];
    }

    target.ticketsCerrados++;
    target.puntos = Number((target.puntos + pto).toFixed(1));
  }

  // Ordenar: primero mayor puntaje, luego más tickets cerrados, luego alfabéticamente
  const salida = Object.values(acumulado).sort((a, b) => {
    if (b.puntos !== a.puntos) return b.puntos - a.puntos;
    if (b.ticketsCerrados !== a.ticketsCerrados) return b.ticketsCerrados - a.ticketsCerrados;
    return a.tecnico.localeCompare(b.tecnico);
  });

  return serializarParaCliente_(salida);
}

/**
 * Drill-down de Bonificaciones: Obtiene el desglose detallado de actividades y tickets cerrados
 * que componen el puntaje total de un técnico específico en un rango de fechas.
 *
 * @param {string} tecnicoId ID del técnico o identificador de cuadrilla
 * @param {Object} filtros { desde: 'YYYY-MM-DD', hasta: 'YYYY-MM-DD', tecnicoNombre: '...' }
 * @return {Object} { tecnicoId, tecnicoNombre, totalTickets, totalPuntos, promedio, items }
 */
function detalleLiquidacionTecnico(tecnicoId, filtros) {
  permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION']);
  filtros = filtros || {};
  const desde = filtros.desde ? new Date(filtros.desde + 'T00:00:00') : null;
  const hasta = filtros.hasta ? new Date(filtros.hasta + 'T23:59:59') : null;

  const tecIdStr = String(tecnicoId || '').trim();
  const tecNomStr = String(filtros.tecnicoNombre || '').trim().toLowerCase();

  const todosTickets = rows_('Tickets') || [];
  const ticketsCerradosMap = {};
  for (let i = 0; i < todosTickets.length; i++) {
    const tk = todosTickets[i];
    if (!tk || !tk.ticket_id) continue;
    const estU = String(tk.estado || tk.Estado || '').trim().toUpperCase();
    const tipoU = String(tk.tipo_ticket || '').trim().toUpperCase();
    const idStr = String(tk.ticket_id).trim();
    if (estU === 'CERRADO' && tipoU !== 'INTERNO' && !idStr.toUpperCase().startsWith('INT')) {
      ticketsCerradosMap[idStr] = tk;
    }
  }

  const asigs = rows_('Asignaciones') || [];
  const asignaciones = [];
  const cierresVistos = {};

  for (let i = asigs.length - 1; i >= 0; i--) {
    const a = asigs[i];
    if (!['CIERRE', 'CIERRE_AUDITADO'].includes(a.evento)) continue;
    if (Number(a.puntos_otorgados || 0) <= 0) continue;
    const tkId = String(a.ticket_id || '').trim();
    if (!tkId || !ticketsCerradosMap[tkId]) continue;

    const matchId = tecIdStr && String(a.tecnico_id) === tecIdStr;
    const matchNom = tecNomStr && String(a.tecnico_nombre || '').toLowerCase() === tecNomStr;
    if (!matchId && !matchNom) continue;

    if (desde || hasta) {
      if (!a.fecha_registro) continue;
      const f = new Date(a.fecha_registro);
      if (desde && f < desde) continue;
      if (hasta && f > hasta) continue;
    }

    const aId = String(a.tecnico_id || '').trim();
    const aNom = String(a.tecnico_nombre || '').trim().toLowerCase();
    const claveDedup = tkId + '|' + (aId || aNom);
    if (cierresVistos[claveDedup]) continue;
    cierresVistos[claveDedup] = true;

    asignaciones.push(a);
  }

  const ticketsMap = ticketsCerradosMap;

  let nombreTecnicoOficial = filtros.tecnicoNombre || '';
  if (asignaciones.length > 0 && asignaciones[0].tecnico_nombre) {
    nombreTecnicoOficial = asignaciones[0].tecnico_nombre;
  } else if (tecIdStr) {
    const tecsCat = (typeof catalogoActivo_ === 'function' ? catalogoActivo_('Tecnicos') : null) || rows_('Tecnicos') || [];
    const tecRow = tecsCat.find(t => String(t.tecnico_id) === tecIdStr) || (rows_('Tecnicos') || []).find(t => String(t.tecnico_id) === tecIdStr);
    if (tecRow && tecRow.nombre) nombreTecnicoOficial = tecRow.nombre;
  }

  const items = asignaciones.map(a => {
    const tk = ticketsMap[a.ticket_id] || {};
    return {
      asignacion_id: a.asignacion_id,
      ticket_id: a.ticket_id,
      evento: a.evento,
      puntos_otorgados: Number(a.puntos_otorgados || 0),
      fecha_cierre: a.fecha_registro ? String(a.fecha_registro) : '',
      actividad_nombre: tk.actividad_nombre || a.actividad_nombre || 'Mantenimiento / Cierre Operativo',
      tipo_ticket: tk.tipo_ticket || 'CLIENTE',
      entidad_nombre: tk.entidad_nombre || 'Cliente General',
      zona: tk.zona || '—',
      observacion: a.observacion || '',
      operador: a.creado_por || 'Sistema'
    };
  }).sort((a, b) => new Date(b.fecha_cierre) - new Date(a.fecha_cierre));

  const totalPuntos = items.reduce((acc, it) => acc + it.puntos_otorgados, 0);

  return serializarParaCliente_({
    tecnicoId: tecIdStr,
    tecnicoNombre: nombreTecnicoOficial,
    desde: filtros.desde || '',
    hasta: filtros.hasta || '',
    totalTickets: items.length,
    totalPuntos: totalPuntos,
    promedio: items.length > 0 ? Number((totalPuntos / items.length).toFixed(1)) : 0,
    items: items
  });
}

function guardarEntidadAdmin(entidad, datos) {
  return conLock_(() => {
    const usuario = validarAccesoEntidadAdmin_(entidad);
    const config = ENTIDADES_ADMIN[entidad];
    if (!config) throw new Error('Entidad administrativa inválida.');
    if (entidad === 'Usuarios' && !ROLES.includes(datos.rol)) throw new Error('Rol inválido.');

    // Auto-precarga de usuario TECNICO inactivo al crear/editar un técnico con email (rol_tecnico.md §4.1)
    const precargarUsuarioTecnico_ = (emailTec, nombreTec) => {
      const em = String(emailTec || '').toLowerCase().trim();
      if (!em || !em.includes('@')) return;
      try {
        const usrs = rows_('Usuarios') || [];
        const yaExiste = usrs.some(u => String(u.email || '').toLowerCase().trim() === em);
        if (!yaExiste) {
          append_('Usuarios', {
            email: em,
            nombre: String(nombreTec || em.split('@')[0]).trim(),
            rol: 'TECNICO',
            activo: String(datos.activo || 'SI').toUpperCase() === 'NO' ? 'NO' : 'SI',
            fecha_creacion: new Date(),
            alerta_material_email: 'SI'
          });
          audit_(usuario, 'Usuarios', em, 'PRECARGA_TECNICO', 'rol', '', 'TECNICO', 'Auto-precarga desde catálogo Técnicos');
        } else if (datos.activo) {
          const uExist = usrs.find(u => String(u.email || '').toLowerCase().trim() === em);
          if (uExist && uExist.rol === 'TECNICO') {
            update_('Usuarios', uExist._row, { activo: datos.activo });
          }
        }
      } catch (ePrec) {}
    };

    const registros = rows_(entidad);
    const clave = config.clave;
    let existente = datos[clave] && registros.find(r => String(r[clave]) === String(datos[clave]));

    if (existente) {
      config.campos.forEach(campo => {
        if (campo !== clave && datos[campo] !== undefined && String(existente[campo]) !== String(datos[campo])) {
          update_(entidad, existente._row, { [campo]: datos[campo] });
          audit_(usuario, entidad, existente[clave], 'ACTUALIZACION_ADMIN', campo, existente[campo], datos[campo], datos.motivo || 'Actualización administrativa');
        }
      });
      if (entidad === 'Tecnicos' && datos.email) precargarUsuarioTecnico_(datos.email, datos.nombre || existente.nombre);
      if ((entidad === 'Usuarios' || entidad === 'Tecnicos') && typeof invalidarCacheUsuario_ === 'function') {
        invalidarCacheUsuario_(datos.email || existente.email);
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
    if (entidad !== 'Usuarios') datos[clave] = id_(config.prefijo, entidad, clave, registros);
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
    const registro = rows_(entidad).find(r => String(r[config.clave]) === String(id));
    if (!registro) throw new Error('Registro no encontrado.');
    if (entidad === 'Usuarios' && String(registro.email).toLowerCase() === usuario.email) throw new Error('No puede desactivar su propio usuario administrador.');
    update_(entidad, registro._row, { activo: 'NO' });
    audit_(usuario, entidad, id, 'BAJA_LOGICA', 'activo', registro.activo, 'NO', motivo || 'Baja administrativa');
    if (entidad === 'Tecnicos' && registro.email) {
      try {
        const uTec = (rows_('Usuarios') || []).find(u => String(u.email || '').toLowerCase().trim() === String(registro.email).toLowerCase().trim());
        if (uTec) update_('Usuarios', uTec._row, { activo: 'NO' });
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
    registros = rows_(entidad);
    if (Array.isArray(registros) && registros.length > 0 && typeof cachePutGrandes_ === 'function') {
      cachePutGrandes_('rows_admin_v1_' + entidad, registros, 600);
    }
  }
  registros = Array.isArray(registros) ? registros.slice() : [];

  if (registros.length === 0) {
    return serializarParaCliente_({ registros: [], total: 0, limite: limite, pagina: 1, paginas: 1, zonas: [], municipios: [], especificos: [], esRecientes: true });
  }

  // 2. Zonas / municipios / específicos: derivados de `registros` en UNA sola pasada
  const metadatos = metadatosDeFilas_(entidad, registros);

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

  // 2.d Orden por _row descendente (los más recientes primero) y paginación
  registros.sort((a, b) => Number(b._row || 0) - Number(a._row || 0));
  const total = registros.length;
  const paginas = Math.max(1, Math.ceil(total / limite));
  const paginaSolicitada = Math.max(1, Number(op.pagina) || 1);
  const pagina = Math.min(paginaSolicitada, paginas);
  registros = registros.slice((pagina - 1) * limite, (pagina - 1) * limite + limite);

  // Especial Técnicos: anexar puntaje acumulado
  if (entidad === 'Tecnicos' && registros.length > 0) {
    let puntajes = null;
    try { const hit = CacheService.getScriptCache().get('puntajes_tecnicos'); if (hit) puntajes = JSON.parse(hit); } catch (e) {}
    if (!puntajes) {
      puntajes = {};
      rows_('Asignaciones').forEach(a => {
        if (['CIERRE', 'CIERRE_AUDITADO'].includes(a.evento)) puntajes[a.tecnico_id] = (puntajes[a.tecnico_id] || 0) + Number(a.puntos_otorgados || 0);
      });
      try { CacheService.getScriptCache().put('puntajes_tecnicos', JSON.stringify(puntajes), 300); } catch (e) {}
    }
    registros.forEach(r => { r.puntaje_actual = puntajes[r.tecnico_id] || 0; });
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

function invalidarPuntajesTecnicos_(){ try { CacheService.getScriptCache().remove('puntajes_tecnicos'); } catch (e) {} }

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
function propagarCambiosEntidadATickets_(usuario, entidad, idEntidad, existente, datos) {
  if (!['Clientes', 'Escuelas', 'Infraestructura'].includes(entidad)) return 0;
  const idStr = String(idEntidad || '').trim();
  if (!idStr) return 0;

  let campoNombre = 'nombre_completo';
  if (entidad === 'Escuelas') campoNombre = 'sede';
  else if (entidad === 'Infraestructura') campoNombre = 'nombre';

  const viejoNombre = String(existente[campoNombre] || existente.nombre || '').trim();
  const nuevoNombre = datos[campoNombre] !== undefined ? String(datos[campoNombre]).trim() : viejoNombre;
  const nombreCambio = Boolean(nuevoNombre && nuevoNombre !== viejoNombre);

  const norm = s => String(s == null ? '' : s).toLowerCase().trim();
  const idBuscado = norm(idStr);
  const nomViejoBuscado = norm(viejoNombre);

  const tickets = rows_('Tickets') || [];
  let sincronizados = 0;

  tickets.forEach(t => {
    if (!t || !t.ticket_id || !t._row) return;

    const tEntId = norm(t.entidad_id);
    const tEntNom = norm(t.entidad_nombre);

    const coincide = (tEntId && tEntId === idBuscado) || (nomViejoBuscado && tEntNom === nomViejoBuscado);
    if (!coincide) return;

    const updates = {};
    if (nombreCambio && t.entidad_nombre !== nuevoNombre) {
      updates.entidad_nombre = nuevoNombre;
    }
    if (!t.entidad_id || tEntId !== idBuscado) {
      updates.entidad_id = idStr;
    }

    if (Object.keys(updates).length > 0) {
      updates.fecha_actualizacion = new Date();
      updates.actualizado_por = (usuario && (usuario.email || usuario.nombre)) || 'ADMIN';
      update_('Tickets', t._row, updates);
      sincronizados++;

      if (nombreCambio) {
        audit_(usuario, 'Tickets', t.ticket_id, 'PROPAGACION_ENTIDAD', 'entidad_nombre', t.entidad_nombre, nuevoNombre, 'Sincronización por edición en ' + entidad + ' #' + idStr);
      }
    }
  });

  // Propagación en cascada de renombres de Nodos/Torres en Clientes, Escuelas y Frecuencias
  if (entidad === 'Infraestructura' && nombreCambio) {
    try {
      // 1. Clientes
      const clis = rows_('Clientes') || [];
      clis.forEach(c => {
        if (c._row && norm(c.nodo) === nomViejoBuscado) {
          update_('Clientes', c._row, { nodo: nuevoNombre });
        }
      });
      // 2. Escuelas
      const escs = rows_('Escuelas') || [];
      escs.forEach(e => {
        if (e._row && norm(e.nodo) === nomViejoBuscado) {
          update_('Escuelas', e._row, { nodo: nuevoNombre });
        }
      });
      // 3. Frecuencias_Nodos
      const frqs = rows_('Frecuencias_Nodos') || [];
      frqs.forEach(f => {
        if (f._row && norm(f.nodo_nombre) === nomViejoBuscado) {
          update_('Frecuencias_Nodos', f._row, { nodo_nombre: nuevoNombre, fecha_actualizacion: new Date(), actualizado_por: usuario.email || 'ADMIN' });
        }
      });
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

