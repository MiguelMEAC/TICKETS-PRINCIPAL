/**
 * Catalogos_Admin.gs — Servicio Consolidado de Administración CRUD, Liquidaciones y Catálogos.
 * Consolidado desde Admin.gs y Consultas_Catalogos.gs.
 */

/* --- SOURCE: Admin.gs --- */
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

  // Construcción del índice en UNA sola pasada sobre tabla cacheada O(1).
  const registros = tableCachedO1_(entidad, 300);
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
    tecnicosLista = tableCachedO1_('Tecnicos', 300) || [];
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
  const todosTickets = tableCachedO1_('Tickets', 120) || [];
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
  const asigs = tableCachedO1_('Asignaciones', 120) || [];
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

  const todosTickets = tableCachedO1_('Tickets', 120) || [];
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

  const asigs = tableCachedO1_('Asignaciones', 120) || [];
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
    const tecsCat = (typeof catalogoActivo_ === 'function' ? catalogoActivo_('Tecnicos') : null) || tableCachedO1_('Tecnicos', 300) || [];
    const tecRow = leerFilaPorIdO1_('Tecnicos', 'tecnico_id', tecIdStr) || tecsCat.find(t => String(t.tecnico_id) === tecIdStr);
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

    // Homologación canónica de unidades de materiales (UND / MTS / KIT) y zonas oficiales
    if (datos && typeof datos === 'object') {
      if (entidad === 'Materiales' && datos.unidad !== undefined) {
        const uRaw = String(datos.unidad || '').trim().toUpperCase();
        if (['U', 'UN', 'UNID', 'UNIDAD', 'UNIDADES', 'UND.'].includes(uRaw) || !uRaw) datos.unidad = 'UND';
        else if (['M', 'MT', 'MTS.', 'METRO', 'METROS'].includes(uRaw)) datos.unidad = 'MTS';
        else if (['KIT', 'KITS', 'JUEGO', 'JUEGOS'].includes(uRaw)) datos.unidad = 'KIT';
        else datos.unidad = uRaw;
      }
      ['zona', 'zona_cobertura', 'municipio'].forEach(campoGeo => {
        if (typeof datos[campoGeo] === 'string' && datos[campoGeo].trim()) {
          let gNorm = datos[campoGeo].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
          if (gNorm === 'EL CARMEN' || gNorm === 'CARMEN DE CHUCURI') gNorm = 'EL CARMEN DE CHUCURI';
          datos[campoGeo] = gNorm;
        }
      });
    }

    // Auto-precarga de usuario TECNICO inactivo al crear/editar un técnico con email (rol_tecnico.md §4.1)
    const precargarUsuarioTecnico_ = (emailTec, nombreTec) => {
      const em = String(emailTec || '').toLowerCase().trim();
      if (!em || !em.includes('@')) return;
      try {
        const usrs = tableCachedO1_('Usuarios', 300) || [];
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

    const clave = config.clave;
    const existente = datos[clave] ? leerFilaPorIdO1_(entidad, clave, datos[clave]) : null;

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
    if (entidad !== 'Usuarios') datos[clave] = id_(config.prefijo, entidad, clave);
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
    const registro = leerFilaPorIdO1_(entidad, config.clave, id);
    if (!registro) throw new Error('Registro no encontrado.');
    if (entidad === 'Usuarios' && String(registro.email).toLowerCase() === usuario.email) throw new Error('No puede desactivar su propio usuario administrador.');
    update_(entidad, registro._row, { activo: 'NO' });
    audit_(usuario, entidad, id, 'BAJA_LOGICA', 'activo', registro.activo, 'NO', motivo || 'Baja administrativa');
    if (entidad === 'Tecnicos' && registro.email) {
      try {
        const uTec = (tableCachedO1_('Usuarios', 300) || []).find(u => String(u.email || '').toLowerCase().trim() === String(registro.email).toLowerCase().trim());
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
    registros = tableCachedO1_(entidad, 300);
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
      (tableCachedO1_('Asignaciones', 120) || []).forEach(a => {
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

  const tickets = tableCachedO1_('Tickets', 120) || [];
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
      const clis = tableCachedO1_('Clientes', 300) || [];
      clis.forEach(c => {
        if (c._row && norm(c.nodo) === nomViejoBuscado) {
          update_('Clientes', c._row, { nodo: nuevoNombre });
        }
      });
      // 2. Escuelas
      const escs = tableCachedO1_('Escuelas', 300) || [];
      escs.forEach(e => {
        if (e._row && norm(e.nodo) === nomViejoBuscado) {
          update_('Escuelas', e._row, { nodo: nuevoNombre });
        }
      });
      // 3. Frecuencias_Nodos
      const frqs = tableCachedO1_('Frecuencias_Nodos', 300) || [];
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

/* --- SOURCE: Consultas_Catalogos.gs --- */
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

  let regs = tableCachedO1_(hoja, 300).filter(x => String(x.activo).toUpperCase() === 'SI');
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
// Carga en 3 lecturas por rango exacto (en vez de 50+ llamadas individuales) y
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
      const lr = sh.getLastRow();
      const lc = sh.getLastColumn();
      if (lr < 2 || lc < 1) return;
      const vals = sh.getRange(1, 1, lr, lc).getValues();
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
      ? tableCachedO1_('Infraestructura', 300).filter(x => String(x.activo).toUpperCase() === 'SI')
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
