/**
 * Modulo_Bodega.gs — Servicio Consolidado de Bodega, Despachos y Alistamiento de Materiales.
 * Migrado desde Consultas_Bodega.gs.
 */

/* --- SOURCE: Consultas_Bodega.gs --- */
/**
 * Consultas_Bodega.gs — Módulo de Despachos e Inventario de Bodega
 * Sistema de Gestión de Tickets
 *
 * Implementa las operaciones del rol BODEGA:
 * 1. listarDespachosBodega(filtros): DTO seguro con proyección cerrada de materiales y técnicos (RF-04).
 * 2. reportarFaltaMaterial(ticketId, motivo): Transición a PENDIENTE_REPROGRAMACION con lock y trazabilidad.
 * 3. obtenerPreferenciaBodega() / guardarPreferenciaBodega(alerta): Toggle personal de correos (RF-08).
 * 4. obtenerConfigNotificacionesBodega() / guardarConfigNotificacionesBodega(roles, activa): Delegación Admin (RF-10).
 */

/**
 * Consulta y consolida los tickets programados para alistamiento y despacho de bodega.
 * DTO restringido (RF-04): solo expone técnico, materiales, actividad y propósito.
 *
 * @param {Object} filtros { modo: 'hoy'|'manana'|'rango', fechaInicio, fechaFin }
 * @return {Object} DTO serializado para cliente
 */
function listarDespachosBodega(filtros) {
  const u = permitir_(['BODEGA', 'ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC', 'SOPORTE', 'NOC']);
  filtros = filtros || {};

  const hoy = new Date();
  const manana = new Date(hoy.getTime() + 86400000);
  const timeZone = Session.getScriptTimeZone() || 'America/Bogota';
  const strHoy = Utilities.formatDate(hoy, timeZone, 'yyyy-MM-dd');
  const strManana = Utilities.formatDate(manana, timeZone, 'yyyy-MM-dd');

  const esYmdBod = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '').trim());
  const modo = String(filtros.modo || 'manana').toLowerCase().trim();
  let fechaInicio = strManana;
  let fechaFin = strManana;

  if (modo === 'hoy') {
    fechaInicio = strHoy;
    fechaFin = strHoy;
  } else if (modo === 'rango' || modo === 'historial') {
    fechaInicio = esYmdBod(filtros.fechaInicio) ? String(filtros.fechaInicio).trim() : '2020-01-01';
    fechaFin = esYmdBod(filtros.fechaFin) ? String(filtros.fechaFin).trim() : strHoy;
  } else if (modo === 'cola' || modo === 'todos') {
    fechaInicio = '';
    fechaFin = '';
  } else if (esYmdBod(filtros.fechaInicio)) {
    fechaInicio = String(filtros.fechaInicio).trim();
    fechaFin = esYmdBod(filtros.fechaFin) ? String(filtros.fechaFin).trim() : fechaInicio;
  }

  let verBod = '';
  try {
    const cacheV = CacheService.getScriptCache();
    verBod = (typeof obtenerVersionEstadoSegura_ === 'function')
      ? obtenerVersionEstadoSegura_(cacheV)
      : ((cacheV && cacheV.get('version_estado')) || (typeof invalidarVersionEstado_ === 'function' ? invalidarVersionEstado_() : ''));
  } catch (_) {}
  const bodCacheKey = verBod ? ('bod_desp_v1_' + verBod + '_' + modo + '_' + fechaInicio + '_' + fechaFin).slice(0, 220) : '';
  if (!filtros.forceRefresh && bodCacheKey && typeof cacheGetGrandes_ === 'function') {
    const hitBod = cacheGetGrandes_(bodCacheKey);
    if (hitBod && Array.isArray(hitBod.despachos)) {
      return Object.assign({}, hitBod, { alerta_material_email: !!u.alerta_material_email });
    }
  }

  const asignaciones = tableCachedO1_('Asignaciones', 120) || [];
  const ultimaAsignacionPorTicket = {};
  const ultimaTsPorTicket = {};
  for (let i = 0; i < asignaciones.length; i++) {
    const a = asignaciones[i];
    if (!a || !a.ticket_id) continue;
    const tid = String(a.ticket_id).trim();
    const tsA = a.fecha_registro ? (new Date(a.fecha_registro).getTime() || 0) : 0;
    const fA = sanearFechaProgramadaBackend_(a.fecha_programada);
    const hA = sanearHoraProgramadaBackend_(a.hora_programada);
    const evtA = String(a.evento || '').trim();
    const evtAU = evtA.toUpperCase();
    if (['EVIDENCIAS_REEMPLAZADAS', 'CAMBIO_ESTADO_ADMIN', 'CANCELACION_ADMIN', 'SUBSANACION_EVIDENCIAS'].includes(evtAU) && !fA && !String(a.tecnico_id || '').trim()) {
      continue;
    }
    const prev = ultimaAsignacionPorTicket[tid];
    const esMismoLote = prev && Math.abs(tsA - ultimaTsPorTicket[tid]) <= 2000 && evtA === String(prev.evento || '') && fA === sanearFechaProgramadaBackend_(prev.fecha_programada) && hA === sanearHoraProgramadaBackend_(prev.hora_programada);
    if (ultimaTsPorTicket[tid] === undefined || (!esMismoLote && tsA >= ultimaTsPorTicket[tid])) {
      ultimaTsPorTicket[tid] = tsA;
      ultimaAsignacionPorTicket[tid] = {
        evento: evtA,
        fecha_programada: fA,
        hora_programada: hA,
        tecnicosNom: a.tecnico_nombre ? String(a.tecnico_nombre).split(',').map(s => s.trim()).filter(Boolean) : [],
        tecnicosId: a.tecnico_id ? String(a.tecnico_id).split(/[,;\s]+/).map(s => s.trim()).filter(Boolean) : [],
        tecnico_nombre: a.tecnico_nombre || '',
        tecnico_id: a.tecnico_id || ''
      };
    } else if (esMismoLote) {
      if (a.tecnico_nombre) {
        String(a.tecnico_nombre).split(',').map(s => s.trim()).filter(Boolean).forEach(n => {
          if (!prev.tecnicosNom.includes(n)) prev.tecnicosNom.push(n);
        });
      }
      if (a.tecnico_id) {
        String(a.tecnico_id).split(/[,;\s]+/).map(s => s.trim()).filter(Boolean).forEach(id => {
          if (!prev.tecnicosId.includes(id)) prev.tecnicosId.push(id);
        });
      }
      prev.tecnico_nombre = prev.tecnicosNom.join(', ');
      prev.tecnico_id = prev.tecnicosId.join(', ');
    }
  }

  const tickets = tableCachedO1_('Tickets', 120) || [];
  const mapaZ = typeof mapaZonasEntidades_ === 'function' ? mapaZonasEntidades_() : null;
  let catalogoMateriales = [];
  try {
    catalogoMateriales = (typeof catalogoActivo_ === 'function' ? catalogoActivo_('Materiales') : null) || tableCachedO1_('Materiales', 300) || [];
  } catch (eMat) {
    catalogoMateriales = [];
  }

  const mapCatMat = {};
  catalogoMateriales.forEach(function(m) {
    const mid = m.material_id || m.id;
    if (mid) mapCatMat[String(mid).trim().toUpperCase()] = m;
    if (m.nombre) mapCatMat[String(m.nombre).trim().toLowerCase()] = m;
  });

  const despachos = [];
  let totalEnCola = 0;
  tickets.forEach(function(t) {
    if (!t || !t.ticket_id) return;
    const tid = String(t.ticket_id).trim();
    const asig = ultimaAsignacionPorTicket[tid];

    let listaMateriales = [];
    const matsRaw = t.materiales;
    if (matsRaw) {
      try {
        listaMateriales = typeof matsRaw === 'string' ? JSON.parse(matsRaw) : matsRaw;
      } catch (e) {
        listaMateriales = [];
      }
    }
    if (!Array.isArray(listaMateriales)) listaMateriales = [];

    const actUpper = String(t.actividad_nombre || '').toUpperCase();
    const descUpper = String(t.descripcion || '').toUpperCase();
    const esRetiro =
      descUpper.indexOf('RETIRO BODEGA') >= 0 ||
      actUpper.indexOf('DESINSTAL') >= 0 ||
      listaMateriales.some(function(m) {
        return m && (m.es_retiro || m.id === 'RETIRO-BODEGA' || String(m.unidad || '').toUpperCase() === 'RETIRO');
      });

    // Fecha programada desde asignación o desde el propio ticket
    const fProgRaw = (asig && asig.fecha_programada) || t.fecha_programada;
    const fProg = sanearFechaProgramadaBackend_(fProgRaw) || (esRetiro ? (fechaInicio || strHoy) : '');

    const est = String(t.estado || '').trim();
    const estUpper = est.toUpperCase();

    if ((listaMateriales.length > 0 || esRetiro) && !['CERRADO', 'CANCELADO'].includes(estUpper)) {
      totalEnCola++;
    }

    // Filtros por modo operativo (Alistamiento D+1, Hoy, En Cola o Historial)
    if (modo === 'cola' || modo === 'todos') {
      if (['CERRADO', 'CANCELADO'].includes(estUpper)) return;
    } else if (modo === 'rango' || modo === 'historial') {
      if (estUpper === 'CANCELADO') return;
      const fCheck = fProg || sanearFechaProgramadaBackend_(t.fecha_creacion);
      if (fechaInicio && (!fCheck || fCheck < fechaInicio || fCheck > fechaFin)) return;
    } else {
      if (!fProg) return;
      if (!esRetiro && (fProg < fechaInicio || fProg > fechaFin)) return;
      if (esRetiro && fProgRaw && (fProg < fechaInicio || fProg > fechaFin)) return;
      if (estUpper !== 'PROGRAMADO' && !(esRetiro && ['CREADO', 'PENDIENTE'].includes(estUpper))) return;
    }

    if (esRetiro && listaMateriales.length === 0) {
      listaMateriales = [{ id: 'RETIRO-BODEGA', nombre: 'RETIRO EN SITIO: Materiales / equipos por recibir en Bodega', cantidad: 1, unidad: 'RETIRO', es_retiro: true }];
    }

    // Solo incluir tickets con requerimiento de materiales o retiro a Bodega (D-09 / RF-01)
    if (listaMateriales.length === 0) return;

    const materialesEnriquecidos = listaMateriales.map(function(m) {
      const mid = m.id ? String(m.id).trim().toUpperCase() : '';
      const mnom = m.nombre ? String(m.nombre).trim().toLowerCase() : '';
      const cat = mapCatMat[mid] || mapCatMat[mnom];
      const rawOrigUnd = String(m.unidad || (cat ? (cat.unidad || cat.unidad_medida || '') : '')).toUpperCase().trim();
      const rawUnd = rawOrigUnd || (/cable|fibra/i.test(m.nombre || (cat && cat.nombre) || '') ? 'MTS' : 'UND');
      const canonUnd = (rawUnd === 'M' || rawUnd === 'MT' || rawUnd === 'METROS' || rawUnd === 'METRO') ? 'MTS'
        : ((rawUnd === 'U' || rawUnd === 'UN' || rawUnd === 'UNID' || rawUnd === 'UNIDAD' || rawUnd === 'UNIDADES' || rawUnd === 'UND.') ? 'UND'
        : ((rawUnd === 'KITS' || rawUnd === 'JUEGO') ? 'KIT' : (rawUnd || 'UND')));
      return {
        id: m.id || (cat ? (cat.material_id || cat.id) : ''),
        nombre: m.nombre || (cat ? cat.nombre : 'Material'),
        cantidad: Number(m.cantidad || 1),
        unidad: canonUnd,
        es_retiro: !!(m.es_retiro || mid === 'RETIRO-BODEGA')
      };
    });

    const tecNom = (asig && asig.tecnico_nombre) || t.tecnico_nombre || (esRetiro ? 'PENDIENTE ASIGNAR CUADRILLA' : 'Sin asignar');
    const tecId = (asig && asig.tecnico_id) || t.tecnico_id || '';
    const hProg = sanearHoraProgramadaBackend_((asig && asig.hora_programada) || t.hora_programada) || (esRetiro ? 'Por agendar' : '');
    const actNom = t.actividad_nombre || t.tipo_solicitud || 'Actividad Técnica';
    const desc = t.descripcion || '';
    const zonaEnr = (mapaZ && typeof asignarZonaTicket_ === 'function') ? asignarZonaTicket_(t, mapaZ) : (t.zona || t.zona_sede || '');

    // DTO Despacho con metadatos para visualización completa y tarjeta global
    despachos.push({
      ticket_id: tid,
      codigo: t.codigo || tid,
      estado: est,
      es_retiro: esRetiro,
      entidad_id: t.entidad_id || '',
      entidad_nombre: t.entidad_nombre || t.nombre_entidad || '',
      tipo_entidad: t.tipo_entidad || '',
      tipo_ticket: t.tipo_ticket || '',
      prioridad: t.prioridad || 'Media',
      zona: zonaEnr || t.zona || t.zona_sede || '',
      municipio: t.municipio || '',
      fecha_creacion: t.fecha_creacion || '',
      actividad_nombre: actNom,
      descripcion: desc,
      proposito: actNom + (desc ? ' — ' + desc : ''),
      fecha_programada: fProg,
      hora_programada: hProg,
      tecnico_id: tecId,
      tecnico_nombre: tecNom,
      materiales: materialesEnriquecidos,
      cantidad_total_materiales: materialesEnriquecidos.reduce(function(sum, item) {
        return sum + (Number(item.cantidad) || 0);
      }, 0)
    });
  });

  let totalEquiposUnd = 0;
  let totalMetrosCable = 0;
  const setTecnicos = {};
  despachos.forEach(function(d) {
    (d.materiales || []).forEach(function(m) {
      if (!m.es_retiro) {
        const cant = Number(m.cantidad) || 0;
        const und = String(m.unidad || '').toUpperCase().trim();
        if (und === 'MTS' || und === 'METROS' || und === 'M') {
          totalMetrosCable += cant;
        } else {
          totalEquiposUnd += cant;
        }
      }
    });
    if (d.tecnico_id) {
      String(d.tecnico_id).split(/[,;\s]+/).map(function(s) { return s.trim(); }).filter(Boolean).forEach(function(id) {
        setTecnicos[id] = true;
      });
    } else if (d.tecnico_nombre && d.tecnico_nombre !== 'Sin asignar' && d.tecnico_nombre !== 'PENDIENTE ASIGNAR CUADRILLA') {
      String(d.tecnico_nombre).split(',').map(function(s) { return s.trim(); }).filter(Boolean).forEach(function(n) {
        setTecnicos[n] = true;
      });
    }
  });

  const resBaseBod = serializarParaCliente_({
    exito: true,
    modo: modo,
    fecha_filtro_inicio: fechaInicio,
    fecha_filtro_fin: fechaFin,
    despachos: despachos,
    total_despachos: despachos.length,
    total_con_materiales: despachos.length,
    total_en_cola: totalEnCola,
    total_unidades: totalEquiposUnd,
    total_metros: totalMetrosCable,
    total_tecnicos: Object.keys(setTecnicos).length
  });
  try {
    if (bodCacheKey && typeof cachePutGrandes_ === 'function') cachePutGrandes_(bodCacheKey, resBaseBod, 300);
  } catch (_) {}
  return Object.assign({}, resBaseBod, { alerta_material_email: !!u.alerta_material_email });
}

/**
 * Reporta la falta de material para un ticket agendado (RF-09 / §7.2).
 * Cambia el estado a PENDIENTE_REPROGRAMACION y registra trazabilidad inmutable en Asignaciones y Registro_Cambios.
 *
 * @param {string} ticketId Identificador del ticket
 * @param {string} motivo Explicación obligatoria de la falta de material
 * @return {Object} Resultado de la operación
 */
function reportarFaltaMaterial(ticketId, motivo) {
  let ctxNotif = null;
  const res = conLock_(function() {
    const u = permitir_(['BODEGA', 'ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION']);
    ticketId = String(ticketId || '').trim();
    motivo = String(motivo || '').trim();

    if (!ticketId) throw new Error('ID de ticket requerido.');
    if (!motivo) throw new Error('El motivo de falta de material es obligatorio.');

    const t = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
    if (!t) throw new Error('Ticket ' + ticketId + ' no encontrado.');

    const estActual = String(t.estado || '').trim();
    const estValidos = ['Programado', 'Pendiente', 'Creado', 'POSPONER', 'EN_ESPERA'];
    if (estValidos.indexOf(estActual) === -1) {
      throw new Error('Solo se puede reportar falta de material en tickets activos (actual: ' + estActual + ').');
    }

    validarTransicion(estActual, 'PENDIENTE_REPROGRAMACION', u.rol);

    // Localizar la última programación completa para preservar cuadrilla y fecha/hora en el registro append-only
    const ultInfoBod = (typeof obtenerUltimaProgramacionTicketO1_ === 'function')
      ? obtenerUltimaProgramacionTicketO1_(ticketId)
      : { ultFechaProg: '', ultHoraProg: '', tecIds: [], tecNombres: [] };

    // 1. Append-only en Asignaciones con UUID
    append_('Asignaciones', {
      asignacion_id: Utilities.getUuid(),
      ticket_id: ticketId,
      evento: 'FALTA_MATERIAL',
      fecha_programada: ultInfoBod.ultFechaProg || t.fecha_programada || '',
      hora_programada: ultInfoBod.ultHoraProg || t.hora_programada || '',
      tecnico_id: (ultInfoBod.tecIds && ultInfoBod.tecIds.join(', ')) || t.tecnico_id || '',
      tecnico_nombre: (ultInfoBod.tecNombres && ultInfoBod.tecNombres.join(', ')) || t.tecnico_nombre || '',
      estado_visita: 'Falta Material',
      observacion: '[FALTA DE MATERIAL BODEGA]: ' + motivo,
      puntos_otorgados: 0,
      evidencias_url: '',
      creado_por: u.email,
      fecha_registro: new Date()
    });

    // 2. Actualizar estado en Tickets mediante el ORM canónico update_
    update_('Tickets', t._row, {
      estado: 'PENDIENTE_REPROGRAMACION',
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    });

    // 3. Trazabilidad en Registro_Cambios
    audit_(u, 'Tickets', ticketId, 'FALTA_MATERIAL', 'estado', estActual, 'PENDIENTE_REPROGRAMACION', motivo);

    // 4. Invalidar caché de programación y tablas operativas
    if (typeof sincronizarCacheTicketsMutacion_ === 'function') {
      sincronizarCacheTicketsMutacion_(true);
    } else if (typeof invalidarCacheProgramacion_ === 'function') {
      invalidarCacheProgramacion_();
    }

    ctxNotif = { ticketId: ticketId, motivo: motivo, u: u };
    return {
      exito: true,
      mensaje: 'Falta de material reportada con éxito para el ticket ' + ticketId + '.',
      ticket_id: ticketId,
      nuevo_estado: 'PENDIENTE_REPROGRAMACION'
    };
  });

  // 5. Despachar alerta por correo fuera del ScriptLock
  if (ctxNotif && typeof notificarFaltaMaterial_ === 'function') {
    try {
      notificarFaltaMaterial_(ctxNotif.ticketId, ctxNotif.motivo, ctxNotif.u);
    } catch (eNotif) {
      console.warn('Advertencia despachando alerta de falta de material:', eNotif);
    }
  }
  return res;
}

/**
 * RF-08 / §7.3 — Obtiene la preferencia personal de recepción de correos de despacho del usuario actual.
 */
function obtenerPreferenciaBodega() {
  const u = permitir_(['BODEGA', 'ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION', 'SOPORTE', 'NOC', 'TECNICO']);
  return {
    exito: true,
    email: u.email,
    alerta: !!u.alerta_material_email
  };
}

/**
 * RF-08 / §7.3 — Guarda la preferencia personal de recepción de correos en Usuarios.alerta_material_email.
 *
 * @param {boolean|Object} alerta Booleano o { alerta: boolean }
 */
function guardarPreferenciaBodega(alerta) {
  return conLock_(function() {
    const u = permitir_(['BODEGA', 'ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION', 'SOPORTE', 'NOC', 'TECNICO']);
    const valBool = (typeof alerta === 'object' && alerta !== null) ? !!alerta.alerta : !!alerta;
    const nuevoValor = valBool ? 'SI' : 'NO';

    const reg = leerFilaPorIdO1_('Usuarios', 'email', u.email) || (tableCachedO1_('Usuarios', 300) || []).find(function(r) {
      return String(r.email || '').trim().toLowerCase() === String(u.email || '').trim().toLowerCase();
    });
    if (!reg) throw new Error('Registro de usuario no encontrado en la hoja Usuarios.');

    const valorAnterior = String(reg.alerta_material_email || 'NO').trim().toUpperCase() || 'NO';
    update_('Usuarios', reg._row, { alerta_material_email: nuevoValor });
    audit_(u, 'Usuarios', u.email, 'PREFERENCIA_ALERTAS_INAPP', 'alerta_material_email', valorAnterior, nuevoValor, 'Cambio de preferencia personal de alertas In-App y navegador');

    if (typeof invalidarCacheUsuario_ === 'function') {
      invalidarCacheUsuario_(u.email);
    }
    if (typeof invalidarCacheGrandes_ === 'function') {
      invalidarCacheGrandes_('rows_admin_v1_Usuarios');
    }

    return {
      exito: true,
      alerta: valBool,
      valor: nuevoValor
    };
  });
}

/**
 * RF-10 / §7.4 — Obtiene la configuración de roles destinatarios de alertas de falta de material.
 */
function obtenerConfigNotificacionesBodega() {
  permitir_(['ADMIN', 'BODEGA', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION']);
  const rolesDefault = ['PROGRAMACION', 'ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'];
  try {
    const filas = tableCachedO1_('Config_Notificaciones', 300) || [];
    const rRoles = filas.find(function(x) { return String(x.clave || '').trim() === 'notif_falta_material_roles'; });
    const rActiva = filas.find(function(x) { return String(x.clave || '').trim() === 'notif_falta_material_activa'; });
    const roles = rRoles
      ? (String(rRoles.valor || '').split(',').map(function(s) { return s.trim().toUpperCase(); }).filter(Boolean))
      : rolesDefault;
    const activa = rActiva ? String(rActiva.valor || 'SI').trim().toUpperCase() !== 'NO' : true;
    return { exito: true, roles: roles, activa: activa };
  } catch (e) {
    // Si la hoja aún no ha sido creada, retorna valores por defecto seguros
    return { exito: true, roles: rolesDefault, activa: true };
  }
}

/**
 * RF-10 / §7.4 — Guarda la delegación de roles destinatarios en Config_Notificaciones (solo ADMIN).
 *
 * @param {Object} cfg { roles: Array<string>, activa: boolean }
 */
function guardarConfigNotificacionesBodega(cfg) {
  return conLock_(function() {
    const u = permitir_(['ADMIN']);
    cfg = cfg || {};
    const rolesArr = Array.isArray(cfg.roles)
      ? [...new Set(cfg.roles.map(function(r) { return String(r || '').trim().toUpperCase(); }).filter(function(r) { return ROLES.includes(r); }))]
      : ['PROGRAMACION', 'ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'];
    const rolesStr = rolesArr.join(',');
    const activaStr = cfg.activa === false ? 'NO' : 'SI';

    // Asegurar que la hoja Config_Notificaciones exista
    const ss = ss_();
    let sh = ss.getSheetByName('Config_Notificaciones');
    if (!sh) {
      sh = ss.insertSheet('Config_Notificaciones');
      const cols = HEADERS.Config_Notificaciones || ['clave', 'valor', 'fecha_actualizacion', 'actualizado_por'];
      sh.appendRow(cols);
      try { sh.setFrozenRows(1); } catch (_) {}
      sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#0d6efd').setFontColor('#ffffff');
      limpiarMemRowsCache_('Config_Notificaciones', true, true);
    }

    const ahora = new Date();
    const upsertClave = function(clave, valor) {
      const ex = leerFilaPorIdO1_('Config_Notificaciones', 'clave', clave);
      if (ex && ex._row) {
        update_('Config_Notificaciones', ex._row, {
          valor: valor,
          fecha_actualizacion: ahora,
          actualizado_por: u.email
        });
      } else {
        append_('Config_Notificaciones', {
          clave: clave,
          valor: valor,
          fecha_actualizacion: ahora,
          actualizado_por: u.email
        });
      }
    };

    upsertClave('notif_falta_material_roles', rolesStr);
    upsertClave('notif_falta_material_activa', activaStr);
    limpiarMemRowsCache_('Config_Notificaciones', false, true);
    invalidarVersionEstado_();
    audit_(u, 'Config_Notificaciones', 'notif_falta_material_roles', 'ACTUALIZACION_CONFIG', 'valor', '', rolesStr + ' (activa=' + activaStr + ')', 'Delegación de destinatarios de alerta de Bodega');

    return {
      exito: true,
      roles: rolesArr,
      activa: activaStr === 'SI'
    };
  });
}
