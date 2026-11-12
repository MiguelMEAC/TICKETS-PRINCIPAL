/**
 * Tickets_Operaciones.gs — Creación, edición operativa y registro de entidades.
 * Módulo desacoplado de Tickets (SRP). Todas las funciones operan dentro de conLock_.
 */

function crearTicket(d){
   return conLock_(()=>{
      const u=permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
      const esInterno=String(d.tipoTicket).toUpperCase()==='INTERNO';
      if(!d.actividadId)throw Error('La actividad es obligatoria.');
      if(!esInterno&&(!d.entidadId||!d.tipoEntidad))throw Error('Cliente/Escuela/Infraestructura y actividad son obligatorios.');
      const causa=String(d.causa||'').trim(),procedimiento=String(d.procedimiento||'').trim(),solucion=String(d.solucion||'').trim();
      const descripcionBreve=String(d.descripcionBreve||'').trim();
      if(esInterno){
        if(!descripcionBreve)throw Error('La descripción breve es obligatoria.');
      }else if(!causa||!procedimiento||!solucion){
        throw Error('Causa, procedimiento y solución son obligatorios.');
      }

      const esEscuela = d.tipoEntidad === 'ESCUELA';
      const esInfra = d.tipoEntidad === 'INFRAESTRUCTURA';

      let c=null;
      // Normalizacion de IDs: Sheets devuelve celdas numericas como Number y el
      // frontend envia Strings — sin String()/trim() el === falla (diagnostico Gemini).
      const normId = v => String(v == null ? '' : v).trim();
      const entidadBuscada = normId(d.entidadId);
      if(!esInterno){
        if (esEscuela) {
          c = rows_('Escuelas').find(x => normId(x.escuela_id) === entidadBuscada);
        } else if (esInfra) {
          c = rows_('Infraestructura').find(x => normId(x.infra_id) === entidadBuscada);
        } else {
          c = rows_('Clientes').find(x => normId(x.cliente_id) === entidadBuscada);
        }
      }

      const t = rows_('Actividades').find(x=>normId(x.actividad_id)===normId(d.actividadId));
      if(!t)throw Error('Actividad no válida.');
      if(!esInterno&&!c)throw Error('Cliente/Escuela/Infraestructura no válidos.');

      const categoriaActividad=esInterno?'INTERNO':String(d.tipoEntidad||'').toUpperCase();
      const tipoActividad=String(t.tipo_entidad||'').toUpperCase();
      if(tipoActividad&&tipoActividad!=='TODAS'&&tipoActividad!==categoriaActividad){
        throw Error('La actividad seleccionada no aplica a este tipo de ticket ('+categoriaActividad+').');
      }

      const dir=esInterno?'':String(c.municipio||'').trim().toLowerCase();
      const ticketsLeidos = rows_('Tickets');
      if(!esInterno){
        const exactDup = ticketsLeidos.find(x => ['Creado','Programado','Pendiente'].includes(x.estado) && normId(x.entidad_id) === entidadBuscada && normId(x.actividad_id) === normId(t.actividad_id) && String(x.direccion_servicio).trim().toLowerCase() === dir);
        if(exactDup) throw Error('Duplicado activo: Ya existe el ticket ' + exactDup.ticket_id + ' (' + (exactDup.actividad_nombre || '') + ') en estado ' + exactDup.estado + '.');

        const ticketAbierto = ticketsLeidos.find(x => ['Creado','Programado','Pendiente','Auditar'].includes(x.estado) && normId(x.entidad_id) === entidadBuscada);
        if(ticketAbierto && d.ignorarAlertaAbierto !== true && !d.forzarCreacion) {
          throw Error('ALERTA_TICKET_ABIERTO: El cliente ya cuenta con el ticket ' + ticketAbierto.ticket_id + ' en estado ' + ticketAbierto.estado + ' (' + (ticketAbierto.actividad_nombre || 'Sin tipología') + ').');
        }
      }
      const tipo=esInterno?'INTERNO':'CLIENTE', ticketId=id_(tipo==='INTERNO'?'INT-':'OR-','Tickets','ticket_id',ticketsLeidos);
      const nombreEntidad = resolverNombreEntidad_(esInterno ? 'INTERNO' : (esInfra ? 'INFRAESTRUCTURA' : (esEscuela ? 'ESCUELA' : 'CLIENTE')), c);
      const descripcion=esInterno?descripcionBreve:'CAUSA: '+causa+'\nPROCEDIMIENTO: '+procedimiento+'\nSOLUCION: '+solucion;
      const materiales=JSON.stringify(Array.isArray(d.materiales)?d.materiales:[]);
      const urls=guardarEvidencias_(Array.isArray(d.evidencias)?d.evidencias:[],ticketId);

      const personalReq = Math.max(1, Number(d.personalRequerido || 1));
      // Regla #7: Puntos calculados con validación de Fibra Óptica (mantenimiento = 0 pts, instalación = valor)
      const puntosActividad = calcularPuntosTipologia_(t, tipo, c);

      append_('Tickets',{
      ticket_id:ticketId,tipo_ticket:tipo,fecha_creacion:new Date(),
      tipo_entidad: esInterno?'INTERNO':d.tipoEntidad,
      entidad_id: esInterno?'':d.entidadId, entidad_nombre: nombreEntidad,
      actividad_id:t.actividad_id,actividad_nombre:(t.nombre_actividad||String(t.descripcion||'').slice(0,80)),
      descripcion:descripcion,direccion_servicio:dir,prioridad:d.prioridad||'Media',estado:'Creado',
      puntos_otorgados: puntosActividad,
      personal_requerido: personalReq,
      materiales:materiales,evidencias_url:urls.join('\n'),creado_por:u.email,actualizado_por:u.email,fecha_actualizacion:new Date()
    });
     audit_(u,'Tickets',ticketId,'CREACION','','','','Ticket creado.');
     invalidarCacheProgramacion_();
     return {
      ok:true,ticketId
    };
  });
}

function editarTicketAdmin(d) {
  return conLock_(() => {
    const u = permitir_(['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC']);
    const t = rows_('Tickets').find(x => x.ticket_id === d.ticketId);
    if (!t) throw new Error('Ticket no encontrado: ' + d.ticketId);
    const motivo = String(d.motivo || '').trim();
    if (!motivo) throw new Error('El motivo de la modificación es obligatorio por auditoría.');

    const esInterno = String(d.tipoTicket || t.tipo_ticket).toUpperCase() === 'INTERNO';
    const cambios = {
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    };

    // 1. Prioridad
    if (d.prioridad && String(d.prioridad) !== String(t.prioridad)) {
      audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'prioridad', t.prioridad, d.prioridad, motivo);
      cambios.prioridad = d.prioridad;
    }

    // 1.b Personal Requerido
    if (d.personalRequerido !== undefined) {
      const nuevoPersonal = Math.max(1, Number(d.personalRequerido || 1));
      const actualPersonal = Math.max(1, Number(t.personal_requerido || 1));
      if (nuevoPersonal !== actualPersonal) {
        audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'personal_requerido', actualPersonal, nuevoPersonal, motivo);
        cambios.personal_requerido = nuevoPersonal;
      }
    }

    // 2. Tipo Entidad y Entidad
    const nuevoTipoEntidad = esInterno ? 'INTERNO' : (d.tipoEntidad || t.tipo_entidad || 'CLIENTE');
    const nuevoEntidadId = esInterno ? '' : (d.entidadId !== undefined ? d.entidadId : t.entidad_id);
    // Normalizacion de IDs: celdas numericas (Number) vs String del frontend (diag. Gemini).
    const normId = v => String(v == null ? '' : v).trim();
    
    if (nuevoTipoEntidad !== t.tipo_entidad || (nuevoEntidadId && nuevoEntidadId !== t.entidad_id)) {
      let nuevoNombre = 'INTERNO';
      let dir = '';
      if (!esInterno && nuevoEntidadId) {
        let ent = null;
        if (nuevoTipoEntidad === 'ESCUELA') {
          ent = rows_('Escuelas').find(x => normId(x.escuela_id) === normId(nuevoEntidadId));
          if (ent) {
            nuevoNombre = resolverNombreEntidad_('ESCUELA', ent);
            dir = ent.municipio || '';
          }
        } else if (nuevoTipoEntidad === 'INFRAESTRUCTURA') {
          ent = rows_('Infraestructura').find(x => normId(x.infra_id) === normId(nuevoEntidadId));
          if (ent) { nuevoNombre = ent.nombre; dir = ent.municipio || ''; }
        } else {
          ent = rows_('Clientes').find(x => normId(x.cliente_id) === normId(nuevoEntidadId));
          if (ent) { nuevoNombre = ent.nombre_completo || ent.nombre; dir = ent.municipio || ''; }
        }
        if (!ent) throw new Error('La entidad seleccionada no existe.');
      }
      if (nuevoTipoEntidad !== t.tipo_entidad) {
        audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'tipo_entidad', t.tipo_entidad, nuevoTipoEntidad, motivo);
        cambios.tipo_entidad = nuevoTipoEntidad;
      }
      if (nuevoEntidadId !== t.entidad_id) {
        audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'entidad_id', t.entidad_id, nuevoEntidadId, motivo);
        cambios.entidad_id = nuevoEntidadId;
      }
      if (nuevoNombre && nuevoNombre !== t.entidad_nombre) {
        audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'entidad_nombre', t.entidad_nombre, nuevoNombre, motivo);
        cambios.entidad_nombre = nuevoNombre;
      }
      if (dir && dir.toLowerCase() !== String(t.direccion_servicio || '').toLowerCase()) {
        audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'direccion_servicio', t.direccion_servicio, dir.toLowerCase(), motivo);
        cambios.direccion_servicio = dir.toLowerCase();
      }
    }

    // 3. Actividad
    if (d.actividadId && d.actividadId !== t.actividad_id) {
      const act = rows_('Actividades').find(x => normId(x.actividad_id) === normId(d.actividadId) || (x.nombre_actividad && normId(x.nombre_actividad) === normId(d.actividadId)));
      if (!act) throw new Error('La actividad seleccionada no existe.');
      const nomAct = act.nombre_actividad || String(act.descripcion || '').slice(0, 80);
      audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'actividad_id', t.actividad_id, act.actividad_id, motivo);
      audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'actividad_nombre', t.actividad_nombre, nomAct, motivo);
      cambios.actividad_id = act.actividad_id;
      cambios.actividad_nombre = nomAct;
      if (t.estado !== 'Cerrado') {
        let entObj = null;
        if (nuevoTipoEntidad === 'CLIENTE') entObj = rows_('Clientes').find(x => normId(x.cliente_id) === normId(nuevoEntidadId));
        else if (nuevoTipoEntidad === 'ESCUELA') entObj = rows_('Escuelas').find(x => normId(x.codigo_dane || x.escuela_id) === normId(nuevoEntidadId));
        const nuevosPuntos = calcularPuntosTipologia_(act, t.tipo_ticket, entObj);
        audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'puntos_otorgados', t.puntos_otorgados, nuevosPuntos, motivo);
        cambios.puntos_otorgados = nuevosPuntos;
      }
    }

    // 4. Descripción (Causa, Procedimiento, Solución o Descripción breve)
    let nuevaDesc = '';
    if (esInterno) {
      nuevaDesc = String(d.descripcionBreve || d.descripcion || '').trim();
    } else if (d.causa !== undefined || d.procedimiento !== undefined || d.solucion !== undefined) {
      nuevaDesc = 'CAUSA: ' + String(d.causa || '').trim() + '\nPROCEDIMIENTO: ' + String(d.procedimiento || '').trim() + '\nSOLUCION: ' + String(d.solucion || '').trim();
    } else if (d.descripcion !== undefined) {
      nuevaDesc = String(d.descripcion).trim();
    }
    if (nuevaDesc && nuevaDesc !== String(t.descripcion || '').trim()) {
      audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'descripcion', t.descripcion, nuevaDesc, motivo);
      cambios.descripcion = nuevaDesc;
    }

    // 5. Materiales
    if (d.materiales !== undefined) {
      const strMat = JSON.stringify(Array.isArray(d.materiales) ? d.materiales : []);
      if (strMat !== String(t.materiales || '')) {
        audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'materiales', t.materiales, strMat, motivo);
        cambios.materiales = strMat;
      }
    }

    // 6. Evidencias: se conservan los archivos históricos en Drive y se actualiza el enlace vigente
    if (Array.isArray(d.evidencias) && d.evidencias.length > 0) {
      const urlPrev = String(t.evidencias_url || '').trim();
      const nuevasUrls = guardarEvidencias_(d.evidencias, t.ticket_id);
      const urlFinal = nuevasUrls.join('\n');
      audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'evidencias_url', urlPrev, urlFinal, motivo);
      cambios.evidencias_url = urlFinal;
      append_('Asignaciones', {
        asignacion_id: Utilities.getUuid(),
        ticket_id: t.ticket_id,
        evento: 'EVIDENCIAS_REEMPLAZADAS',
        fecha_programada: '',
        hora_programada: '',
        tecnico_id: '',
        tecnico_nombre: '',
        estado_visita: t.estado,
        observacion: motivo,
        puntos_otorgados: 0,
        evidencias_url: urlFinal,
        creado_por: u.email,
        fecha_registro: new Date()
      });
    }

    // 7. Estado (si aplica cambio administrativo)
    if (d.estado && d.estado !== t.estado) {
      validarTransicion(t.estado, d.estado, u.rol);
      audit_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', 'estado', t.estado, d.estado, motivo);
      cambios.estado = d.estado;
    }

    update_('Tickets', t._row, cambios);
    invalidarCacheProgramacion_();
    return { ok: true, ticketId: t.ticket_id };
  });
}


function editarTicket(ticketIdOObjeto, datos, motivo) {
  let ticketId = '';
  let payload = {};
  if (typeof ticketIdOObjeto === 'object' && ticketIdOObjeto !== null) {
    ticketId = ticketIdOObjeto.ticketId || ticketIdOObjeto.ticket_id || '';
    payload = ticketIdOObjeto;
  } else {
    ticketId = String(ticketIdOObjeto || '').trim();
    payload = (datos && typeof datos === 'object') ? datos : {};
  }
  if (!ticketId) throw new Error('El ID de ticket es obligatorio.');

  return conLock_(() => {
    const u = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
    const t = rows_('Tickets').find(x => String(x.ticket_id).trim() === ticketId);
    if (!t) throw new Error('Ticket no encontrado: ' + ticketId);

    // Regla de Negocio: En estado Auditar, Soporte y NOC ya no pueden editar (solo Jefaturas y Admin).
    if (t.estado === 'Auditar' && ['SOPORTE', 'NOC'].includes(u.rol)) {
      throw new Error('El ticket está en proceso de Auditoría y solo puede ser modificado por la Jefatura o un Administrador.');
    }

    // Regla de Negocio: Si el ticket está Cerrado, solo ADMIN y Jefaturas pueden modificarlo.
    if (t.estado === 'Cerrado' && !['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(u.rol)) {
      throw new Error('El ticket está Cerrado y bloqueado. Solo Jefatura o un Administrador pueden modificar un ticket cerrado.');
    }
    // F2.2: Blindaje de rol - Programación solo puede modificar personalRequerido (logística)
    if (u.rol === 'PROGRAMACION') {
      payload = {
        ticketId: ticketId,
        motivo: payload.motivo,
        personalRequerido: payload.personalRequerido
      };
    }

    const normId = v => String(v == null ? '' : v).trim();
    const cambios = {
      actualizado_por: u.email,
      fecha_actualizacion: new Date()
    };
    let huboCambios = false;
    const motivoAudit = motivo || payload.motivo || 'Actualización de ticket';

    // 0. Tipo Entidad y Entidad
    const nuevoTipoEntidad = (payload.tipoTicket === 'INTERNO' || t.tipo_ticket === 'INTERNO') ? 'INTERNO' : (payload.tipoEntidad || t.tipo_entidad || 'CLIENTE');
    const nuevoEntidadId = (payload.tipoTicket === 'INTERNO') ? '' : (payload.entidadId !== undefined ? payload.entidadId : t.entidad_id);
    if (nuevoTipoEntidad !== t.tipo_entidad || (nuevoEntidadId && normId(nuevoEntidadId) !== normId(t.entidad_id))) {
      let nuevoNombre = 'INTERNO';
      let dir = '';
      let tel = '';
      let zona = '';
      let lat = '';
      let lng = '';
      if (nuevoTipoEntidad !== 'INTERNO' && nuevoEntidadId) {
        let ent = null;
        if (nuevoTipoEntidad === 'ESCUELA') {
          ent = rows_('Escuelas').find(x => normId(x.escuela_id) === normId(nuevoEntidadId) || normId(x.codigo_dane) === normId(nuevoEntidadId));
          if (ent) {
            nuevoNombre = resolverNombreEntidad_('ESCUELA', ent);
            dir = ent.municipio || '';
            zona = ent.zona || '';
            lat = ent.latitud || '';
            lng = ent.longitud || '';
          }
        } else if (nuevoTipoEntidad === 'INFRAESTRUCTURA') {
          ent = rows_('Infraestructura').find(x => normId(x.infra_id) === normId(nuevoEntidadId));
          if (ent) {
            nuevoNombre = ent.nombre;
            dir = ent.municipio || '';
            zona = ent.zona || '';
            lat = ent.latitud || '';
            lng = ent.longitud || '';
          }
        } else {
          ent = rows_('Clientes').find(x => normId(x.cliente_id) === normId(nuevoEntidadId));
          if (ent) {
            nuevoNombre = ent.nombre_completo || ent.nombre;
            dir = ent.municipio || '';
            tel = ent.telefono || '';
            zona = ent.zona || '';
            lat = ent.latitud || '';
            lng = ent.longitud || '';
          }
        }
      }
      if (nuevoTipoEntidad !== t.tipo_entidad) {
        audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'tipo_entidad', t.tipo_entidad, nuevoTipoEntidad, motivoAudit);
        cambios.tipo_entidad = nuevoTipoEntidad;
        huboCambios = true;
      }
      if (normId(nuevoEntidadId) !== normId(t.entidad_id)) {
        audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'entidad_id', t.entidad_id, nuevoEntidadId, motivoAudit);
        cambios.entidad_id = nuevoEntidadId;
        huboCambios = true;
      }
      if (nuevoNombre && nuevoNombre !== t.entidad_nombre) {
        audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'entidad_nombre', t.entidad_nombre, nuevoNombre, motivoAudit);
        cambios.entidad_nombre = nuevoNombre;
        huboCambios = true;
      }
      if (dir && dir.toLowerCase() !== String(t.direccion_servicio || '').toLowerCase()) {
        cambios.direccion_servicio = dir;
        huboCambios = true;
      }

      // Sincronizar actualización de contacto y georreferencia en la entidad maestra (modelo normalizado)
      if (nuevoTipoEntidad !== 'INTERNO' && nuevoEntidadId) {
        try {
          const mapaHojaEnt = { CLIENTE: 'Clientes', ESCUELA: 'Escuelas', INFRAESTRUCTURA: 'Infraestructura' };
          const nombreHoja = mapaHojaEnt[nuevoTipoEntidad];
          if (nombreHoja) {
            const filasEnt = rows_(nombreHoja);
            const claveId = (nuevoTipoEntidad === 'CLIENTE') ? 'cliente_id' : (nuevoTipoEntidad === 'ESCUELA' ? 'escuela_id' : 'infra_id');
            const entReg = filasEnt.find(x => normId(x[claveId]) === normId(nuevoEntidadId) || (nuevoTipoEntidad === 'ESCUELA' && normId(x.codigo_dane) === normId(nuevoEntidadId)));
            if (entReg && entReg._row) {
              const updatesEnt = {};
              if (tel && String(entReg.telefono || entReg.telefono_contacto || '') !== tel) {
                if (nuevoTipoEntidad === 'INFRAESTRUCTURA') updatesEnt.telefono_contacto = tel;
                else updatesEnt.telefono = tel;
              }
              if (zona && String(entReg.zona || '') !== zona) updatesEnt.zona = zona;
              if (lat && String(entReg.latitud || '') !== lat) updatesEnt.latitud = lat;
              if (lng && String(entReg.longitud || '') !== lng) updatesEnt.longitud = lng;

              if (Object.keys(updatesEnt).length > 0) {
                update_(nombreHoja, entReg._row, updatesEnt);
                invalidarCacheEntidad_(nombreHoja);
              }
            }
          }
        } catch (errSyncEnt) {
          console.warn('[editarTicket] Aviso actualizando entidad maestra:', errSyncEnt);
        }
      }
    }

    // 1. Tipología / Actividad (SOPORTE puede modificar antes del cierre)
    const nuevaActId = payload.actividadId || payload.actividad_id;
    if (nuevaActId && normId(nuevaActId) !== normId(t.actividad_id)) {
      const act = rows_('Actividades').find(x => normId(x.actividad_id) === normId(nuevaActId) || (x.nombre_actividad && normId(x.nombre_actividad) === normId(nuevaActId)));
      if (!act) throw new Error('La actividad/tipología seleccionada no existe: ' + nuevaActId);
      const nomAct = act.nombre_actividad || String(act.descripcion || '').slice(0, 80);
      audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'actividad_id', t.actividad_id, act.actividad_id, motivoAudit);
      audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'actividad_nombre', t.actividad_nombre, nomAct, motivoAudit);
      cambios.actividad_id = act.actividad_id;
      cambios.actividad_nombre = nomAct;
      if (t.estado !== 'Cerrado') {
        let entObj = null;
        if (t.tipo_entidad === 'CLIENTE') entObj = rows_('Clientes').find(x => normId(x.cliente_id) === normId(t.entidad_id));
        else if (t.tipo_entidad === 'ESCUELA') entObj = rows_('Escuelas').find(x => normId(x.codigo_dane || x.escuela_id) === normId(t.entidad_id));
        const nuevosPuntos = calcularPuntosTipologia_(act, t.tipo_ticket, entObj);
        audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'puntos_otorgados', t.puntos_otorgados, nuevosPuntos, motivoAudit);
        cambios.puntos_otorgados = nuevosPuntos;
      }
      huboCambios = true;
    }

    // 2. Prioridad
    if (payload.prioridad && String(payload.prioridad) !== String(t.prioridad)) {
      audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'prioridad', t.prioridad, payload.prioridad, motivoAudit);
      cambios.prioridad = payload.prioridad;
      huboCambios = true;
    }

    // 3. Personal Requerido
    if (payload.personalRequerido !== undefined) {
      const nuevoP = Math.max(1, Number(payload.personalRequerido || 1));
      if (nuevoP !== Math.max(1, Number(t.personal_requerido || 1))) {
        audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'personal_requerido', t.personal_requerido, nuevoP, motivoAudit);
        cambios.personal_requerido = nuevoP;
        huboCambios = true;
      }
    }

    // 4. Materiales
    if (payload.materiales !== undefined) {
      const strMat = JSON.stringify(Array.isArray(payload.materiales) ? payload.materiales : []);
      if (strMat !== String(t.materiales || '')) {
        audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'materiales', t.materiales, strMat, motivoAudit);
        cambios.materiales = strMat;
        huboCambios = true;
      }
    }

    // 5. Diagnóstico / Descripción
    let nuevaDesc = '';
    const esInterno = t.tipo_ticket === 'INTERNO';
    if (esInterno && (payload.descripcionBreve !== undefined || payload.descripcion !== undefined)) {
      nuevaDesc = String(payload.descripcionBreve || payload.descripcion || '').trim();
    } else if (payload.causa !== undefined || payload.procedimiento !== undefined || payload.solucion !== undefined) {
      nuevaDesc = 'CAUSA: ' + String(payload.causa || '').trim() + '\nPROCEDIMIENTO: ' + String(payload.procedimiento || '').trim() + '\nSOLUCION: ' + String(payload.solucion || '').trim();
    } else if (payload.descripcion !== undefined) {
      nuevaDesc = String(payload.descripcion).trim();
    }
    if (nuevaDesc && nuevaDesc !== String(t.descripcion || '').trim()) {
      audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'descripcion', t.descripcion, nuevaDesc, motivoAudit);
      cambios.descripcion = nuevaDesc;
      huboCambios = true;
    }

    // 6. Evidencias fotográficas (conservar existentes en Drive y procesar nuevas en base64)
    if (payload.evidencias !== undefined) {
      const evList = Array.isArray(payload.evidencias) ? payload.evidencias : [];
      const urlsRemotas = evList.filter(e => e && e.url && !e.base64).map(e => String(e.url).trim()).filter(Boolean);
      const nuevasFiles = evList.filter(e => e && e.base64);
      let urlsNuevas = [];
      if (nuevasFiles.length > 0) {
        urlsNuevas = guardarEvidencias_(nuevasFiles, t.ticket_id);
      }
      const urlFinal = urlsRemotas.concat(urlsNuevas).join('\n');
      const urlPrev = String(t.evidencias_url || '').trim();
      if (urlFinal !== urlPrev) {
        audit_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', 'evidencias_url', urlPrev, urlFinal, motivoAudit);
        cambios.evidencias_url = urlFinal;
        huboCambios = true;
      }
    }

    if (huboCambios) {
      update_('Tickets', t._row, cambios);
      invalidarCacheProgramacion_();
    }

    return { ok: true, ticketId: t.ticket_id };
  });
}

/**
 * Registra un nuevo cliente desde el formulario operativo de tickets ("Alta de Cliente").
 * Roles autorizados: ADMIN, SOPORTE.
 */

function altaRapidaCliente(datos) {
  return registrarNuevoCliente(datos);
}

function registrarNuevoCliente(datos) {
  return conLock_(() => {
    const usuario = permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
    if (!datos || typeof datos !== 'object') throw new Error('Datos de cliente inválidos.');
    const nombre = String(datos.nombre_completo || datos.nombre || '').trim();
    if (!nombre) throw new Error('El nombre del cliente es obligatorio.');

    const registros = rows_('Clientes');
    const id = id_('CLI-', 'Clientes', 'cliente_id', registros);

    const nuevoCliente = {
      cliente_id: id,
      nombre_completo: nombre,
      documento: String(datos.documento || datos.identificacion || '').trim(),
      direccion: String(datos.direccion || '').trim(),
      municipio: String(datos.municipio || '').trim(),
      zona: String(datos.zona || '').trim(),
      telefono: String(datos.telefono || datos.celular || '').trim(),
      telefono_respaldo: String(datos.telefono_respaldo || '').trim(),
      contacto_respaldo_nombre: String(datos.contacto_respaldo_nombre || '').trim(),
      contacto_respaldo_cargo: String(datos.contacto_respaldo_cargo || '').trim(),
      latitud: String(datos.latitud || '').trim(),
      longitud: String(datos.longitud || '').trim(),
      nodo: String(datos.nodo || '').trim(),
      tecnologia: String(datos.tecnologia || '').trim(),
      ancho_banda: String(datos.ancho_banda || '').trim(),
      numero_abonado: String(datos.numero_abonado || '').trim(),
      ip_wan: String(datos.ip_wan || '').trim(),
      fallas: '',
      activo: 'SI',
      fecha_creacion: new Date()
    };

    append_('Clientes', nuevoCliente);
    audit_(usuario, 'Clientes', id, 'ALTA_CLIENTE', '', '', '', 'Alta de cliente desde creación de ticket');
    invalidarCacheEntidad_('Clientes');

    return {
      ok: true,
      cliente: nuevoCliente,
      clienteId: id
    };
  });
}

// ============================================================
// ALMACENAMIENTO Y GESTIÓN DE EVIDENCIAS EN GOOGLE DRIVE
// ============================================================

function guardarEvidencias_(files, ticket, fechaRef) {
  if (!files || !files.length) return [];
  const now = (fechaRef instanceof Date && !isNaN(fechaRef)) ? fechaRef : new Date();
  const anio = String(now.getFullYear());
  const numMes = String(now.getMonth() + 1).padStart(2, '0');
  const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const mes = numMes + ' - ' + meses[now.getMonth()];

  const root = folder_(DriveApp.getRootFolder(), ROOT_EVIDENCIAS);
  const fAnio = folder_(root, anio);
  const fMes = folder_(fAnio, mes);
  const dest = folder_(fMes, ticket);

  const MAX_BYTES_EVIDENCIA = 25 * 1024 * 1024;
  return files.map(f => {
    if (!f || !f.base64) throw Error('Archivo de evidencia inválido o vacío.');
    const bytes = Utilities.base64Decode(f.base64);
    if (bytes.length > MAX_BYTES_EVIDENCIA) {
      throw Error('El archivo "' + String(f.nombre || 'adjunto') + '" supera el límite máximo permitido de 25 MB.');
    }
    const nombreSeguro = String(f.nombre || 'evidencia').replace(/[\\/:*?"<>|]/g, '_');
    const file = dest.createFile(Utilities.newBlob(bytes, f.mimeType || 'application/octet-stream', nombreSeguro));
    try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); }
    catch (e1) {
      try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
      catch (e2) { /* si no se puede compartir, se conserva el archivo igual */ }
    }
    return file.getUrl();
  });
}

function folder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/**
 * Envía a la PAPELERA de Drive los archivos de evidencia referenciados por URL.
 * No borra físicamente: setTrash(true) permite restauración.
 * @param {string|string[]} urls URL única, texto con varias URL (separadas por salto de línea)
 *   o array de URL de Google Drive.
 */
function eliminarEvidenciasDrive_(urls) {
  const texto = Array.isArray(urls) ? urls.join('\n') : String(urls || '');
  if (!texto.trim()) return { ok: true, movidos: 0, omitidos: 0 };
  const ids = [];
  texto.split(/[\n]+/).forEach(parte => {
    const url = String(parte || '').trim();
    if (!url) return;
    let m = url.match(/[?&]id=([^&]+)/);
    if (!m) m = url.match(/\/d\/([^/]+)/);
    if (m && m[1] && !ids.includes(m[1])) ids.push(m[1]);
  });
  let movidos = 0, omitidos = 0;
  ids.forEach(id => {
    try {
      DriveApp.getFileById(id).setTrash(true);
      movidos++;
    } catch (e) {
      // Archivo ya eliminado, sin permiso o ID inválido: se ignora para no romper la edición.
      omitidos++;
    }
  });
  return { ok: true, movidos: movidos, omitidos: omitidos };
}



