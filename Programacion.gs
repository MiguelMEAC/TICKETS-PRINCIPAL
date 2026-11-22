function listarProgramacion() {
  const u = usuario_();
  const esTecnico = u && u.rol === 'TECNICO';
  const esBodega = u && u.rol === 'BODEGA';
  const miTecId = esTecnico ? tecnicoIdPorEmail_(u.email) : null;

  if (esTecnico && !miTecId) {
    return serializarParaCliente_({ tickets: [], asignaciones: {}, traza_por_ticket: {}, bitacora_despacho: [] });
  }

  if (!esTecnico) {
    try {
      const cacheKey = esBodega ? 'prog_bodega_chunked' : 'prog_default_chunked';
      const hit = typeof cacheGetGrandes_ === 'function' ? cacheGetGrandes_(cacheKey) : null;
      if (hit) return hit;
    } catch (e) {}
  }

  const hoy = new Date();
  const manana = new Date(hoy.getTime() + 86400000);
  const strHoy = Utilities.formatDate(hoy, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const strManana = Utilities.formatDate(manana, Session.getScriptTimeZone(), 'yyyy-MM-dd');

  let asignaciones = rows_('Asignaciones');
  if (esTecnico) {
    asignaciones = asignaciones.filter(a => {
      const tid = String(a.tecnico_id || '');
      return tid.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId);
    });
  }
  
  const infoProgramacion = {};
  const trazaPorTicket = {};
  
  asignaciones.forEach(a => {
    if (!a.ticket_id) return;
    const fProg = sanearFechaProgramadaBackend_(a.fecha_programada);
    const hProg = sanearHoraProgramadaBackend_(a.hora_programada);

    if (!trazaPorTicket[a.ticket_id]) {
      trazaPorTicket[a.ticket_id] = [];
    }

    trazaPorTicket[a.ticket_id].push({
      evento: a.evento || 'ASIGNACION',
      fecha_programada: fProg,
      hora_programada: hProg,
      tecnico_id: a.tecnico_id || '',
      tecnico_nombre: a.tecnico_nombre || '',
      estado_visita: a.estado_visita || 'Por Confirmar',
      observacion: a.observacion || '',
      creado_por: a.creado_por || '',
      fecha_registro: a.fecha_registro
    });

    const prev = infoProgramacion[a.ticket_id];
    if (!prev || new Date(a.fecha_registro) > new Date(prev.ultima_fecha_mod)) {
      infoProgramacion[a.ticket_id] = {
        fecha_programada: fProg || (prev && prev.fecha_programada) || '',
        hora_programada: hProg || (prev && prev.hora_programada) || '',
        tecnicos: a.tecnico_nombre ? [a.tecnico_nombre] : ((prev && prev.tecnicos) || []),
        estado_visita: a.estado_visita || 'Por Confirmar',
        evento: a.evento || '',
        observacion: a.observacion || '',
        creado_por: a.creado_por || '',
        ultima_fecha_mod: a.fecha_registro
      };
    } else if (new Date(a.fecha_registro).getTime() === new Date(prev.ultima_fecha_mod).getTime()) {
      if (!prev.tecnicos) prev.tecnicos = [];
      if (a.tecnico_nombre && !prev.tecnicos.includes(a.tecnico_nombre)) {
        prev.tecnicos.push(a.tecnico_nombre);
      }
    }
  });

  const ultimasAsignaciones = {};
  Object.keys(infoProgramacion).forEach(k => {
    const inf = infoProgramacion[k];
    const fP = sanearFechaProgramadaBackend_(inf.fecha_programada);
    const hP = sanearHoraProgramadaBackend_(inf.hora_programada);
    ultimasAsignaciones[k] = {
      fecha_programada: fP || '',
      hora_programada: hP || '',
      tecnico_nombre: (inf.tecnicos || []).join(', '),
      estado_visita: inf.estado_visita || 'Por Confirmar',
      evento: inf.evento || '',
      observacion: inf.observacion || '',
      creado_por: inf.creado_por || '',
      ultima_fecha_mod: inf.ultima_fecha_mod
    };
  });

  // Retener todas las órdenes de trabajo activas en el parque (Creado, Pendiente, Programado, Auditar, Cerrado)
  let tickets = rows_('Tickets').filter(t => {
    if (t.estado === 'Cancelado') return false;
    return true;
  });

  if (esTecnico) {
    const setTkIds = new Set(asignaciones.map(a => String(a.ticket_id || '').trim()));
    tickets = tickets.filter(t => {
      const tid = String(t.tecnico_id || '');
      const enTk = tid.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId);
      const enAsig = setTkIds.has(String(t.ticket_id || '').trim());
      return enTk || enAsig;
    });
  }

  tickets.sort((a, b) => {
    const orden = { 'Creado': 1, 'Pendiente': 2, 'Programado': 3, 'Auditar': 4, 'Cerrado': 5 };
    const pA = orden[a.estado] || 99;
    const pB = orden[b.estado] || 99;
    if (pA !== pB) return pA - pB;
    return new Date(b.fecha_creacion || 0) - new Date(a.fecha_creacion || 0);
  });

  tickets.forEach(t => {
    const as = ultimasAsignaciones[t.ticket_id];
    if (as) {
      t.tecnico_asignado = as.tecnico_nombre;
      t.fecha_programada = as.fecha_programada;
      t.hora_programada = as.hora_programada;
      t.estado_visita = as.estado_visita || (t.estado === 'Programado' ? 'Por Confirmar' : '');
      t.ultima_observacion_visita = as.observacion || '';
      t.ultimo_evento = as.evento || '';
    } else if (t.estado === 'Programado') {
      t.estado_visita = 'Por Confirmar';
    }
  });

  if (tickets.length > 0) {
    const mapaZ = mapaZonasEntidades_();
    tickets.forEach(t => {
      t.zona = asignarZonaTicket_(t, mapaZ);
      if (tipoTicketInferido_(t) !== 'INTERNO' && t.entidad_id) {
        const objC = mapaZ[String(t.tipo_entidad || 'CLIENTE').toUpperCase() + '_' + t.entidad_id];
        if (objC && typeof objC === 'object') {
          if (!t.latitud && objC.latitud) t.latitud = objC.latitud;
          if (!t.longitud && objC.longitud) t.longitud = objC.longitud;
        }
      }
    });

    // BLOQUE 2.2: teléfono y contacto de respaldo ANTES de serializar y de cachear,
    // para que el payload cacheado ya traiga telefono_entidad, telefono_respaldo, etc.
    const mapaTels = mapaTelefonosEntidades_();
    tickets.forEach(t => {
      const c = datosContactoTicket_(t, mapaTels);
      t.telefono_entidad = c.telefono;
      t.telefono_respaldo = c.telefono_respaldo;
      t.contacto_respaldo_nombre = c.contacto_respaldo_nombre;
      t.contacto_respaldo_cargo = c.contacto_respaldo_cargo;
    });

    // Enriquecer puntos_otorgados si vienen en 0 o vacíos (herencia dinámica de Actividades cacheadas)
    try {
      const actsProg = (typeof catalogoActivo_ === 'function' ? catalogoActivo_('Actividades') : null) || rows_('Actividades');
      const normP_ = v => String(v == null ? '' : v).trim().toLowerCase();
      const mapaActsProg = {};
      actsProg.forEach(a => {
        const v = Number(a.valor || 0);
        if (a.actividad_id) mapaActsProg['id_' + normP_(a.actividad_id)] = v;
        if (a.nombre_actividad) mapaActsProg['nom_' + normP_(a.nombre_actividad)] = v;
        if (a.nombre) mapaActsProg['nom_' + normP_(a.nombre)] = v;
      });
      tickets.forEach(t => {
        if ((!t.puntos_otorgados || Number(t.puntos_otorgados) === 0) && tipoTicketInferido_(t) !== 'INTERNO') {
          const actId = normP_(t.actividad_id);
          const actNom = normP_(t.actividad_nombre);
          const pts = mapaActsProg['id_' + actId] !== undefined ? mapaActsProg['id_' + actId] : mapaActsProg['nom_' + actNom];
          if (pts !== undefined && pts > 0) {
            t.puntos_otorgados = pts;
          }
        }
      });
    } catch (errPts) {
      console.error('Error enriqueciendo puntos en listarProgramacion:', errPts);
    }
  }

  // Traza cronológica de las últimas 50 interacciones de despacho
  const bitacoraDespacho = asignaciones.slice(-50).reverse().map(a => {
    return {
      asignacion_id: a.asignacion_id,
      ticket_id: a.ticket_id,
      evento: a.evento || 'OPERACION',
      fecha_programada: sanearFechaProgramadaBackend_(a.fecha_programada),
      hora_programada: sanearHoraProgramadaBackend_(a.hora_programada),
      tecnico_nombre: a.tecnico_nombre || '',
      estado_visita: a.estado_visita || '',
      observacion: a.observacion || '',
      creado_por: a.creado_por || '',
      fecha_registro: a.fecha_registro
    };
  });

  const salida = serializarParaCliente_({
     tickets: (typeof proyectarTicketsPorRol_ === 'function') ? proyectarTicketsPorRol_(tickets, u) : tickets,
     asignaciones: ultimasAsignaciones,
     traza_por_ticket: trazaPorTicket,
     bitacora_despacho: esTecnico ? [] : bitacoraDespacho
  });
  if (!esTecnico) {
    try {
      if (typeof cachePutGrandes_ === 'function') {
        cachePutGrandes_(esBodega ? 'prog_bodega_chunked' : 'prog_default_chunked', salida, 300);
      }
    } catch (e) {}
  }
  return salida;
}

function invalidarCacheProgramacion_() {
  try {
    if (typeof invalidarCacheGrandes_ === 'function') {
      invalidarCacheGrandes_('prog_default_chunked');
      invalidarCacheGrandes_('prog_bodega_chunked');
    }
    CacheService.getScriptCache().removeAll(['prog_default']);
  } catch (e) {}
}

function programarTicket(d) {
  let payloadNotif = null;
  const resultado = conLock_(() => {
    const u = permitir_(['ADMIN','PROGRAMACION','JEFE_SOPORTE','JEFE_NOC']);
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', d.ticketId) || rows_('Tickets').find(x => x.ticket_id === d.ticketId);
    if (!ticket) throw Error('Ticket no encontrado: ' + d.ticketId);
    if (['Cerrado', 'Cancelado'].includes(ticket.estado)) throw Error('El ticket ya está ' + ticket.estado + ' y no puede ser programado.');
    if (ticket.estado === 'Auditar') {
      throw Error('Ticket en Auditoría: La orden ' + ticket.ticket_id + ' ya fue ejecutada en campo y se encuentra en revisión de auditoría. Para despachar una nueva cuadrilla, el supervisor debe rechazarla en Auditoría hacia Pendiente de Reprogramación.');
    }
    if (!d.fecha || !d.hora || !d.tecnicoIds?.length) throw Error('Fecha, hora y técnicos son obligatorios.');
    validarTransicion(ticket.estado, 'Programado', u.rol);

    // Resolver zona de la orden
    const mapaZ = mapaZonasEntidades_();
    const zonaTicket = asignarZonaTicket_(ticket, mapaZ);
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const ztNorm = norm(zonaTicket);

    const tecs = rows_('Tecnicos');
    const normEst = String(ticket.estado || '').toUpperCase();
    const esReprog = (ticket.estado !== 'Creado') || normEst.includes('REPROGRAMA') || normEst.includes('PENDIENTE') || normEst.includes('ESPERA') || normEst.includes('POSP');
    const evento = esReprog ? 'REPROGRAMADO' : 'PROGRAMADO';
    const advertenciasFueraZona = [];

    d.tecnicoIds.forEach(id => {
      const tec = tecs.find(x => x.tecnico_id === id);
      if (!tec) throw Error('Técnico inválido: ' + id);

      const zTec = String(tec.zona_cobertura || tec.zona || '').trim();
      const zcNorm = norm(zTec);
      const esMismaZona = (!ztNorm || ztNorm === 'sin zona' || ztNorm === 'general' || ztNorm === 'interna') || (zcNorm && (zcNorm.includes(ztNorm) || ztNorm.includes(zcNorm)));

      let obsAsig = String(d.observacion || '').trim();
      if (!esMismaZona) {
        const advTxt = '[ADVERTENCIA: Técnico ' + tec.nombre + ' asignado fuera de su zona (' + (zTec || 'Sin Zona') + ') vs Orden (' + (zonaTicket || 'Sin Zona') + ')]';
        advertenciasFueraZona.push(advTxt);
        obsAsig = obsAsig ? (obsAsig + ' ' + advTxt) : advTxt;
      }

      // Trazabilidad Inmutable: se genera un NUEVO registro de asignación
      // sin sobreescribir ni alterar los intentos o filas previas del ticket.
      append_('Asignaciones', {
        asignacion_id: Utilities.getUuid(),
        ticket_id: ticket.ticket_id,
        evento: evento,
        fecha_programada: d.fecha,
        hora_programada: d.hora,
        tecnico_id: tec.tecnico_id,
        tecnico_nombre: tec.nombre,
        estado_visita: 'Por Confirmar',
        observacion: obsAsig,
        puntos_otorgados: 0,
        evidencias_url: '',
        creado_por: u.email,
        fecha_registro: new Date()
      });
    });

    update_('Tickets', ticket._row, {
      estado: 'Programado',
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    });

    const detalleAudit = advertenciasFueraZona.length > 0 ? advertenciasFueraZona.join(' | ') : 'Programación guardada.';
    audit_(u, 'Tickets', ticket.ticket_id, evento, '', ticket.estado, 'Programado', detalleAudit);

    invalidarCacheProgramacion_();

    if (typeof notificarProgramacionTicket_ === 'function') {
      const tecIdPrincipal = d.tecnicoIds[0];
      const tecPrincipal = tecs.find(x => x.tecnico_id === tecIdPrincipal);
      let listaMats = [];
      try {
        listaMats = typeof ticket.materiales === 'string' ? JSON.parse(ticket.materiales) : (ticket.materiales || []);
      } catch (_) {}
      payloadNotif = {
        ticketId: ticket.ticket_id,
        datos: {
          tecnico_nombre: tecPrincipal ? tecPrincipal.nombre : '',
          tecnico_email: tecPrincipal ? (tecPrincipal.email || tecPrincipal.correo || '') : '',
          fecha: d.fecha,
          hora: d.hora,
          actividad: ticket.actividad_nombre || ticket.tipo_solicitud || '',
          descripcion: ticket.descripcion || '',
          materiales: listaMats
        }
      };
    }

    return {
      ok: true,
      advertenciasFueraZona: advertenciasFueraZona
    };
  });

  // Efecto secundario de notificación diferido fuera del ScriptLock para liberación micro-atómica
  if (payloadNotif && typeof notificarProgramacionTicket_ === 'function') {
    try {
      notificarProgramacionTicket_(payloadNotif.ticketId, payloadNotif.datos);
    } catch (eNotif) {
      console.warn('Advertencia despachando notificación de programación:', eNotif);
    }
  }
  return resultado;
}


function posponerTicket(ticketId, datos) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','PROGRAMACION','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']);
    const t = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId) || rows_('Tickets').find(x => x.ticket_id === ticketId);
    if (!t || ['Cerrado', 'Cancelado'].includes(t.estado)) throw Error('El ticket ya está cerrado o cancelado, no se puede posponer.');

    // Retrocompatible: string = motivo simple; objeto = avance parcial en terreno
    const d = (typeof datos === 'object' && datos !== null) ? datos : { motivoPendiente: String(datos || ''), seAsistio: false };
    const estadoDestino = (d.estadoDestino && String(d.estadoDestino).toUpperCase().includes('POSPONER')) ? 'POSPONER' : 'EN_ESPERA';
    validarTransicion(t.estado, estadoDestino, u.rol);

    const seAsistio = (d.seAsistio === true || String(d.seAsistio).toUpperCase() === 'SI' || d.seAsistio === 'SI');
    const eventoVisita = seAsistio ? 'VISITA_PARCIAL_PENDIENTE' : 'POSPOSICION_PREVENTIVA';

    let nuevasEvidenciasUrls = [];
    if (Array.isArray(d.evidencias) && d.evidencias.length) {
      nuevasEvidenciasUrls = guardarEvidencias_(d.evidencias, t.ticket_id);
    } else if (typeof d.evidenciasUrl === 'string' && d.evidenciasUrl.trim()) {
      nuevasEvidenciasUrls = [d.evidenciasUrl.trim()];
    }
    const evNuevasStr = nuevasEvidenciasUrls.join('\n');
    const fotosPrevias = String(t.evidencias_url || '').trim();
    const fotosActualizadas = (fotosPrevias && evNuevasStr) ? (fotosPrevias + '\n' + evNuevasStr) : (evNuevasStr || fotosPrevias);

    let motivoFinal = '';
    if (seAsistio) {
      motivoFinal = '[VISITA PARCIAL EN TERRENO] Avance: ' + (d.laboresRealizadas || 'Labores reportadas en sitio') + ' | Quedó pendiente: ' + (d.motivoPendiente || d.motivo || 'Pendiente por culminar');
    } else {
      motivoFinal = '[POSPOSICIÓN PREVENTIVA / EN ESPERA] Motivo: ' + (d.motivoPendiente || d.motivo || 'Actividad pospuesta sin desplazamiento (pendiente reprogramar)');
    }

    // Regla de Negocio: Historial Inmutable (Multi-fila).
    // Se congela/preserva la fila de asignación con el técnico y la fecha/hora que estaban agendados,
    // registrando el informe de labores realizadas o motivo de posposición y fotos de soporte.
    const asigs = rows_('Asignaciones').filter(x => x.ticket_id === t.ticket_id);
    const progs = asigs.filter(x => x.evento === 'PROGRAMADO' || x.evento === 'REPROGRAMADO');

    if (progs.length > 0) {
      progs.sort((a, b) => new Date(b.fecha_registro) - new Date(a.fecha_registro));
      const ultFecha = new Date(progs[0].fecha_registro).getTime();
      const ultimos = progs.filter(x => Math.abs(new Date(x.fecha_registro).getTime() - ultFecha) < 5000 && x.tecnico_id);
      const listaCongelar = ultimos.length > 0 ? ultimos : [progs[0]];

      listaCongelar.forEach(prog => {
        append_('Asignaciones', {
          asignacion_id: Utilities.getUuid(),
          ticket_id: t.ticket_id,
          evento: eventoVisita,
          fecha_programada: prog.fecha_programada || '',
          hora_programada: prog.hora_programada || '',
          tecnico_id: prog.tecnico_id || '',
          tecnico_nombre: prog.tecnico_nombre || '',
          estado_visita: estadoDestino,
          observacion: motivoFinal,
          puntos_otorgados: 0,
          evidencias_url: evNuevasStr,
          creado_por: u.email,
          fecha_registro: new Date()
        });
      });
    } else {
      append_('Asignaciones', {
        asignacion_id: Utilities.getUuid(),
        ticket_id: t.ticket_id,
        evento: eventoVisita,
        fecha_programada: '',
        hora_programada: '',
        tecnico_id: '',
        tecnico_nombre: '',
        estado_visita: estadoDestino,
        observacion: motivoFinal,
        puntos_otorgados: 0,
        evidencias_url: evNuevasStr,
        creado_por: u.email,
        fecha_registro: new Date()
      });
    }

    update_('Tickets', t._row, {
      estado: estadoDestino,
      evidencias_url: fotosActualizadas,
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    });

    audit_(u, 'Tickets', t.ticket_id, eventoVisita, 'estado', t.estado, estadoDestino, motivoFinal);
    invalidarCacheProgramacion_();
    return { ok: true, evento: eventoVisita, estado: estadoDestino };
  });
}

/**
 * Confirmación de visita por llamada/contacto previo:
 * Marca la visita como 'Confirmada' (Verde) en Asignaciones sin alterar la fecha/hora.
 */
function confirmarVisitaTicket(ticketId, datos) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','PROGRAMACION','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']);
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId) || rows_('Tickets').find(x => x.ticket_id === ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    if (ticket.estado !== 'Programado') throw new Error('Solo se pueden confirmar visitas de tickets en estado Programado.');

    const asigs = rows_('Asignaciones').filter(x => x.ticket_id === ticket.ticket_id);
    let ultFechaProg = '';
    let ultHoraProg = '';
    let tecIds = [];
    let tecNombres = [];

    const progs = asigs.filter(x => x.evento === 'PROGRAMADO' || x.evento === 'REPROGRAMADO');
    if (progs.length > 0) {
      progs.sort((a, b) => new Date(b.fecha_registro) - new Date(a.fecha_registro));
      const ultFecha = new Date(progs[0].fecha_registro).getTime();
      const ultimos = progs.filter(x => Math.abs(new Date(x.fecha_registro).getTime() - ultFecha) < 5000 && x.tecnico_id);
      ultFechaProg = progs[0].fecha_programada || '';
      ultHoraProg = progs[0].hora_programada || '';
      tecIds = [...new Set(ultimos.map(x => x.tecnico_id))];
      tecNombres = [...new Set(ultimos.map(x => x.tecnico_nombre))];
    }

    const obsTexto = (datos && datos.observacion ? String(datos.observacion).trim() : (typeof datos === 'string' ? String(datos).trim() : ''));
    const contactoTexto = (datos && datos.contacto ? String(datos.contacto).trim() : '');
    const obsFinal = obsTexto || (contactoTexto ? ('Confirmado con: ' + contactoTexto) : 'Visita confirmada.');

    append_('Asignaciones', {
      asignacion_id: Utilities.getUuid(),
      ticket_id: ticket.ticket_id,
      evento: 'VISITA_CONFIRMADA',
      fecha_programada: ultFechaProg,
      hora_programada: ultHoraProg,
      tecnico_id: tecIds.join(', '),
      tecnico_nombre: tecNombres.join(', '),
      estado_visita: 'Confirmada',
      observacion: obsFinal,
      puntos_otorgados: 0,
      evidencias_url: '',
      creado_por: u.email,
      fecha_registro: new Date()
    });

    audit_(u, 'Tickets', ticket.ticket_id, 'VISITA_CONFIRMADA', 'estado_visita', 'Por Confirmar', 'Confirmada', obsFinal);
    invalidarCacheProgramacion_();
    return { ok: true, estado_visita: 'Confirmada' };
  });
}

/**
 * Novedad de visita (Amarillo / Por Confirmar):
 * Registra que el cliente no contestó o solicitó reconfirmar más tarde.
 */
function marcarNovedadVisitaTicket(ticketId, datos) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','PROGRAMACION','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']);
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId) || rows_('Tickets').find(x => x.ticket_id === ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    if (ticket.estado !== 'Programado') throw new Error('Solo se pueden registrar novedades en tickets en estado Programado.');

    const asigs = rows_('Asignaciones').filter(x => x.ticket_id === ticket.ticket_id);
    let ultFechaProg = '';
    let ultHoraProg = '';
    let tecIds = [];
    let tecNombres = [];

    const progs = asigs.filter(x => x.evento === 'PROGRAMADO' || x.evento === 'REPROGRAMADO');
    if (progs.length > 0) {
      progs.sort((a, b) => new Date(b.fecha_registro) - new Date(a.fecha_registro));
      const ultFecha = new Date(progs[0].fecha_registro).getTime();
      const ultimos = progs.filter(x => Math.abs(new Date(x.fecha_registro).getTime() - ultFecha) < 5000 && x.tecnico_id);
      ultFechaProg = progs[0].fecha_programada || '';
      ultHoraProg = progs[0].hora_programada || '';
      tecIds = [...new Set(ultimos.map(x => x.tecnico_id))];
      tecNombres = [...new Set(ultimos.map(x => x.tecnico_nombre))];
    }

    const motivo = String((datos && (datos.motivo || datos.observacion)) || '').trim() || 'Novedad en confirmación de visita.';

    append_('Asignaciones', {
      asignacion_id: Utilities.getUuid(),
      ticket_id: ticket.ticket_id,
      evento: 'VISITA_NOVEDAD',
      fecha_programada: ultFechaProg,
      hora_programada: ultHoraProg,
      tecnico_id: tecIds.join(', '),
      tecnico_nombre: tecNombres.join(', '),
      estado_visita: 'Por Confirmar',
      observacion: motivo,
      puntos_otorgados: 0,
      evidencias_url: '',
      creado_por: u.nombre || u.email,
      fecha_registro: new Date()
    });

    audit_(u, 'Tickets', ticket.ticket_id, 'VISITA_NOVEDAD', 'estado_visita', 'Confirmada', 'Por Confirmar', motivo);
    invalidarCacheProgramacion_();
    return { ok: true, estado_visita: 'Por Confirmar' };
  });
}

function cancelarActividadAdmin(asignacionId, motivo) {
  return conLock_(() => {
    const usuario = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','SOPORTE','NOC']);
    const asignacion = rows_('Asignaciones').find(a => a.asignacion_id === asignacionId);
    if (!asignacion) throw new Error('Actividad no encontrada.');
    append_('Asignaciones', { asignacion_id: Utilities.getUuid(), ticket_id: asignacion.ticket_id, evento: 'CANCELACION_ACTIVIDAD_ADMIN', fecha_programada: asignacion.fecha_programada, hora_programada: asignacion.hora_programada, tecnico_id: asignacion.tecnico_id, tecnico_nombre: asignacion.tecnico_nombre, estado_visita: 'Cancelado', observacion: motivo || '', puntos_otorgados: 0, evidencias_url: '', creado_por: usuario.email, fecha_registro: new Date() });
    audit_(usuario, 'Asignaciones', asignacionId, 'CANCELACION_ACTIVIDAD_ADMIN', '', '', '', motivo || 'Actividad cancelada');
    invalidarCacheProgramacion_();
    return { ok: true };
  });
}

function sanearHoraProgramadaBackend_(h) {
  if (!h) return '';
  if (h instanceof Date) {
    return Utilities.formatDate(h, Session.getScriptTimeZone(), 'HH:mm');
  }
  let str = String(h).trim();
  str = str.replace(/1899-12-30[ T]?/g, '').trim();
  const mRange = str.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
  if (mRange) return mRange[1] + ' - ' + mRange[2];
  const m = str.match(/(\d{1,2}:\d{2})/);
  return m ? m[1] : str;
}

function sanearFechaProgramadaBackend_(f) {
  if (!f) return '';
  if (f instanceof Date) {
    if (f.getFullYear() <= 1900) return '';
    return Utilities.formatDate(f, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  let str = String(f).trim();
  if (str.indexOf('1899-12-30') >= 0) return '';
  const m = str.match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : str;
}
