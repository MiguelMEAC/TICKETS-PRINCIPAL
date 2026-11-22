/**
 * Tickets_CicloVida.gs — Máquina de estados, auditoría, cierres y aprobaciones de tickets.
 * Módulo desacoplado de Tickets (SRP). Transiciones auditadas y consistentes con WORKFLOW.
 */

function cerrarTicket(d) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
    const ticket = rows_('Tickets').find(x => x.ticket_id === d.ticketId);
    if (!ticket) throw Error('Ticket no cerrable.');
    // B1.4: el flujo obliga a pasar por 'Auditar' antes de 'Cerrado' (solo ADMIN exenta).
    if (u.rol !== 'ADMIN' && ticket.estado !== 'Auditar') throw Error('Solo se puede cerrar un ticket en estado Auditar. Estado actual: ' + ticket.estado);
    validarTransicion(ticket.estado, 'Cerrado', u.rol);

    // 1. Obtener técnicos asignados
    let rawTecIds = Array.isArray(d.tecnicoIds) ? d.tecnicoIds.filter(Boolean) : (d.tecnicoIds ? [d.tecnicoIds] : []);
    let tecIds = [...new Set(rawTecIds.flatMap(x => String(x || '').split(/[,;\s]+/)).map(s => s.trim()).filter(Boolean))];
    if (!tecIds.length) {
      // Fallback: buscar en Asignaciones los técnicos asignados en la última programación
      const asigs = rows_('Asignaciones').filter(x => x.ticket_id === ticket.ticket_id);
      const progs = asigs.filter(x => x.evento === 'PROGRAMADO' || x.evento === 'REPROGRAMADO' || x.evento === 'AUDITORIA_SOLICITADA');
      if (progs.length > 0) {
        progs.sort((a, b) => new Date(b.fecha_registro) - new Date(a.fecha_registro));
        const ultFecha = new Date(progs[0].fecha_registro).getTime();
        const ultimos = progs.filter(x => Math.abs(new Date(x.fecha_registro).getTime() - ultFecha) < 5000 && x.tecnico_id);
        tecIds = [...new Set(ultimos.flatMap(x => String(x.tecnico_id || '').split(/[,;\s]+/)).map(s => s.trim()).filter(Boolean))];
      }
      if (!tecIds.length) {
        const activos = asigs.filter(x => (x.estado_visita === 'Programado' || x.estado_visita === 'Por Confirmar' || x.estado_visita === 'Confirmada' || x.estado_visita === 'Auditar') && x.tecnico_id);
        tecIds = [...new Set(activos.flatMap(x => String(x.tecnico_id || '').split(/[,;\s]+/)).map(s => s.trim()).filter(Boolean))];
      }
      if (!tecIds.length && ticket.tecnico_id) {
        tecIds = [...new Set(String(ticket.tecnico_id || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean))];
      }
    }
    if (!tecIds.length) throw Error('El ticket no tiene técnicos asignados para registrar el cierre.');

    // 2. Cálculo de puntos por actividad (usando reglas de negocio centralizadas)
    const normId = v => String(v == null ? '' : v).trim();
    const tip = rows_('Actividades').find(x => normId(x.actividad_id) === normId(ticket.actividad_id) || (x.nombre_actividad && normId(x.nombre_actividad) === normId(ticket.actividad_nombre)));
    let entidadObj = null;
    if (ticket.tipo_entidad === 'CLIENTE') {
      entidadObj = rows_('Clientes').find(c => normId(c.cliente_id) === normId(ticket.entidad_id));
    } else if (ticket.tipo_entidad === 'ESCUELA') {
      entidadObj = rows_('Escuelas').find(e => normId(e.codigo_dane || e.escuela_id) === normId(ticket.entidad_id));
    }
    const puntos = calcularPuntosTipologia_(tip, ticket.tipo_ticket, entidadObj);

    // 3. Subir evidencias a Drive
    const urls = guardarEvidencias_(d.evidencias || [], ticket.ticket_id);
    const tecs = rows_('Tecnicos');

    // 4. Formatear fecha de actividad y rango horario de ejecución
    const fechaAct = d.fechaActividad || d.fechaVisita || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    let horaRango = '';
    if (d.horaLlegada && d.horaFin) {
      horaRango = String(d.horaLlegada).trim() + ' - ' + String(d.horaFin).trim();
    } else {
      horaRango = String(d.horaFin || d.horaLlegada || d.horaVisita || '').trim();
    }

    // 5. Registrar evento de CIERRE en Asignaciones (inmutable, append-only)
    tecIds.forEach(id => {
      const tec = tecs.find(x => x.tecnico_id === id);
      if (!tec) throw Error('Técnico inválido: ' + id);
      append_('Asignaciones', {
        asignacion_id: Utilities.getUuid(),
        ticket_id: ticket.ticket_id,
        evento: 'CIERRE',
        fecha_programada: fechaAct,
        hora_programada: horaRango,
        tecnico_id: tec.tecnico_id,
        tecnico_nombre: tec.nombre,
        estado_visita: 'Cerrado',
        observacion: d.observacionCierre || '',
        puntos_otorgados: puntos,
        evidencias_url: urls.join('\n'),
        creado_por: u.email,
        fecha_registro: new Date()
      });
    });

    // 6. Actualizar estado y puntos en Tickets
    update_('Tickets', ticket._row, {
      estado: 'Cerrado',
      puntos_otorgados: puntos * tecIds.length,
      evidencias_url: urls.join('\n'),
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    });

    invalidarPuntajesTecnicos_();
    invalidarCacheProgramacion_();
    audit_(u, 'Tickets', ticket.ticket_id, 'CIERRE', 'estado', ticket.estado, 'Cerrado', 'Puntos por técnico: ' + puntos + (horaRango ? ' (' + horaRango + ')' : ''));
    return {
      ok: true,
      puntosPorTecnico: puntos,
      urls: urls
    };
  });
}

function cancelarTicketAdmin(ticketId, motivo, evidencias) {
  return conLock_(() => {
    const usuario = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','SOPORTE','NOC']);
    const ticket = rows_('Tickets').find(t => t.ticket_id === ticketId);
    if (!ticket) throw new Error('Ticket no encontrado.');
    const urls = guardarEvidencias_(Array.isArray(evidencias) ? evidencias : [], ticketId);
    update_('Tickets', ticket._row, { estado: 'Cancelado', puntos_otorgados: 0, actualizado_por: usuario.email, fecha_actualizacion: new Date() });
    append_('Asignaciones', { asignacion_id: Utilities.getUuid(), ticket_id: ticketId, evento: 'CANCELACION_ADMIN', fecha_programada: '', hora_programada: '', tecnico_id: '', tecnico_nombre: '', estado_visita: 'Cancelado', observacion: motivo || '', puntos_otorgados: 0, evidencias_url: urls.join('\n'), creado_por: usuario.email, fecha_registro: new Date() });
    audit_(usuario, 'Tickets', ticketId, 'CANCELACION_ADMIN', 'estado', ticket.estado, 'Cancelado', motivo || 'Cancelación administrativa');
    invalidarPuntajesTecnicos_();
    invalidarCacheProgramacion_();
    return { ok: true };
  });
}

// ===== BLOQUE B2 — Flujo de auditoría (estado: Programado -> Auditar -> Cerrado/Programado) =====

// 2.1 El técnico marca el ticket como atendido y lo envía a auditoría.
function marcarComoAuditar(ticketId, datos) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','TECNICO']);
    // Retrocompatible: string = comentario (firma antigua); objeto = payload del
    // formulario de cierre-para-auditar (fechaActividad, horaLlegada, horaFin,
    // observacionCierre, evidencias).
    const d = (datos && typeof datos === 'object') ? datos : { observacionCierre: String(datos || '') };
    const ticket = rows_('Tickets').find(x => x.ticket_id === ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    validarTransicion(ticket.estado, 'Auditar', u.rol);

    // Evidencias del formulario -> Drive (mismo flujo probado de cerrarTicket).
    const urls = guardarEvidencias_(Array.isArray(d.evidencias) ? d.evidencias : [], ticketId);
    const evidenciasNuevas = urls.join('\n');

    // Rango "HH:MM - HH:MM" (mismo formato que formatearFechaHoraHist_).
    const horaLlegada = String(d.horaLlegada || '').trim();
    const horaFin = String(d.horaFin || '').trim();
    const rangoHora = (horaLlegada && horaFin) ? (horaLlegada + ' - ' + horaFin) : (horaLlegada || horaFin || '');

    update_('Tickets', ticket._row, {
      estado: 'Auditar',
      // Si el técnico adjuntó fotos nuevas reemplazan las anteriores (rechazo ->
      // re-atención); si no adjuntó, se conservan las previas.
      evidencias_url: evidenciasNuevas || String(ticket.evidencias_url || ''),
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    });

    // Preservar cuadrilla/técnico asignado previamente para registrar en la trazabilidad
    const asigsPrevias = rows_('Asignaciones').filter(x => x.ticket_id === ticket.ticket_id);
    let tecIdAud = ticket.tecnico_id || '';
    let tecNomAud = ticket.tecnico_nombre || '';
    if (!tecNomAud && asigsPrevias.length) {
      const ultProg = asigsPrevias.slice().reverse().find(a => a.tecnico_nombre);
      if (ultProg) {
        tecIdAud = ultProg.tecnico_id || '';
        tecNomAud = ultProg.tecnico_nombre || '';
      }
    }

    // Historial inmutable (append-only) en Asignaciones
    append_('Asignaciones', {
      asignacion_id: Utilities.getUuid(),
      ticket_id: ticket.ticket_id,
      evento: 'AUDITORIA_SOLICITADA',
      fecha_programada: String(d.fechaActividad || '').trim(),
      hora_programada: rangoHora,
      tecnico_id: tecIdAud,
      tecnico_nombre: tecNomAud,
      estado_visita: 'Auditar',
      observacion: String(d.observacionCierre || '').trim() || 'Tecnico marco como atendido.',
      puntos_otorgados: 0,
      evidencias_url: evidenciasNuevas,
      creado_por: u.email,
      fecha_registro: new Date()
    });

    audit_(u, 'Tickets', ticket.ticket_id, 'AUDITORIA_SOLICITADA', 'estado', ticket.estado, 'Auditar', String(d.observacionCierre || '').trim() || 'Atendido por tecnico.');
    invalidarCacheProgramacion_();
    return { ok: true };
  });
}

// 2.2 El jefe o programación aprueba la auditoría: cierra el ticket y liquida los puntos preestablecidos.
function aprobarTicketJefe(ticketId, puntos, feedback) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
    const ticket = rows_('Tickets').find(x => x.ticket_id === ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    validarTransicion(ticket.estado, 'Cerrado', u.rol);

    // 1. Técnicos asignados (misma lógica de fallback que cerrarTicket)
    const asigs = rows_('Asignaciones').filter(x => x.ticket_id === ticket.ticket_id);
    let tecIds = [];
    const progs = asigs.filter(x => x.evento === 'PROGRAMADO' || x.evento === 'REPROGRAMADO' || x.evento === 'AUDITORIA_SOLICITADA');
    if (progs.length > 0) {
      progs.sort((a, b) => new Date(b.fecha_registro) - new Date(a.fecha_registro));
      const ultFecha = new Date(progs[0].fecha_registro).getTime();
      const ultimos = progs.filter(x => Math.abs(new Date(x.fecha_registro).getTime() - ultFecha) < 5000 && x.tecnico_id);
      tecIds = [...new Set(ultimos.flatMap(x => String(x.tecnico_id || '').split(/[,;\s]+/)).map(s => s.trim()).filter(Boolean))];
    }
    if (!tecIds.length) {
      const activos = asigs.filter(x => (x.estado_visita === 'Programado' || x.estado_visita === 'Por Confirmar' || x.estado_visita === 'Confirmada' || x.estado_visita === 'Auditar') && x.tecnico_id);
      tecIds = [...new Set(activos.flatMap(x => String(x.tecnico_id || '').split(/[,;\s]+/)).map(s => s.trim()).filter(Boolean))];
    }
    if (!tecIds.length && ticket.tecnico_id) {
      tecIds = [...new Set(String(ticket.tecnico_id || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean))];
    }
    if (!tecIds.length) throw Error('El ticket no tiene técnicos asignados para la aprobación.');

    // 2. Puntos por actividad (heredados automáticamente de la tipificación oficial y reglas de negocio)
    const normId = v => String(v == null ? '' : v).trim();
    const tip = rows_('Actividades').find(x => normId(x.actividad_id) === normId(ticket.actividad_id) || (x.nombre_actividad && normId(x.nombre_actividad) === normId(ticket.actividad_nombre)));
    let entidadObj = null;
    if (ticket.tipo_entidad === 'CLIENTE') {
      entidadObj = rows_('Clientes').find(c => normId(c.cliente_id) === normId(ticket.entidad_id));
    } else if (ticket.tipo_entidad === 'ESCUELA') {
      entidadObj = rows_('Escuelas').find(e => normId(e.codigo_dane || e.escuela_id) === normId(ticket.entidad_id));
    }
    let pts = calcularPuntosTipologia_(tip, ticket.tipo_ticket, entidadObj);
    if (pts > 0 && puntos !== undefined && puntos !== null && puntos !== '') {
      const ptsReq = Number(puntos);
      if (!Number.isNaN(ptsReq) && ptsReq >= 0) pts = ptsReq;
    }

    // 3. Evento inmutable por cada técnico (append-only)
    const tecs = rows_('Tecnicos');
    tecIds.forEach(id => {
      const tec = tecs.find(x => x.tecnico_id === id);
      if (!tec) throw new Error('Técnico inválido: ' + id);
      append_('Asignaciones', {
        asignacion_id: Utilities.getUuid(),
        ticket_id: ticket.ticket_id,
        evento: 'CIERRE_AUDITADO',
        fecha_programada: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
        hora_programada: '',
        tecnico_id: tec.tecnico_id,
        tecnico_nombre: tec.nombre,
        estado_visita: 'Cerrado',
        observacion: feedback || 'Cierre auditado y aprobado.',
        puntos_otorgados: pts,
        evidencias_url: '',
        creado_por: u.email,
        fecha_registro: new Date()
      });
    });

    // 4. Cierre del ticket
    update_('Tickets', ticket._row, {
      estado: 'Cerrado',
      puntos_otorgados: pts * tecIds.length,
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    });

    audit_(u, 'Tickets', ticket.ticket_id, 'CIERRE_AUDITADO', 'estado', ticket.estado, 'Cerrado', 'Puntos por técnico: ' + pts + (feedback ? ' | ' + feedback : ''));
    invalidarPuntajesTecnicos_();
    invalidarCacheProgramacion_();
    return { ok: true, puntosPorTecnico: pts };
  });
}

// 2.3 El auditor / jefe rechaza la auditoría:
// - Caso DOCUMENTAL (falta de evidencias o soporte incompleto):
//   El ticket pasa a estado REVISOR_SOPORTE. La actividad técnica sí se ejecutó en campo.
//   No requiere reprogramación técnica. Soporte complementa fotos/datos y reenvía a auditoría.
// - Caso ACTIVIDAD INCOMPLETA EN TERRENO:
//   El ticket pasa a estado PENDIENTE_REPROGRAMACION.
//   Se congela/preserva el intento previo en Asignaciones con la fecha, técnico asignado y motivo.
//   Al reprogramar, se genera un NUEVO registro de asignación sin sobreescribir ni borrar los anteriores.
function rechazarTicketJefe(ticketId, motivo, evidenciasUrl, tipoRechazo, archivos) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
    const ticket = rows_('Tickets').find(x => x.ticket_id === ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);

    const tipo = String(tipoRechazo || '').toUpperCase().trim();
    const esDocumental = (tipo === 'DOCUMENTAL' || tipo === 'EVIDENCIAS' || tipo === 'FALTA_EVIDENCIA' || tipo === 'REVISOR_SOPORTE');
    const estadoDestino = esDocumental ? 'REVISOR_SOPORTE' : 'PENDIENTE_REPROGRAMACION';
    validarTransicion(ticket.estado, estadoDestino, u.rol);

    // Preservar la cuadrilla/técnico asignado para que quede registro histórico inmutable
    const asigs = rows_('Asignaciones').filter(x => x.ticket_id === ticket.ticket_id);
    let tecId = ticket.tecnico_id || '';
    let tecNom = ticket.tecnico_nombre || '';
    if (!tecNom && asigs.length) {
      const ultProg = asigs.slice().reverse().find(a => a.tecnico_nombre);
      if (ultProg) {
        tecId = ultProg.tecnico_id || '';
        tecNom = ultProg.tecnico_nombre || '';
      }
    }

    // Subida opcional de archivos de soporte a Google Drive en la carpeta del ticket
    let urlsArchivos = '';
    if (Array.isArray(archivos) && archivos.length > 0) {
      try {
        const guardadas = guardarEvidencias_(archivos, ticket);
        if (guardadas && guardadas.length) {
          urlsArchivos = guardadas.join('\n');
        }
      } catch (errArc) {
        Logger.log('[-] Error subiendo evidencias de rechazo a Drive: ' + errArc.message);
      }
    }
    const evFinal = [evidenciasUrl, urlsArchivos, ticket.evidencias_url].filter(Boolean).join('\n');

    const evento = esDocumental ? 'RECHAZO_DOCUMENTAL' : 'RECHAZO_ACTIVIDAD_INCOMPLETA';
    const prefijoObs = esDocumental
      ? '[RECHAZO DOCUMENTAL / FALTA EVIDENCIA - DEVOLUCIÓN A SOPORTE]: '
      : '[ACTIVIDAD INCOMPLETA EN TERRENO - REQUIERE REPROGRAMACIÓN]: ';
    const obsFinal = prefijoObs + (motivo || 'Auditoría no aprobada.');

    // Actualizar estado del ticket
    update_('Tickets', ticket._row, {
      estado: estadoDestino,
      evidencias_url: evFinal,
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    });

    // Registrar evento inmutable en Asignaciones congelando el intento previo
    const fechaHoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    append_('Asignaciones', {
      asignacion_id: Utilities.getUuid(),
      ticket_id: ticket.ticket_id,
      evento: evento,
      fecha_programada: fechaHoy,
      hora_programada: '',
      tecnico_id: tecId,
      tecnico_nombre: tecNom,
      estado_visita: estadoDestino,
      observacion: obsFinal,
      puntos_otorgados: 0,
      evidencias_url: [evidenciasUrl, urlsArchivos].filter(Boolean).join('\n'),
      creado_por: u.email,
      fecha_registro: new Date()
    });

    audit_(u, 'Tickets', ticket.ticket_id, evento, 'estado', ticket.estado, estadoDestino, obsFinal);
    invalidarCacheProgramacion_();
    return { ok: true, tipoRechazo: esDocumental ? 'DOCUMENTAL' : 'TERRENO', estado: estadoDestino };
  });
}

// 2.4 Subsanación documental por parte de Soporte tras rechazo de evidencias:
// Permite cargar fotos y notas aclaratorias para reenviar directamente a Auditoría sin alterar visitas a campo.
function subsanarEvidenciasTicket(ticketId, datos) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']);
    const ticket = rows_('Tickets').find(x => x.ticket_id === ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    if (['Cerrado', 'Cancelado'].includes(ticket.estado)) throw new Error('El ticket no puede ser subsanado en su estado actual.');
    validarTransicion(ticket.estado, 'Auditar', u.rol);

    const d = (datos && typeof datos === 'object') ? datos : { notas: String(datos || '') };
    let nuevasUrls = [];
    if (Array.isArray(d.evidencias) && d.evidencias.length) {
      nuevasUrls = guardarEvidencias_(d.evidencias, ticketId);
    } else if (typeof d.evidenciasUrl === 'string' && d.evidenciasUrl.trim()) {
      nuevasUrls = [d.evidenciasUrl.trim()];
    }

    const prevEv = String(ticket.evidencias_url || '').trim();
    const evNuevasStr = nuevasUrls.join('\n');
    const evActualizadas = (prevEv && evNuevasStr) ? (prevEv + '\n' + evNuevasStr) : (evNuevasStr || prevEv);

    update_('Tickets', ticket._row, {
      estado: 'Auditar',
      evidencias_url: evActualizadas,
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    });

    const asigs = rows_('Asignaciones').filter(x => x.ticket_id === ticket.ticket_id);
    let tecId = ticket.tecnico_id || '';
    let tecNom = ticket.tecnico_nombre || '';
    if (!tecNom && asigs.length) {
      const ultProg = asigs.slice().reverse().find(a => a.tecnico_nombre);
      if (ultProg) {
        tecId = ultProg.tecnico_id || '';
        tecNom = ultProg.tecnico_nombre || '';
      }
    }

    const obsSub = '[SUBSANACIÓN DOCUMENTAL SOPORTE]: ' + (d.notas || 'Evidencias completadas y reenviadas a auditoría.');
    const fechaHoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    append_('Asignaciones', {
      asignacion_id: Utilities.getUuid(),
      ticket_id: ticket.ticket_id,
      evento: 'SUBSANACION_EVIDENCIAS',
      fecha_programada: fechaHoy,
      hora_programada: '',
      tecnico_id: tecId,
      tecnico_nombre: tecNom,
      estado_visita: 'Auditar',
      observacion: obsSub,
      puntos_otorgados: 0,
      evidencias_url: evNuevasStr,
      creado_por: u.email,
      fecha_registro: new Date()
    });

    audit_(u, 'Tickets', ticket.ticket_id, 'SUBSANACION_EVIDENCIAS', 'estado', ticket.estado, 'Auditar', obsSub);
    invalidarCacheProgramacion_();
    return { ok: true };
  });
}

// ===== BLOQUE B3 — Administración =====

// 3.1 Cambio de estado libre restringido a ADMIN, con motivo obligatorio y WORKFLOW.
function cambiarEstadoTicketAdmin(ticketId, nuevoEstado, motivo) {
  return conLock_(() => {
    const u = permitir_(['ADMIN']);
    const ticket = rows_('Tickets').find(x => x.ticket_id === ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    const motivoTxt = String(motivo || '').trim();
    if (!motivoTxt) throw new Error('El motivo del cambio de estado es obligatorio por auditoría.');
    if (!nuevoEstado) throw new Error('El nuevo estado es obligatorio.');
    validarTransicion(ticket.estado, nuevoEstado, 'ADMIN');

    const cambiosEst = {
      estado: nuevoEstado,
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    };
    if (String(nuevoEstado).trim().toUpperCase() === 'CANCELADO') {
      cambiosEst.puntos_otorgados = 0;
    }
    update_('Tickets', ticket._row, cambiosEst);

    append_('Asignaciones', {
      asignacion_id: Utilities.getUuid(),
      ticket_id: ticket.ticket_id,
      evento: 'CAMBIO_ESTADO_ADMIN',
      fecha_programada: '',
      hora_programada: '',
      tecnico_id: '',
      tecnico_nombre: '',
      estado_visita: nuevoEstado,
      observacion: motivoTxt,
      puntos_otorgados: 0,
      evidencias_url: '',
      creado_por: u.email,
      fecha_registro: new Date()
    });

    audit_(u, 'Tickets', ticket.ticket_id, 'CAMBIO_ESTADO_ADMIN', 'estado', ticket.estado, nuevoEstado, motivoTxt);
    invalidarPuntajesTecnicos_();
    invalidarCacheProgramacion_();
    return { ok: true };
  });
}

/**
 * Actualiza la prioridad de un lote de tickets en una sola transacción atómica bajo LockService.
 * Reemplaza llamadas secuenciales lentas desde el Dashboard (M-01).
 */
function actualizarPrioridadTicketsLote(ticketIds, nuevaPrioridad, motivo) {
  return conLock_(() => {
    const u = permitir_(['ADMIN']);
    if (!Array.isArray(ticketIds) || !ticketIds.length) throw new Error('No se especificaron tickets para actualizar.');
    const normP = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const prioValida = ['Crítica', 'Alta', 'Media', 'Baja'].find(p => normP(p) === normP(nuevaPrioridad));
    if (!prioValida) throw new Error('Prioridad no válida: ' + nuevaPrioridad);

    const todosTickets = rows_('Tickets');
    const mapaTickets = {};
    todosTickets.forEach(t => { mapaTickets[String(t.ticket_id).trim()] = t; });

    let actualizados = 0;
    const ahora = new Date();
    const motivoAudit = motivo || 'Cambio masivo de prioridad desde Dashboard';

    ticketIds.forEach(id => {
      const t = mapaTickets[String(id).trim()];
      if (t && String(t.prioridad) !== prioValida) {
        update_('Tickets', t._row, {
          prioridad: prioValida,
          actualizado_por: u.email,
          fecha_actualizacion: ahora
        });
        audit_(u, 'Tickets', t.ticket_id, 'CAMBIO_PRIORIDAD_LOTE', 'prioridad', t.prioridad, prioValida, motivoAudit);
        actualizados++;
      }
    });

    if (actualizados > 0) {
      invalidarCacheProgramacion_();
    }

    return { ok: true, actualizados: actualizados, prioridad: prioValida };
  });
}

// =========================================================================
// ARCHIVADO TRANSACCIONAL AUTOMÁTICO (HOT vs COLD STORAGE)
// =========================================================================

/**
 * Ejecuta el archivado atómico de tickets cerrados o cancelados con más de 90 días de antigüedad.
 * Transfiere en bloque: Tickets -> Tickets_Historico, Asignaciones -> Asignaciones_Historico, Registro_Cambios -> Registro_Cambios_Historico.
 * 
 * Regla Inmutable: NUNCA se archivan tickets vivos (Creado, Programado, Pendiente, Auditar, PENDIENTE_REPROGRAMACION, etc.).
 * @param {Object} opts { diasAntiguedad: 90, soloSimular: false }
 */
function archivarTicketsHistoricos(opts = {}) {
  return conLock_(() => {
    const u = permitir_(['ADMIN']);
    return ejecutarArchivadoTrimestral_interno_(opts, u);
  });
}

function ejecutarArchivadoTrimestral_() {
  return conLock_(() => {
    const u = { email: 'SISTEMA_CRON_MENSUAL', rol: 'ADMIN' };
    return ejecutarArchivadoTrimestral_interno_({ diasAntiguedad: 90, soloSimular: false }, u);
  });
}

function ejecutarArchivadoTrimestral_interno_(opts, u) {
  const diasLimite = Math.max(30, Number(opts.diasAntiguedad) || 90);
  const soloSimular = !!opts.soloSimular;
  const hoyMs = new Date().getTime();
  const msPorDia = 86400000;
  const ESTADOS_ARCHIVABLES = ['CERRADO', 'CANCELADO'];

  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const shTickets = ss.getSheetByName('Tickets');
  if (!shTickets) throw new Error('No existe la hoja Tickets.');

  // Asegurar hojas históricas
  const shTicketsHist = ss.getSheetByName('Tickets_Historico') || ss.insertSheet('Tickets_Historico');
  const shAsigHist = ss.getSheetByName('Asignaciones_Historico') || ss.insertSheet('Asignaciones_Historico');
  const shCambiosHist = ss.getSheetByName('Registro_Cambios_Historico') || ss.insertSheet('Registro_Cambios_Historico');

  const tickets = rows_('Tickets') || [];
  const ticketsCandidatos = [];
  const idsCandidatos = new Set();

  tickets.forEach(t => {
    const est = String(t.estado || '').trim().toUpperCase();
    if (!ESTADOS_ARCHIVABLES.includes(est)) return; // Tickets vivos intocables

    let fRef = t.fecha_actualizacion || t.fecha_creacion;
    if (!(fRef instanceof Date) || isNaN(fRef.getTime())) {
      fRef = new Date(fRef);
    }
    if (isNaN(fRef.getTime())) return;

    const diffDias = (hoyMs - fRef.getTime()) / msPorDia;
    if (diffDias >= diasLimite) {
      ticketsCandidatos.push(t);
      idsCandidatos.add(String(t.ticket_id).trim());
    }
  });

  if (soloSimular) {
    return {
      ok: true,
      simulacion: true,
      diasLimite,
      ticketsCandidatos: ticketsCandidatos.length,
      ejemplos: ticketsCandidatos.slice(0, 5).map(t => ({ id: t.ticket_id, estado: t.estado, f: t.fecha_actualizacion }))
    };
  }

  if (ticketsCandidatos.length === 0) {
    return { ok: true, ticketsArchivados: 0, asignacionesArchivadas: 0, cambiosArchivados: 0 };
  }

  // Buscar hijas en Asignaciones y Registro_Cambios
  const asigs = rows_('Asignaciones') || [];
  const asigsCandidatas = asigs.filter(a => idsCandidatos.has(String(a.ticket_id).trim()));

  const cambios = rows_('Registro_Cambios') || [];
  const cambiosCandidatos = cambios.filter(c => idsCandidatos.has(String(c.entidad_id).trim()));

  // 1. Escribir en lotes a las hojas históricas
  const volcarLote_ = (shDestino, nombreHoja, items) => {
    if (!items.length) return;
    const cols = HEADERS[nombreHoja] || Object.keys(items[0]).filter(k => !k.startsWith('_'));
    if (shDestino.getLastRow() === 0) {
      shDestino.appendRow(cols);
      try { shDestino.setFrozenRows(1); } catch (_) {}
    }
    const matriz = items.map(item => cols.map(c => item[c] !== undefined ? item[c] : ''));
    shDestino.getRange(shDestino.getLastRow() + 1, 1, matriz.length, cols.length).setValues(matriz);
  };

  volcarLote_(shTicketsHist, 'Tickets_Historico', ticketsCandidatos);
  volcarLote_(shAsigHist, 'Asignaciones_Historico', asigsCandidatas);
  volcarLote_(shCambiosHist, 'Registro_Cambios_Historico', cambiosCandidatos);

  // 2. Eliminar filas de las hojas activas en orden descendente
  const eliminarFilasDesc_ = (shActiva, itemsEliminar) => {
    const filasDesc = itemsEliminar.map(x => x._row).filter(r => typeof r === 'number' && r >= 2).sort((a, b) => b - a);
    filasDesc.forEach(r => {
      try { shActiva.deleteRow(r); } catch (e) { Logger.log('Aviso eliminando fila ' + r + ': ' + e); }
    });
  };

  eliminarFilasDesc_(shTickets, ticketsCandidatos);
  const shAsig = ss.getSheetByName('Asignaciones');
  if (shAsig && asigsCandidatas.length) eliminarFilasDesc_(shAsig, asigsCandidatas);
  const shCambios = ss.getSheetByName('Registro_Cambios');
  if (shCambios && cambiosCandidatos.length) eliminarFilasDesc_(shCambios, cambiosCandidatos);

  // 3. Registrar auditoría en Notificaciones_Log
  try {
    append_('Notificaciones_Log', {
      notif_id: 'ARCHIVADO_' + Date.now(),
      tipo: 'ARCHIVADO_HISTORICO',
      clave: 'TRIMESTRAL',
      ticket_id: 'LOTE_' + ticketsCandidatos.length,
      destinatarios: u.email,
      estado: 'COMPLETADO',
      detalle: `Archivados: ${ticketsCandidatos.length} tickets, ${asigsCandidatas.length} asignaciones, ${cambiosCandidatos.length} cambios (> ${diasLimite} días).`,
      fecha_registro: new Date()
    });
  } catch (_) {}

  invalidarCacheProgramacion_();
  return {
    ok: true,
    ticketsArchivados: ticketsCandidatos.length,
    asignacionesArchivadas: asigsCandidatas.length,
    cambiosArchivados: cambiosCandidatos.length
  };
}

// =========================================================================
// CIERRE AUTOMÁTICO DE JORNADA A LAS 7:00 PM (PENDIENTE_REPROGRAMACION)
// =========================================================================

/**
 * Evalúa las órdenes en estado 'Programado' cuya fecha sea hoy o anterior y no hayan sido
 * atendidas en campo antes de las 7:00 PM. Pasa a 'PENDIENTE_REPROGRAMACION' para la oficina.
 */
function ejecutarCierreJornada7PM_() {
  return conLock_(() => {
    const tz = Session.getScriptTimeZone();
    const hoyStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    const uSistema = { email: 'SISTEMA_7PM_AUTO', rol: 'ADMIN' };

    const tickets = rows_('Tickets') || [];
    const asignaciones = rows_('Asignaciones') || [];
    const mapaAsig = {};
    asignaciones.forEach(a => {
      const tid = String(a.ticket_id || '').trim();
      if (!mapaAsig[tid] || (a.fecha_registro && new Date(a.fecha_registro) > new Date(mapaAsig[tid].fecha_registro))) {
        mapaAsig[tid] = a;
      }
    });

    let reasignados = 0;
    const ticketsProcesados = [];
    const ahora = new Date();

    tickets.forEach(t => {
      if (String(t.estado).trim() !== 'Programado') return;

      const asig = mapaAsig[String(t.ticket_id).trim()] || {};
      let fProg = asig.fecha_programada || t.fecha_programada;
      if (fProg instanceof Date) {
        fProg = Utilities.formatDate(fProg, tz, 'yyyy-MM-dd');
      } else {
        fProg = String(fProg || '').trim();
      }

      if (fProg && fProg <= hoyStr) {
        update_('Tickets', t._row, {
          estado: 'PENDIENTE_REPROGRAMACION',
          actualizado_por: uSistema.email,
          fecha_actualizacion: ahora
        });

        append_('Asignaciones', {
          asignacion_id: 'ASIG-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
          ticket_id: t.ticket_id,
          evento: 'CIERRE_JORNADA_7PM',
          fecha_programada: fProg,
          hora_programada: '19:00',
          tecnico_id: asig.tecnico_id || '',
          tecnico_nombre: asig.tecnico_nombre || '',
          estado_visita: 'PENDIENTE_REPROGRAMACION',
          observacion: 'Cierre de jornada 7:00 PM: Orden no culminada en campo en la fecha prevista. Retornada automáticamente a Programación.',
          puntos_otorgados: 0,
          evidencias_url: '',
          creado_por: uSistema.email,
          fecha_registro: ahora
        });

        audit_(uSistema, 'Tickets', t.ticket_id, 'CIERRE_JORNADA_7PM', 'estado', 'Programado', 'PENDIENTE_REPROGRAMACION', 'Cierre automático fin de turno 7:00 PM');

        try {
          append_('Notificaciones_Log', {
            notif_id: 'NOTIF_7PM_' + t.ticket_id + '_' + Date.now(),
            tipo: 'ALERTA_REPROGRAMACION_7PM',
            clave: 'REPROG_AUTO',
            ticket_id: t.ticket_id,
            destinatarios: 'PROGRAMACION,ADMIN',
            estado: 'PENDIENTE_WEB_PUSH',
            detalle: `Ticket ${t.ticket_id} no culminado por ${asig.tecnico_nombre || 'cuadrilla'}. Retornado a reprogramación.`,
            fecha_registro: ahora
          });
        } catch (_) {}

        reasignados++;
        ticketsProcesados.push(t.ticket_id);
      }
    });

    if (reasignados > 0) {
      invalidarCacheProgramacion_();
    }

    return { ok: true, reasignados, tickets: ticketsProcesados };
  });
}

/**
 * Instala los triggers automáticos desatendidos del sistema:
 * 1. Cierre diario a las 7:00 PM (19:00 horas).
 * 2. Archivado mensual el día 1 a las 3:00 AM.
 */
function instalarTriggersDesatendidos() {
  permitir_(['ADMIN']);
  const triggersExistentes = ScriptApp.getProjectTriggers();
  triggersExistentes.forEach(tr => {
    const fn = tr.getHandlerFunction();
    if (fn === 'ejecutarCierreJornada7PM_' || fn === 'ejecutarArchivadoTrimestral_') {
      ScriptApp.deleteTrigger(tr);
    }
  });

  ScriptApp.newTrigger('ejecutarCierreJornada7PM_')
    .timeBased()
    .atHour(19)
    .everyDays(1)
    .create();

  ScriptApp.newTrigger('ejecutarArchivadoTrimestral_')
    .timeBased()
    .onMonthDay(1)
    .atHour(3)
    .create();

  return { ok: true, mensaje: 'Triggers desatendidos instalados (7:00 PM diario y día 1 mensual).' };
}
