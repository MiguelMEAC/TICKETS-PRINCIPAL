function listarProgramacion() {
  const u = usuario_();
  let verProg = '';
  try {
    const cacheV = CacheService.getScriptCache();
    verProg = (typeof obtenerVersionEstadoSegura_ === 'function')
      ? obtenerVersionEstadoSegura_(cacheV)
      : ((cacheV && cacheV.get('version_estado')) || '');
  } catch (_) {}
  try {
    if (typeof rescatarTicketsVencidosAuto_ === 'function') {
      const resRescate = rescatarTicketsVencidosAuto_(verProg);
      if (resRescate && resRescate.reasignados > 0) {
        const cacheV2 = CacheService.getScriptCache();
        verProg = (typeof obtenerVersionEstadoSegura_ === 'function')
          ? obtenerVersionEstadoSegura_(cacheV2)
          : ((cacheV2 && cacheV2.get('version_estado')) || '');
      }
    }
  } catch (_) {}
  const esTecnico = u && u.rol === 'TECNICO';
  const esBodega = u && u.rol === 'BODEGA';
  const miTecId = esTecnico ? (u.tecnico_id || tecnicoIdPorEmail_(u.email)) : null;

  if (esTecnico && !miTecId) {
    return serializarParaCliente_({ tickets: [], asignaciones: {}, traza_por_ticket: {}, bitacora_despacho: [] });
  }

  try {
    if (!esTecnico || verProg) {
      const cacheKey = esTecnico
        ? ('prog_tec_' + verProg + '_' + miTecId)
        : (esBodega ? 'prog_bodega_chunked' : 'prog_default_chunked');
      const hit = typeof cacheGetGrandes_ === 'function' ? cacheGetGrandes_(cacheKey) : null;
      if (hit) return hit;
    }
  } catch (e) {}

  const asignaciones = tableCachedO1_('Asignaciones', 120) || [];
  const normFechaProgL = v => sanearFechaProgramadaBackend_(v);
  const normHoraProgL = v => sanearHoraProgramadaBackend_(v);
  const parseTsProgL = v => {
    if (!v) return 0;
    if (v instanceof Date) return isNaN(v.getTime()) ? 0 : v.getTime();
    const t = new Date(v).getTime();
    return isNaN(t) ? 0 : t;
  };
  const infoProgramacion = {};
  const trazaPorTicket = {};
  const historialTecPorTicket = {};
  
  asignaciones.forEach(a => {
    if (!a.ticket_id) return;
    const fProg = normFechaProgL(a.fecha_programada);
    const hProg = normHoraProgL(a.hora_programada);
    const tidKey = String(a.ticket_id).trim();

    if (!trazaPorTicket[tidKey]) {
      trazaPorTicket[tidKey] = [];
    }

    trazaPorTicket[tidKey].push({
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

    const rowTecIds = String(a.tecnico_id || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);
    const evtUpper = String(a.evento || '').trim().toUpperCase();
    if (rowTecIds.length && ['CIERRE', 'CIERRE_AUDITADO', 'AUDITORIA_SOLICITADA'].includes(evtUpper)) {
      if (!historialTecPorTicket[tidKey]) historialTecPorTicket[tidKey] = new Set();
      rowTecIds.forEach(id => historialTecPorTicket[tidKey].add(id));
    }

    const tsReg = parseTsProgL(a.fecha_registro);
    const prev = infoProgramacion[tidKey];
    const esMismoLote = prev && Math.abs(tsReg - prev._ts) <= 2000 && String(a.evento || '') === String(prev.evento || '') && fProg === String(prev.fecha_programada || '') && hProg === String(prev.hora_programada || '');
    if (!prev || (!esMismoLote && tsReg >= prev._ts)) {
      const tecIdsList = [];
      rowTecIds.forEach(id => { if (!tecIdsList.includes(id)) tecIdsList.push(id); });
      const tecNomsList = [];
      if (a.tecnico_nombre) {
        String(a.tecnico_nombre).split(',').map(s => s.trim()).filter(Boolean).forEach(n => {
          if (!tecNomsList.includes(n)) tecNomsList.push(n);
        });
      }
      const mantieneTecPrev = prev && ['EVIDENCIAS_REEMPLAZADAS', 'CAMBIO_ESTADO_ADMIN'].includes(evtUpper);
      infoProgramacion[tidKey] = {
        fecha_programada: fProg || (prev && prev.fecha_programada) || '',
        hora_programada: hProg || (prev && prev.hora_programada) || '',
        tecnicos: tecNomsList.length ? tecNomsList : ((prev && prev.tecnicos) || []),
        tecnico_ids: tecIdsList.length ? tecIdsList : (mantieneTecPrev && prev ? prev.tecnico_ids : []),
        estado_visita: a.estado_visita || 'Por Confirmar',
        evento: a.evento || '',
        observacion: a.observacion || '',
        creado_por: a.creado_por || '',
        ultima_fecha_mod: a.fecha_registro,
        _ts: tsReg
      };
    } else if (esMismoLote) {
      if (!prev.tecnicos) prev.tecnicos = [];
      if (!prev.tecnico_ids) prev.tecnico_ids = [];
      if (a.tecnico_nombre) {
        String(a.tecnico_nombre).split(',').map(s => s.trim()).filter(Boolean).forEach(n => {
          if (!prev.tecnicos.includes(n)) prev.tecnicos.push(n);
        });
      }
      rowTecIds.forEach(id => {
        if (!prev.tecnico_ids.includes(id)) prev.tecnico_ids.push(id);
      });
    }
  });

  const ultimasAsignaciones = {};
  Object.keys(infoProgramacion).forEach(k => {
    const inf = infoProgramacion[k];
    const fP = normFechaProgL(inf.fecha_programada);
    const hP = normHoraProgL(inf.hora_programada);
    ultimasAsignaciones[k] = {
      fecha_programada: fP || '',
      hora_programada: hP || '',
      tecnico_nombre: (inf.tecnicos || []).join(', '),
      tecnico_ids: (inf.tecnico_ids || []).slice(),
      estado_visita: inf.estado_visita || 'Por Confirmar',
      evento: inf.evento || '',
      observacion: inf.observacion || '',
      creado_por: inf.creado_por || '',
      ultima_fecha_mod: inf.ultima_fecha_mod
    };
  });

  // Retener todas las órdenes activas y limitar Cerrados a los 60 más recientes para acotar tamaño de payload
  const rawTickets = tableCachedO1_('Tickets', 120) || [];
  const activosProg = [];
  const cerradosProg = [];
  for (let i = 0; i < rawTickets.length; i++) {
    const rawT = rawTickets[i];
    if (!rawT) continue;
    const est = String(rawT.estado || rawT.Estado || '').trim();
    if (est === 'Cancelado') continue;
    const cloneT = Object.assign({}, rawT);
    delete cloneT._row;
    delete cloneT.Estado;
    delete cloneT.Fecha_Creacion;
    delete cloneT.Prioridad;
    delete cloneT.Evidencias_URL;
    if (est === 'Cerrado') cerradosProg.push(cloneT);
    else activosProg.push(cloneT);
  }
  if (cerradosProg.length > 60) {
    const tsCerrMap = {};
    for (let i = 0; i < cerradosProg.length; i++) {
      const tc = cerradosProg[i];
      tsCerrMap[tc.ticket_id || i] = parseTsProgL(tc.fecha_actualizacion || tc.fecha_creacion || 0);
    }
    cerradosProg.sort((a, b) => (tsCerrMap[b.ticket_id] || 0) - (tsCerrMap[a.ticket_id] || 0));
  }
  let tickets = activosProg.concat(cerradosProg.slice(0, 60));

  if (esTecnico) {
    tickets = tickets.filter(t => {
      const tkIdStr = String(t.ticket_id || '').trim();
      const ult = ultimasAsignaciones[tkIdStr];
      if (ult && Array.isArray(ult.tecnico_ids) && ult.tecnico_ids.length) {
        if (ult.tecnico_ids.includes(miTecId)) return true;
      } else {
        const tid = String(t.tecnico_id || '');
        if (tid.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId)) return true;
      }
      const estU = String(t.estado || '').trim().toUpperCase();
      if (['CERRADO', 'AUDITAR', 'REVISOR_SOPORTE'].includes(estU) && historialTecPorTicket[tkIdStr] && historialTecPorTicket[tkIdStr].has(miTecId)) {
        return true;
      }
      return false;
    });
  }

  const ORDEN_ESTADO_PROG_ = {
    'PENDIENTE_REPROGRAMACION': 1,
    'REVISOR_SOPORTE': 2,
    'DEBUILT_PENDIENTE': 2,
    'Creado': 3,
    'Pendiente': 4,
    'POSPONER': 5,
    'EN_ESPERA': 5,
    'Programado': 6,
    'Auditar': 7,
    'Cerrado': 8
  };
  const tsCreacionProg = {};
  for (let i = 0; i < tickets.length; i++) {
    const t = tickets[i];
    if (t && t.ticket_id) tsCreacionProg[t.ticket_id] = parseTsProgL(t.fecha_creacion || 0);
  }
  tickets.sort((a, b) => {
    const pA = ORDEN_ESTADO_PROG_[a.estado] || 99;
    const pB = ORDEN_ESTADO_PROG_[b.estado] || 99;
    if (pA !== pB) return pA - pB;
    return (tsCreacionProg[b.ticket_id] || 0) - (tsCreacionProg[a.ticket_id] || 0);
  });

  tickets.forEach(t => {
    const as = ultimasAsignaciones[t.ticket_id];
    const estUpperProg = String(t.estado || '').trim().toUpperCase();
    const evUpperProg = as ? String(as.evento || '').trim().toUpperCase() : '';
    const sinAgendaVigente = estUpperProg === 'PENDIENTE_REPROGRAMACION' ||
      ['CIERRE_JORNADA_7PM', 'FALTA_MATERIAL', 'FALTA_MATERIAL_BODEGA', 'RECHAZO_ACTIVIDAD_INCOMPLETA', 'RECHAZO_REPROGRAMAR', 'POSPOSICION_PREVENTIVA'].includes(evUpperProg);
    if (as) {
      t.tecnico_asignado = sinAgendaVigente ? '' : as.tecnico_nombre;
      t.fecha_programada = sinAgendaVigente ? '' : as.fecha_programada;
      t.hora_programada = sinAgendaVigente ? '' : as.hora_programada;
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

    // Enriquecer puntos_otorgados solo si están vacíos (nunca en Cancelado ni sobre 0 explícito)
    try {
      const actsProg = (typeof catalogoActivo_ === 'function' ? catalogoActivo_('Actividades') : null) || tableCachedO1_('Actividades', 300);
      const normP_ = v => String(v == null ? '' : v).trim().toLowerCase();
      const mapaActsProg = {};
      actsProg.forEach(a => {
        if (a.actividad_id) mapaActsProg['id_' + normP_(a.actividad_id)] = a;
        if (a.nombre_actividad) mapaActsProg['nom_' + normP_(a.nombre_actividad)] = a;
        if (a.nombre) mapaActsProg['nom_' + normP_(a.nombre)] = a;
      });
      tickets.forEach(t => {
        enriquecerPuntosSiFaltan_(t, () => {
          const actId = normP_(t.actividad_id);
          const actNom = normP_(t.actividad_nombre);
          return mapaActsProg['id_' + actId] !== undefined ? mapaActsProg['id_' + actId] : mapaActsProg['nom_' + actNom];
        });
      });
    } catch (errPts) {
      console.error('Error enriqueciendo puntos en listarProgramacion:', errPts);
    }
  }

  const ticketsSalida = (typeof proyectarTicketsPorRol_ === 'function') ? proyectarTicketsPorRol_(tickets, u, esTecnico) : tickets;
  const setIdsRetenidos = new Set();
  const setIdsActivos = new Set();
  ticketsSalida.forEach(t => {
    const tid = String(t.ticket_id || '').trim();
    if (!tid) return;
    setIdsRetenidos.add(tid);
    if (String(t.estado || '').trim() !== 'Cerrado') setIdsActivos.add(tid);
  });

  const ultimasAsignacionesFiltradas = {};
  Object.keys(ultimasAsignaciones).forEach(k => {
    if (setIdsRetenidos.has(String(k).trim())) {
      const clAsig = Object.assign({}, ultimasAsignaciones[k]);
      delete clAsig.tecnico_ids;
      ultimasAsignacionesFiltradas[k] = clAsig;
    }
  });
  const trazaActivosFiltrada = {};
  Object.keys(trazaPorTicket).forEach(k => {
    if (setIdsActivos.has(String(k).trim())) trazaActivosFiltrada[k] = trazaPorTicket[k];
  });

  // Traza cronológica de las últimas 50 interacciones de despacho (solo roles operativos/admin/prog)
  const bitacoraDespacho = (esTecnico || esBodega) ? [] : asignaciones.slice(-50).reverse().map(a => {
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
     tickets: ticketsSalida,
     asignaciones: ultimasAsignacionesFiltradas,
     traza_por_ticket: trazaActivosFiltrada,
     bitacora_despacho: bitacoraDespacho
  });
  try {
    if (typeof cachePutGrandes_ === 'function') {
      const verSave = verProg || (typeof invalidarVersionEstado_ === 'function' ? invalidarVersionEstado_() : '');
      if (!esTecnico || verSave) {
        const cacheKeyOut = esTecnico
          ? ('prog_tec_' + verSave + '_' + miTecId)
          : (esBodega ? 'prog_bodega_chunked' : 'prog_default_chunked');
        cachePutGrandes_(cacheKeyOut, salida, esTecnico ? 120 : 300);
      }
    }
  } catch (e) {}
  return salida;
}

function invalidarCacheProgramacion_() {
  try {
    if (typeof invalidarCacheGrandes_ === 'function') {
      invalidarCacheGrandes_('prog_default_chunked');
      invalidarCacheGrandes_('prog_bodega_chunked');
    }
  } catch (e) {}
}

function programarTicket(d) {
  let payloadNotif = null;
  const resultado = conLock_(() => {
    const u = permitir_(['ADMIN','PROGRAMACION','JEFE_SOPORTE','JEFE_NOC']);
    if (!d || typeof d !== 'object' || !d.ticketId) throw Error('Datos de programación inválidos.');
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', d.ticketId);
    if (!ticket) throw Error('Ticket no encontrado: ' + d.ticketId);
    if (['Cerrado', 'Cancelado'].includes(ticket.estado)) throw Error('El ticket ya está ' + ticket.estado + ' y no puede ser programado.');
    if (ticket.estado === 'Auditar') {
      throw Error('Ticket en Auditoría: La orden ' + ticket.ticket_id + ' ya fue ejecutada en campo y se encuentra en revisión de auditoría. Para despachar una nueva cuadrilla, el supervisor debe rechazarla en Auditoría hacia Pendiente de Reprogramación.');
    }
    const tecIdsLimpios = Array.isArray(d.tecnicoIds)
      ? [...new Set(d.tecnicoIds.map(x => String(x || '').trim()).filter(Boolean))]
      : [];
    const fechaReq = sanearFechaProgramadaBackend_(d.fecha);
    const horaReq = sanearHoraProgramadaBackend_(d.hora);
    if (!fechaReq || !/^\d{4}-\d{2}-\d{2}$/.test(fechaReq) || !horaReq || !tecIdsLimpios.length) {
      throw Error('Fecha válida (YYYY-MM-DD), hora y técnicos son obligatorios.');
    }
    validarTransicion(ticket.estado, 'Programado', u.rol);

    // Resolver zona de la orden y detectar colisiones O(1) solo contra órdenes activas Programado
    const mapaZ = mapaZonasEntidades_();
    const zonaTicket = asignarZonaTicket_(ticket, mapaZ);
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const ztNorm = norm(zonaTicket);

    const tecs = tableCachedO1_('Tecnicos', 300) || [];
    const ticketsProgSet = new Set();
    (tableCachedO1_('Tickets', 120) || []).forEach(tk => {
      if (tk && tk.ticket_id && String(tk.estado || '').trim() === 'Programado' && String(tk.ticket_id).trim() !== String(ticket.ticket_id).trim()) {
        ticketsProgSet.add(String(tk.ticket_id).trim());
      }
    });
    const asigsCached = tableCachedO1_('Asignaciones', 120) || [];
    const ultAsigPorTkProg = {};
    for (let i = 0; i < asigsCached.length; i++) {
      const a = asigsCached[i];
      if (!a || !a.ticket_id) continue;
      const tidA = String(a.ticket_id).trim();
      if (!ticketsProgSet.has(tidA)) continue;
      const evtU = String(a.evento || '').trim().toUpperCase();
      if (!['PROGRAMADO', 'REPROGRAMADO', 'VISITA_CONFIRMADA', 'VISITA_NOVEDAD'].includes(evtU)) continue;
      const tsA = a.fecha_registro ? (new Date(a.fecha_registro).getTime() || 0) : 0;
      const fA = sanearFechaProgramadaBackend_(a.fecha_programada);
      const hA = sanearHoraProgramadaBackend_(a.hora_programada);
      const prev = ultAsigPorTkProg[tidA];
      const esMismoLoteCol = prev && Math.abs(tsA - prev.ts) <= 2000 && evtU === prev.evt && fA === prev.f && hA === prev.h;
      if (!prev || (!esMismoLoteCol && tsA >= prev.ts)) {
        ultAsigPorTkProg[tidA] = { ts: tsA, evt: evtU, f: fA, h: hA, ids: [a.tecnico_id] };
      } else if (esMismoLoteCol) {
        prev.ids.push(a.tecnico_id);
      }
    }
    const colisionesAgenda = {};
    Object.keys(ultAsigPorTkProg).forEach(tidA => {
      const infoA = ultAsigPorTkProg[tidA];
      if (infoA.f === fechaReq && infoA.h === horaReq) {
        infoA.ids.forEach(rawIds => {
          String(rawIds || '').split(/[,;\s]+/).forEach(tid => {
            const k = String(tid || '').trim();
            if (k) colisionesAgenda[k] = tidA;
          });
        });
      }
    });

    const esReprog = ticket.estado !== 'Creado';
    const evento = esReprog ? 'REPROGRAMADO' : 'PROGRAMADO';
    const advertenciasFueraZona = [];
    const ahoraProg = new Date();

    const filasAsigProg = [];
    const tecsSeleccionados = [];
    tecIdsLimpios.forEach(id => {
      const tec = tecs.find(x => String(x.tecnico_id || '').trim() === id);
      if (!tec) throw Error('Técnico inválido: ' + id);
      if (String(tec.activo || 'SI').trim().toUpperCase() === 'NO') {
        throw Error('El técnico ' + (tec.nombre || id) + ' está inactivo y no puede ser programado.');
      }
      tecsSeleccionados.push(tec);

      const zTec = String(tec.zona_cobertura || tec.zona || '').trim();
      const zcNorm = norm(zTec);
      const esMismaZona = (!ztNorm || ztNorm === 'sin zona' || ztNorm === 'general' || ztNorm === 'interna') || (zcNorm && (zcNorm.includes(ztNorm) || ztNorm.includes(zcNorm)));

      let obsAsig = String(d.observacion || '').trim();
      if (!esMismaZona) {
        const advTxt = '[ADVERTENCIA: Técnico ' + tec.nombre + ' asignado fuera de su zona (' + (zTec || 'Sin Zona') + ') vs Orden (' + (zonaTicket || 'Sin Zona') + ')]';
        advertenciasFueraZona.push(advTxt);
        obsAsig = obsAsig ? (obsAsig + ' ' + advTxt) : advTxt;
      }
      if (colisionesAgenda[String(tec.tecnico_id).trim()]) {
        const advCol = '[AVISO AGENDA: ' + tec.nombre + ' ya registra ticket ' + colisionesAgenda[String(tec.tecnico_id).trim()] + ' en ' + fechaReq + ' ' + horaReq + ']';
        advertenciasFueraZona.push(advCol);
        obsAsig = obsAsig ? (obsAsig + ' ' + advCol) : advCol;
      }

      // Trazabilidad Inmutable: se genera un NUEVO registro de asignación en lote con timestamp uniforme
      filasAsigProg.push({
        asignacion_id: Utilities.getUuid(),
        ticket_id: ticket.ticket_id,
        evento: evento,
        fecha_programada: fechaReq,
        hora_programada: horaReq,
        tecnico_id: tec.tecnico_id,
        tecnico_nombre: tec.nombre,
        estado_visita: 'Por Confirmar',
        observacion: obsAsig,
        puntos_otorgados: 0,
        evidencias_url: '',
        creado_por: u.email,
        fecha_registro: ahoraProg
      });
    });
    appendLote_('Asignaciones', filasAsigProg);

    update_('Tickets', ticket._row, {
      estado: 'Programado',
      actualizado_por: u.email,
      fecha_actualizacion: ahoraProg
    });

    const detalleAudit = advertenciasFueraZona.length > 0 ? advertenciasFueraZona.join(' | ') : 'Programación guardada.';
    audit_(u, 'Tickets', ticket.ticket_id, evento, '', ticket.estado, 'Programado', detalleAudit);

    if (typeof sincronizarCacheTicketsMutacion_ === 'function') sincronizarCacheTicketsMutacion_(true);
    else invalidarCacheProgramacion_();

    if (typeof notificarProgramacionTicket_ === 'function') {
      const tecPrincipal = tecsSeleccionados[0];
      let listaMats = [];
      try {
        listaMats = typeof ticket.materiales === 'string' ? JSON.parse(ticket.materiales) : (ticket.materiales || []);
      } catch (_) {}
      payloadNotif = {
        ticketId: ticket.ticket_id,
        datos: {
          tecnico_nombre: tecsSeleccionados.map(tc => tc.nombre).filter(Boolean).join(', '),
          tecnico_email: tecPrincipal ? (tecPrincipal.email || tecPrincipal.correo || '') : '',
          fecha: fechaReq,
          hora: horaReq,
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


function obtenerUltimaProgramacionTicketO1_(ticketId) {
  const tidNorm = String(ticketId || '').trim();
  const asigs = (tableCachedO1_('Asignaciones', 120) || []).filter(x => String(x.ticket_id || '').trim() === tidNorm);
  const progs = asigs.filter(x => x.evento === 'PROGRAMADO' || x.evento === 'REPROGRAMADO');
  let ultFechaProg = '';
  let ultHoraProg = '';
  let ultimos = [];
  let tecIds = [];
  let tecNombres = [];
  if (progs.length > 0) {
    progs.sort((a, b) => new Date(b.fecha_registro) - new Date(a.fecha_registro));
    const head = progs[0];
    const ultFecha = new Date(head.fecha_registro).getTime();
    const headEvt = String(head.evento || '').trim();
    const headF = sanearFechaProgramadaBackend_(head.fecha_programada);
    const headH = sanearHoraProgramadaBackend_(head.hora_programada);
    ultimos = progs.filter(x =>
      Math.abs(new Date(x.fecha_registro).getTime() - ultFecha) <= 2000 &&
      String(x.evento || '').trim() === headEvt &&
      sanearFechaProgramadaBackend_(x.fecha_programada) === headF &&
      sanearHoraProgramadaBackend_(x.hora_programada) === headH &&
      x.tecnico_id
    );
    if (!ultimos.length) ultimos = [head];
    ultFechaProg = headF || head.fecha_programada || '';
    ultHoraProg = headH || head.hora_programada || '';
    tecIds = [...new Set(ultimos.flatMap(x => String(x.tecnico_id || '').split(/[,;\s]+/)).map(s => s.trim()).filter(Boolean))];
    tecNombres = [...new Set(ultimos.flatMap(x => String(x.tecnico_nombre || '').split(',')).map(s => s.trim()).filter(Boolean))];
  }
  return { progs, ultimos, ultFechaProg, ultHoraProg, tecIds, tecNombres };
}

function posponerTicket(ticketId, datos) {
  const uPre = permitir_(['ADMIN','PROGRAMACION','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']);
  const tPre = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
  if (!tPre || ['Cerrado', 'Cancelado'].includes(tPre.estado)) throw Error('El ticket ya está cerrado o cancelado, no se puede posponer.');

  // Retrocompatible: string = motivo simple; objeto = avance parcial en terreno
  const d = (typeof datos === 'object' && datos !== null) ? datos : { motivoPendiente: String(datos || ''), seAsistio: false };
  const estadoDestino = (d.estadoDestino && String(d.estadoDestino).toUpperCase().includes('POSPONER')) ? 'POSPONER' : 'EN_ESPERA';
  validarTransicion(tPre.estado, estadoDestino, uPre.rol);

  // Subida a Drive fuera de conLock_() para evitar bloquear transacciones globales
  let nuevasEvidenciasUrls = [];
  if (Array.isArray(d.evidencias) && d.evidencias.length) {
    nuevasEvidenciasUrls = guardarEvidencias_(d.evidencias, tPre.ticket_id);
  } else if (typeof d.evidenciasUrl === 'string' && d.evidenciasUrl.trim()) {
    const uStr = d.evidenciasUrl.trim();
    if (!/^https:\/\//i.test(uStr)) throw Error('La URL de evidencia debe iniciar con https://');
    nuevasEvidenciasUrls = [uStr];
  }

  try {
    return conLock_(() => {
      const u = permitir_(['ADMIN','PROGRAMACION','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']);
      const t = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
      if (!t || ['Cerrado', 'Cancelado'].includes(t.estado)) throw Error('El ticket ya está cerrado o cancelado, no se puede posponer.');
      validarTransicion(t.estado, estadoDestino, u.rol);

      const seAsistio = (d.seAsistio === true || String(d.seAsistio).toUpperCase() === 'SI' || d.seAsistio === 'SI');
      const eventoVisita = seAsistio ? 'VISITA_PARCIAL_PENDIENTE' : 'POSPOSICION_PREVENTIVA';

      const evNuevasStr = nuevasEvidenciasUrls.join('\n');
      const fotosPrevias = String(t.evidencias_url || '').trim();
      const fotosActualizadas = (fotosPrevias && evNuevasStr) ? (fotosPrevias + '\n' + evNuevasStr) : (evNuevasStr || fotosPrevias);

      let motivoFinal = '';
      if (seAsistio) {
        motivoFinal = '[VISITA PARCIAL EN TERRENO] Avance: ' + (d.laboresRealizadas || 'Labores reportadas en sitio') + ' | Quedó pendiente: ' + (d.motivoPendiente || d.motivo || 'Pendiente por culminar');
      } else {
        motivoFinal = '[POSPOSICIÓN PREVENTIVA / EN ESPERA] Motivo: ' + (d.motivoPendiente || d.motivo || 'Actividad pospuesta sin desplazamiento (pendiente reprogramar)');
      }

      const { progs, ultimos } = obtenerUltimaProgramacionTicketO1_(t.ticket_id);
      const ahoraPosp = new Date();
      if (progs.length > 0) {
        const listaCongelar = ultimos.length > 0 ? ultimos : [progs[0]];
        const filasCongelar = listaCongelar.map(prog => ({
          asignacion_id: Utilities.getUuid(),
          ticket_id: t.ticket_id,
          evento: eventoVisita,
          fecha_programada: sanearFechaProgramadaBackend_(prog.fecha_programada) || '',
          hora_programada: sanearHoraProgramadaBackend_(prog.hora_programada) || '',
          tecnico_id: prog.tecnico_id || '',
          tecnico_nombre: prog.tecnico_nombre || '',
          estado_visita: estadoDestino,
          observacion: motivoFinal,
          puntos_otorgados: 0,
          evidencias_url: evNuevasStr,
          creado_por: u.email,
          fecha_registro: ahoraPosp
        }));
        appendLote_('Asignaciones', filasCongelar);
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
          fecha_registro: ahoraPosp
        });
      }

      update_('Tickets', t._row, {
        estado: estadoDestino,
        evidencias_url: fotosActualizadas,
        actualizado_por: u.email,
        fecha_actualizacion: ahoraPosp
      });

      audit_(u, 'Tickets', t.ticket_id, eventoVisita, 'estado', t.estado, estadoDestino, motivoFinal);
      if (typeof sincronizarCacheTicketsMutacion_ === 'function') sincronizarCacheTicketsMutacion_(true);
      else invalidarCacheProgramacion_();
      return { ok: true, evento: eventoVisita, estado: estadoDestino };
    });
  } catch (errLockPosp) {
    if (nuevasEvidenciasUrls.length && typeof eliminarEvidenciasDrive_ === 'function') {
      try { eliminarEvidenciasDrive_(nuevasEvidenciasUrls); } catch (_) {}
    }
    throw errLockPosp;
  }
}

/**
 * Confirmación de visita por llamada/contacto previo:
 * Marca la visita como 'Confirmada' (Verde) en Asignaciones sin alterar la fecha/hora.
 */
function confirmarVisitaTicket(ticketId, datos) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','PROGRAMACION','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']);
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    if (ticket.estado !== 'Programado') throw new Error('Solo se pueden confirmar visitas de tickets en estado Programado.');

    const { ultFechaProg, ultHoraProg, tecIds, tecNombres } = obtenerUltimaProgramacionTicketO1_(ticket.ticket_id);
    const asigsTk = (tableCachedO1_('Asignaciones', 120) || []).filter(a => String(a.ticket_id || '').trim() === String(ticket.ticket_id).trim());
    const estVisitaPrev = (asigsTk.length && asigsTk[asigsTk.length - 1].estado_visita) ? String(asigsTk[asigsTk.length - 1].estado_visita) : 'Por Confirmar';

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

    audit_(u, 'Tickets', ticket.ticket_id, 'VISITA_CONFIRMADA', 'estado_visita', estVisitaPrev, 'Confirmada', obsFinal);
    if (typeof sincronizarCacheTicketsMutacion_ === 'function') sincronizarCacheTicketsMutacion_(true);
    else invalidarCacheProgramacion_();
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
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId);
    if (!ticket) throw new Error('Ticket no encontrado: ' + ticketId);
    if (ticket.estado !== 'Programado') throw new Error('Solo se pueden registrar novedades en tickets en estado Programado.');

    const { ultFechaProg, ultHoraProg, tecIds, tecNombres } = obtenerUltimaProgramacionTicketO1_(ticket.ticket_id);
    const asigsTk = (tableCachedO1_('Asignaciones', 120) || []).filter(a => String(a.ticket_id || '').trim() === String(ticket.ticket_id).trim());
    const estVisitaPrev = (asigsTk.length && asigsTk[asigsTk.length - 1].estado_visita) ? String(asigsTk[asigsTk.length - 1].estado_visita) : 'Por Confirmar';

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
      creado_por: u.email,
      fecha_registro: new Date()
    });

    audit_(u, 'Tickets', ticket.ticket_id, 'VISITA_NOVEDAD', 'estado_visita', estVisitaPrev, 'Por Confirmar', motivo);
    if (typeof sincronizarCacheTicketsMutacion_ === 'function') sincronizarCacheTicketsMutacion_(true);
    else invalidarCacheProgramacion_();
    return { ok: true, estado_visita: 'Por Confirmar' };
  });
}

function sanearHoraProgramadaBackend_(h) {
  if (!h) return '';
  if (h instanceof Date) {
    return Utilities.formatDate(h, Session.getScriptTimeZone() || 'America/Bogota', 'HH:mm');
  }
  let str = String(h).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
    const dIso = new Date(str);
    if (!isNaN(dIso.getTime())) {
      return Utilities.formatDate(dIso, Session.getScriptTimeZone() || 'America/Bogota', 'HH:mm');
    }
  }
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
    return Utilities.formatDate(f, Session.getScriptTimeZone() || 'America/Bogota', 'yyyy-MM-dd');
  }
  let str = String(f).trim();
  if (str.indexOf('1899-12-30') >= 0) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
    const dIso = new Date(str);
    if (!isNaN(dIso.getTime())) {
      if (dIso.getFullYear() <= 1900) return '';
      return Utilities.formatDate(dIso, Session.getScriptTimeZone() || 'America/Bogota', 'yyyy-MM-dd');
    }
  }
  const m = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) {
    if (Number(m[1].slice(0, 4)) <= 1900) return '';
    return m[1];
  }
  const mDmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (mDmy) {
    if (Number(mDmy[3]) <= 1900) return '';
    return mDmy[3] + '-' + mDmy[2].padStart(2, '0') + '-' + mDmy[1].padStart(2, '0');
  }
  return str;
}
