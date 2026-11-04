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
  permitir_(['BODEGA', 'ADMIN', 'PROGRAMACION', 'JEFE_SOPORTE', 'JEFE_NOC', 'SOPORTE', 'NOC']);
  const u = usuario_();
  filtros = filtros || {};

  const hoy = new Date();
  const manana = new Date(hoy.getTime() + 86400000);
  const timeZone = Session.getScriptTimeZone() || 'America/Bogota';
  const strHoy = Utilities.formatDate(hoy, timeZone, 'yyyy-MM-dd');
  const strManana = Utilities.formatDate(manana, timeZone, 'yyyy-MM-dd');

  let fechaInicio = strManana;
  let fechaFin = strManana;

  if (filtros.modo === 'hoy') {
    fechaInicio = strHoy;
    fechaFin = strHoy;
  } else if (filtros.modo === 'rango' && filtros.fechaInicio && filtros.fechaFin) {
    fechaInicio = String(filtros.fechaInicio).trim();
    fechaFin = String(filtros.fechaFin).trim();
  } else if (filtros.fechaInicio) {
    fechaInicio = String(filtros.fechaInicio).trim();
    fechaFin = filtros.fechaFin ? String(filtros.fechaFin).trim() : fechaInicio;
  }

  const asignaciones = rows_('Asignaciones') || [];
  const ultimaAsignacionPorTicket = {};
  asignaciones.forEach(function(a) {
    if (!a.ticket_id) return;
    const tid = String(a.ticket_id).trim();
    const prev = ultimaAsignacionPorTicket[tid];
    if (!prev || new Date(a.fecha_registro || 0) > new Date(prev.fecha_registro || 0)) {
      ultimaAsignacionPorTicket[tid] = a;
    }
  });

  const tickets = rows_('Tickets') || [];
  let catalogoMateriales = [];
  try {
    catalogoMateriales = rows_('Materiales') || [];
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
  tickets.forEach(function(t) {
    if (!t || !t.ticket_id) return;
    const tid = String(t.ticket_id).trim();
    const asig = ultimaAsignacionPorTicket[tid];

    // Fecha programada desde asignación o desde el propio ticket
    const fProgRaw = (asig && asig.fecha_programada) || t.fecha_programada;
    const fProg = sanearFechaProgramadaBackend_(fProgRaw);
    if (!fProg) return;

    if (fProg < fechaInicio || fProg > fechaFin) return;

    const est = String(t.estado || '').trim();
    if (est !== 'Programado' && est !== 'PENDIENTE_REPROGRAMACION') return;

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

    // Solo incluir tickets con requerimiento de materiales (D-09 / RF-01)
    if (listaMateriales.length === 0) return;

    const materialesEnriquecidos = listaMateriales.map(function(m) {
      const mid = m.id ? String(m.id).trim().toUpperCase() : '';
      const mnom = m.nombre ? String(m.nombre).trim().toLowerCase() : '';
      const cat = mapCatMat[mid] || mapCatMat[mnom];
      return {
        id: m.id || (cat ? (cat.material_id || cat.id) : ''),
        nombre: m.nombre || (cat ? cat.nombre : 'Material'),
        cantidad: Number(m.cantidad || 1),
        unidad: m.unidad || (cat ? (cat.unidad || cat.unidad_medida || 'und') : 'und')
      };
    });

    const tecNom = (asig && asig.tecnico_nombre) || t.tecnico_nombre || 'Sin asignar';
    const tecId = (asig && asig.tecnico_id) || t.tecnico_id || '';
    const hProg = sanearHoraProgramadaBackend_((asig && asig.hora_programada) || t.hora_programada) || '';
    const actNom = t.actividad_nombre || t.tipo_solicitud || 'Actividad Técnica';
    const desc = t.descripcion || '';

    // DTO Cerrado RF-04: sin teléfonos, sin coordenadas GPS, sin puntos ni cliente
    despachos.push({
      ticket_id: tid,
      codigo: t.codigo || tid,
      estado: est,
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

  return serializarParaCliente_({
    exito: true,
    fecha_filtro_inicio: fechaInicio,
    fecha_filtro_fin: fechaFin,
    despachos: despachos,
    total_despachos: despachos.length,
    total_con_materiales: despachos.length,
    alerta_material_email: !!u.alerta_material_email
  });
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
  return conLock_(function() {
    const u = permitir_(['BODEGA', 'ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION']);
    ticketId = String(ticketId || '').trim();
    motivo = String(motivo || '').trim();

    if (!ticketId) throw new Error('ID de ticket requerido.');
    if (!motivo) throw new Error('El motivo de falta de material es obligatorio.');

    const rows = rows_('Tickets') || [];
    const t = rows.find(function(r) { return String(r.ticket_id).trim() === ticketId; });
    if (!t) throw new Error('Ticket ' + ticketId + ' no encontrado.');

    const estActual = String(t.estado || '').trim();
    if (estActual !== 'Programado') {
      throw new Error('Solo se puede reportar falta de material en tickets con estado "Programado" (actual: ' + estActual + ').');
    }

    validarTransicion(estActual, 'PENDIENTE_REPROGRAMACION', u.rol);

    // Localizar la última programación para preservar técnico y fecha/hora en el registro append-only
    const asigs = (rows_('Asignaciones') || []).filter(function(a) { return String(a.ticket_id).trim() === ticketId; });
    let ultProg = null;
    if (asigs.length > 0) {
      asigs.sort(function(a, b) { return new Date(b.fecha_registro || 0) - new Date(a.fecha_registro || 0); });
      ultProg = asigs[0];
    }

    // 1. Append-only en Asignaciones con UUID
    append_('Asignaciones', {
      asignacion_id: Utilities.getUuid(),
      ticket_id: ticketId,
      evento: 'FALTA_MATERIAL',
      fecha_programada: (ultProg && ultProg.fecha_programada) || t.fecha_programada || '',
      hora_programada: (ultProg && ultProg.hora_programada) || t.hora_programada || '',
      tecnico_id: (ultProg && ultProg.tecnico_id) || t.tecnico_id || '',
      tecnico_nombre: (ultProg && ultProg.tecnico_nombre) || t.tecnico_nombre || '',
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

    // 4. Invalidar caché de programación
    if (typeof invalidarCacheProgramacion_ === 'function') {
      invalidarCacheProgramacion_();
    }

    // 5. Despachar alerta por correo a los roles configurados
    try {
      if (typeof notificarFaltaMaterial_ === 'function') {
        notificarFaltaMaterial_(ticketId, motivo, u);
      }
    } catch (eNotif) {
      console.warn('Advertencia despachando alerta de falta de material:', eNotif);
    }

    return {
      exito: true,
      mensaje: 'Falta de material reportada con éxito para el ticket ' + ticketId + '.',
      ticket_id: ticketId,
      nuevo_estado: 'PENDIENTE_REPROGRAMACION'
    };
  });
}

/**
 * RF-08 / §7.3 — Obtiene la preferencia personal de recepción de correos de despacho del usuario actual.
 */
function obtenerPreferenciaBodega() {
  const u = usuario_();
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
    const u = usuario_();
    const valBool = (typeof alerta === 'object' && alerta !== null) ? !!alerta.alerta : !!alerta;
    const nuevoValor = valBool ? 'SI' : 'NO';

    const usuarios = rows_('Usuarios') || [];
    const reg = usuarios.find(function(r) {
      return String(r.email || '').trim().toLowerCase() === String(u.email || '').trim().toLowerCase();
    });
    if (!reg) throw new Error('Registro de usuario no encontrado en la hoja Usuarios.');

    const valorAnterior = String(reg.alerta_material_email || 'NO').trim().toUpperCase() || 'NO';
    update_('Usuarios', reg._row, { alerta_material_email: nuevoValor });
    audit_(u, 'Usuarios', u.email, 'PREFERENCIA_CORREO_BODEGA', 'alerta_material_email', valorAnterior, nuevoValor, 'Cambio de preferencia personal de correos de despacho');

    if (typeof invalidarCacheUsuario_ === 'function') {
      invalidarCacheUsuario_(u.email);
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
    const filas = rows_('Config_Notificaciones') || [];
    const rRoles = filas.find(function(x) { return String(x.clave || '').trim() === 'notif_falta_material_roles'; });
    const rActiva = filas.find(function(x) { return String(x.clave || '').trim() === 'notif_falta_material_activa'; });
    const roles = rRoles && rRoles.valor
      ? String(rRoles.valor).split(',').map(function(s) { return s.trim().toUpperCase(); }).filter(Boolean)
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
      ? cfg.roles.map(function(r) { return String(r || '').trim().toUpperCase(); }).filter(function(r) { return ROLES.includes(r); })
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
    }

    const filas = rows_('Config_Notificaciones') || [];
    const ahora = new Date();

    const upsertClave = function(clave, valor) {
      const ex = filas.find(function(x) { return String(x.clave || '').trim() === clave; });
      if (ex) {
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
    audit_(u, 'Config_Notificaciones', 'notif_falta_material_roles', 'ACTUALIZACION_CONFIG', 'valor', '', rolesStr + ' (activa=' + activaStr + ')', 'Delegación de destinatarios de alerta de Bodega');

    return {
      exito: true,
      roles: rolesArr,
      activa: activaStr === 'SI'
    };
  });
}
