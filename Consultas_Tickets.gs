/**
 * Consultas_Tickets.gs — Read-models, paginación, métricas y detalle de tickets.
 * Módulo desacoplado de Consultas (SRP). Retorna DTOs serializados para cliente.
 */

function resumenTickets_(tickets){
  const r = { total: 0, creados: 0, programados: 0, pendientes: 0, auditar: 0, cerrados: 0, cancelados: 0, activas: 0, bodega: 0, por_asignar: 0, criticos: 0 };
  const list = Array.isArray(tickets) ? tickets : rows_('Tickets');
  if (!Array.isArray(list) || list.length === 0) return r;

  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t) continue;
    const rawE = String(t.estado || t.Estado || '').trim();
    if (!rawE) continue;
    const e = rawE.toUpperCase();
    r.total++;

    if (e === 'CREADO') { r.creados++; r.por_asignar++; }
    else if (e === 'PROGRAMADO') r.programados++;
    else if (e === 'PENDIENTE' || e === 'EN_ESPERA' || e === 'REVISOR_SOPORTE' || e === 'PENDIENTE_REPROGRAMACION' || e === 'POSPONER') { r.pendientes++; r.por_asignar++; }
    else if (e === 'AUDITAR') r.auditar++;
    else if (e === 'CERRADO') r.cerrados++;
    else if (e === 'CANCELADO') r.cancelados++;

    if (e !== 'CERRADO' && e !== 'CANCELADO') {
      const prio = String(t.prioridad || t.Prioridad || '').toUpperCase();
      if (prio === 'ALTA' || prio === 'CRITICA' || prio === 'CRÍTICA') r.criticos++;
      const mats = t.materiales;
      if (mats) {
        const mStr = (typeof mats === 'string') ? mats.trim() : '';
        if ((mStr && !['[]','""','null','Sin materiales requeridos'].includes(mStr)) || (Array.isArray(mats) && mats.length > 0)) r.bodega++;
      }
    }
  }

  r.activas = r.total - r.cerrados - r.cancelados;
  return r;
}
function obtenerArranque(omitirCatalogos){
  const u = usuario_();
  let versionActual = '';
  try {
    const cacheV = CacheService.getScriptCache();
    versionActual = cacheV ? (cacheV.get('version_estado') || '') : '';
    if (!versionActual) {
      const shAud = ss_().getSheetByName('Registro_Cambios') || ss_().getSheetByName('Auditoria');
      const shTk = ss_().getSheetByName('Tickets');
      versionActual = (shAud ? shAud.getLastRow() : 0) + '_' + (shTk ? shTk.getLastRow() : 0);
      if (cacheV) cacheV.put('version_estado', versionActual, 60);
    }
  } catch (_) {
    const shAud = ss_().getSheetByName('Registro_Cambios') || ss_().getSheetByName('Auditoria');
    const shTk = ss_().getSheetByName('Tickets');
    versionActual = (shAud ? shAud.getLastRow() : 0) + '_' + (shTk ? shTk.getLastRow() : 0);
  }
  // Pre-carga del primer lote paginado de tickets para arranque instantáneo (0 roundtrips adicionales)
  const primerLote = listarTicketsPaginado({ pagina: 1, limite: 20, estado: 'activas' });
  const resumen = (u.rol === 'TECNICO' || u.rol === 'BODEGA')
    ? { total: 0, programados: 0, pendientes: 0, cerrados: 0, activas: 0 }
    : ((primerLote && primerLote.resumen) || resumenTickets_(rows_('Tickets')));
  return serializarParaCliente_({
    sesion: {
      usuario: {
        email: u.email,
        nombre: u.nombre,
        rol: u.rol,
        rolReal: u.rolReal || u.rol,
        esAdminReal: (u.rolReal || u.rol) === 'ADMIN',
        alerta_material_email: !!u.alerta_material_email
      },
      permisos: permisosDeRol_(u.rol)
    },
    version: versionActual,
    catalogos: (omitirCatalogos === true || u.rol === 'TECNICO' || u.rol === 'BODEGA') ? null : {
      actividades: catalogoActivo_('Actividades'),
      tecnicos: catalogoActivo_('Tecnicos'),
      materiales: catalogoActivo_('Materiales'),
      nodos: catalogoActivo_('Infraestructura'),
      usuarios: catalogoActivo_('Usuarios')
    },
    resumen: resumen,
    ticketsIniciales: primerLote
  });
}

/**
 * Verificación ultraligera de versión de base de datos (~100 ms).
 * Lee los metadatos de filas de Auditoria y Tickets sin procesar arrays ni rangos pesados.
 */

function tipoTicketInferido_(t) {
  let tipo = String(t.tipo_ticket || '').toUpperCase().trim();
  if (!tipo) {
    const id = String(t.ticket_id || '').toUpperCase();
    if (id.indexOf('INT-') === 0) tipo = 'INTERNO';
    else if (id.indexOf('OR-') === 0) tipo = 'CLIENTE';
  }
  return tipo;
}

// Sanea un teléfono para que sea seguro (dígitos, espacios,
// guiones, paréntesis y '+'; cualquier otro carácter se elimina).
function sanearTelefono_(v) {
  return String(v == null ? '' : v).replace(/[^0-9 +()\-]/g, '').trim();
}

// Resuelve la estructura completa de contacto (principal + respaldo) para un ticket.
function datosContactoTicket_(t, mapaTels) {
  const vacio = { telefono: '', telefono_respaldo: '', contacto_respaldo_nombre: '', contacto_respaldo_cargo: '' };
  if (!t) return vacio;
  let tipo = String(t.tipo_entidad || '').toUpperCase().trim();
  if (!tipo) tipo = tipoTicketInferido_(t);
  if (!tipo) tipo = 'CLIENTE';
  const id = String(t.entidad_id || '').trim();
  if (tipo === 'INTERNO' && !id) return vacio;

  const mapa = mapaTels || mapaTelefonosEntidades_();
  let res = null;

  if (id) {
    res = mapa[tipo + '_' + id] || mapa[tipo + '_' + id.toUpperCase()];
    if (!res) res = mapa['CLIENTE_' + id] || mapa['ESCUELA_' + id] || mapa['INFRAESTRUCTURA_' + id] || mapa['INFRA_' + id];
    if (!res) res = mapa['ID_' + id] || mapa['ID_' + id.toUpperCase()] || mapa[id];
  }

  if (!res && t.entidad_nombre) {
    const nomNorm = normalizarBusqueda_(String(t.entidad_nombre).trim());
    if (nomNorm) res = mapa['NOM_' + nomNorm];
  }

  if (!res) return vacio;

  if (typeof res === 'string') {
    return {
      telefono: sanearTelefono_(res),
      telefono_respaldo: '',
      contacto_respaldo_nombre: '',
      contacto_respaldo_cargo: ''
    };
  }

  return {
    telefono: sanearTelefono_(res.telefono),
    telefono_respaldo: sanearTelefono_(res.telefono_respaldo),
    contacto_respaldo_nombre: String(res.contacto_respaldo_nombre || '').trim(),
    contacto_respaldo_cargo: String(res.contacto_respaldo_cargo || '').trim()
  };
}

function asignarZonaTicket_(t, mapa) {
  if (t.zona) return t.zona;
  if (!t.entidad_id || t.tipo_ticket === 'INTERNO' || t.tipo_entidad === 'INTERNO') return 'INTERNA';
  const tipo = String(t.tipo_entidad || 'CLIENTE').toUpperCase();
  // Mapa v2: valores {zona, latitud, longitud}; tolera el formato string viejo.
  const obj = mapa[tipo + '_' + t.entidad_id];
  if (obj && typeof obj === 'object') return obj.zona || '';
  return String(obj || '');
}

function detalleTicket(id){

   const u = usuario_();
   const hoja = sh_('Tickets');
   const ult = hoja.getLastRow();
   let ticket = null;
   const nombreCol_ = v => String(nuevaCol_(String(v == null ? '' : v).trim())).toLowerCase();
   if (ult >= 2) {
     const lastCol = hoja.getLastColumn();
     const headers = hoja.getRange(1, 1, 1, lastCol).getValues()[0];
     const idx = headers.map(nombreCol_);
     const iId = idx.indexOf('ticket_id');
     if (iId >= 0) {
       const ids = hoja.getRange(2, iId + 1, ult - 1, 1).getValues();
       let fila = -1;
       for (let i = 0; i < ids.length; i++) {
         if (String(ids[i][0] == null ? '' : ids[i][0]).trim() === String(id)) { fila = i + 2; break; }
       }
       if (fila > 0) {
         const vals = hoja.getRange(fila, 1, 1, lastCol).getValues()[0];
         ticket = { _row: fila };
         headers.forEach((h, j) => {
           const rawH = String(h == null ? '' : h).trim();
           if (!rawH) return;
           ticket[rawH] = vals[j];
           const normH = rawH.toLowerCase();
           if (normH !== rawH) ticket[normH] = vals[j];
           const mapped = nuevaCol_(rawH);
           if (mapped && mapped !== rawH && mapped !== normH) ticket[mapped] = vals[j];
         });
       }
     }
   }
   if (!ticket) {
     ticket = buscarTicketEnHistorico_(id);
   }
   if(!ticket)throw Error('Ticket no encontrado.');
   const mapaZ = mapaZonasEntidades_();
   ticket.zona = asignarZonaTicket_(ticket, mapaZ);
   // Coordenadas de la entidad desde el mapa v2 (mismo lookup O(1) que el listado).
   if (tipoTicketInferido_(ticket) !== 'INTERNO' && ticket.entidad_id) {
     const objC = mapaZ[String(ticket.tipo_entidad || 'CLIENTE').toUpperCase() + '_' + ticket.entidad_id];
     if (objC && typeof objC === 'object') { ticket.latitud = objC.latitud || ''; ticket.longitud = objC.longitud || ''; }
   }
   // BLOQUE 2.3: teléfono y contacto de respaldo de la entidad (modales de detalle).
   const cDet = datosContactoTicket_(ticket);
   ticket.telefono_entidad = cDet.telefono;
   ticket.telefono_respaldo = cDet.telefono_respaldo;
   ticket.contacto_respaldo_nombre = cDet.contacto_respaldo_nombre;
   ticket.contacto_respaldo_cargo = cDet.contacto_respaldo_cargo;

    // Herencia dinámica de puntos de la actividad si el registro no los tenía guardados
    if ((!ticket.puntos_otorgados || Number(ticket.puntos_otorgados) === 0) && tipoTicketInferido_(ticket) !== 'INTERNO') {
      const normId_ = v => String(v == null ? '' : v).trim().toLowerCase();
      const acts = rows_('Actividades');
      const actObj = acts.find(x => normId_(x.actividad_id) === normId_(ticket.actividad_id) || (x.nombre_actividad && normId_(x.nombre_actividad) === normId_(ticket.actividad_nombre)) || (x.nombre && normId_(x.nombre) === normId_(ticket.actividad_nombre)));
      if (actObj && actObj.valor !== undefined && actObj.valor !== '') {
        ticket.puntos_otorgados = Number(actObj.valor || 0);
      }
    }
   // Historial: lectura indexada de la columna ticket_id en Asignaciones (append-only, solo lectura).
   let historial = [];
   const shA = sh_('Asignaciones');
   const ultA = shA.getLastRow();
   if (ultA >= 2) {
     const lastColA = shA.getLastColumn();
     const headersA = shA.getRange(1, 1, 1, lastColA).getValues()[0];
     const idxA = headersA.map(nombreCol_);
     const iIdA = idxA.indexOf('ticket_id');
     if (iIdA >= 0) {
       const idsA = shA.getRange(2, iIdA + 1, ultA - 1, 1).getValues();
       const filas = [];
       for (let i = 0; i < idsA.length; i++) {
         if (String(idsA[i][0] == null ? '' : idsA[i][0]).trim() === String(id)) filas.push(i + 2);
       }
       if (filas.length > 300) {
         historial = rows_('Asignaciones').filter(x => x.ticket_id === id);
       } else if (filas.length) {
         // Fusiona filas consecutivas en bloques para minimizar getRange.
         const bloques = [];
         filas.forEach(f => {
           const ultimo = bloques[bloques.length - 1];
           if (ultimo && f === ultimo[0] + ultimo[1]) { ultimo[1]++; }
           else bloques.push([f, 1]);
         });
         bloques.forEach(b => {
           const datos = shA.getRange(b[0], 1, b[1], lastColA).getValues();
           datos.forEach((vals, k) => {
             const fila = b[0] + k;
             const o = { _row: fila };
             headersA.forEach((h, j) => {
               const rawH = String(h == null ? '' : h).trim();
               if (!rawH) return;
               o[rawH] = vals[j];
               const normH = rawH.toLowerCase();
               if (normH !== rawH) o[normH] = vals[j];
               const mapped = nuevaCol_(rawH);
               if (mapped && mapped !== rawH && mapped !== normH) o[mapped] = vals[j];
             });
             if (String(o.ticket_id) === String(id)) historial.push(o);
           });
         });
       }
     }
   }
   if (historial.length === 0 && ticket._esHistorico) {
     historial = buscarHistorialEnHistorico_(id);
   }
   let tecAsignado = '', tecId = '', fecProg = '', horProg = '';
   if (historial.length > 0) {
     const ultProg = historial.slice().reverse().find(h => ['PROGRAMADO', 'REPROGRAMADO', 'CIERRE', 'ATENCION_EN_SITIO', 'EN_SITIO'].includes(h.evento) && h.tecnico_nombre);
     const ultConTec = ultProg || historial.slice().reverse().find(h => h.tecnico_nombre);
     if (ultConTec) {
       tecAsignado = ultConTec.tecnico_nombre;
       tecId = ultConTec.tecnico_id || '';
       fecProg = ultConTec.fecha_programada || '';
       horProg = ultConTec.hora_programada || '';
     }
   }
   ticket.tecnico_asignado = tecAsignado;
   ticket.tecnico_id = tecId;
   if (!ticket.fecha_programada) ticket.fecha_programada = fecProg;
   if (!ticket.hora_programada) ticket.hora_programada = horProg;
   let estadoVisita = '';
   let ultimaObsVisita = '';
   let ultimoEvento = '';
   if (historial.length > 0) {
     const ultEventoVisita = historial.slice().reverse().find(h => h.estado_visita || ['VISITA_CONFIRMADA', 'VISITA_NOVEDAD', 'PROGRAMADO', 'REPROGRAMADO', 'RECHAZO_AUDITORIA', 'RECHAZO_REPROGRAMAR', 'RECHAZO_EVIDENCIAS', 'VISITA_PARCIAL_PENDIENTE', 'SUBSANACION_EVIDENCIAS'].includes(h.evento));
     if (ultEventoVisita) {
       estadoVisita = ultEventoVisita.estado_visita || (ultEventoVisita.evento === 'VISITA_CONFIRMADA' ? 'Confirmada' : (ultEventoVisita.evento === 'VISITA_NOVEDAD' ? 'Por Confirmar' : ''));
       ultimaObsVisita = ultEventoVisita.observacion || '';
       ultimoEvento = ultEventoVisita.evento || '';
     }
   }
   if (ticket.estado === 'Programado' && estadoVisita !== 'Confirmada') {
     estadoVisita = 'Por Confirmar';
   }
   ticket.estado_visita = estadoVisita;
   ticket.ultima_observacion_visita = ultimaObsVisita;
   ticket.ultimo_evento = ultimoEvento;

   // FASE 3: Validación de seguridad y proyección DTO para TECNICO y BODEGA
   if (u && u.rol === 'TECNICO') {
     const miTecId = tecnicoIdPorEmail_(u.email);
     if (!miTecId) throw new Error('No tiene permisos para consultar este ticket.');

     const tecIdTicket = String(ticket.tecnico_id || '');
     const enTicket = tecIdTicket.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId);
     const enHistorial = (historial || []).some(h => {
       const hTecId = String(h.tecnico_id || '');
       return hTecId.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId);
     });

     if (!enTicket && !enHistorial) {
       throw new Error('No tiene permisos para consultar este ticket.');
     }

     const ticketDTO = proyectarTicketsPorRol_(ticket, u);
     const historialDTO = (historial || []).map(h => ({
       evento: h.evento,
       fecha_registro: h.fecha_registro,
       fecha_programada: h.fecha_programada,
       hora_programada: h.hora_programada,
       tecnico_nombre: h.tecnico_nombre,
       estado_visita: h.estado_visita,
       observacion: h.observacion,
       puntos_otorgados: h.puntos_otorgados
     }));

     return serializarParaCliente_({
       ticket: ticketDTO,
       historial: historialDTO
     });
   }

   if (u && u.rol === 'BODEGA') {
     const ticketDTO = proyectarTicketsPorRol_(ticket, u);
     const historialDTO = (historial || []).map(h => ({
       evento: h.evento,
       fecha_registro: h.fecha_registro,
       fecha_programada: h.fecha_programada,
       hora_programada: h.hora_programada,
       tecnico_nombre: h.tecnico_nombre,
       estado_visita: h.estado_visita,
       observacion: h.observacion,
       puntos_otorgados: h.puntos_otorgados
     }));
     return serializarParaCliente_({
       ticket: ticketDTO,
       historial: historialDTO
     });
   }

   return serializarParaCliente_({
    ticket, historial
  });
}
const CATALOGO_HOJA_ = { clientes:'Clientes', escuelas:'Escuelas', infraestructura:'Infraestructura', actividades:'Actividades', materiales:'Materiales', tecnicos:'Tecnicos' };

function listarTicketsPaginado(f){
  const u = usuario_();
  f = f || {};
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const limite = Math.min(Math.max(1, Number(f.limite) || 20), 250);
  const q = String(f.buscar || '').toLowerCase().trim();
  const normSinTilde = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
  const fPrioridad = normSinTilde(f.prioridad);
  const fTipo = String(f.tipo || '').trim().toUpperCase();
  const fZona = String(f.zona || '').trim().toUpperCase();
  let regs = rows_('Tickets');

  // FASE 3: Filtrado de seguridad por rol antes de paginación
  if (u && u.rol === 'TECNICO') {
    const miTecId = tecnicoIdPorEmail_(u.email);
    if (!miTecId) {
      return serializarParaCliente_({ tickets: [], total: 0, pagina: 1, paginas: 1, zonas: [] });
    }
    const todasAsigs = rows_('Asignaciones') || [];
    const setTkIds = new Set();
    todasAsigs.forEach(a => {
      const tid = String(a.tecnico_id || '');
      if (tid.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId)) {
        setTkIds.add(String(a.ticket_id || '').trim());
      }
    });
    regs = regs.filter(t => {
      const tid = String(t.tecnico_id || '');
      const enTk = tid.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId);
      const enAsig = setTkIds.has(String(t.ticket_id || '').trim());
      return enTk || enAsig;
    });
  } else if (u && u.rol === 'BODEGA') {
    regs = regs.filter(t => {
      const mat = String(t.materiales || '').trim();
      return mat !== '' && mat !== '[]' && mat !== '{}';
    });
  }
  if (f.estado) {
    const normEst = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim().replace(/[\s_-]+/g, '');
    const efNorm = normEst(f.estado);
    if (efNorm === 'ACTIVAS' || efNorm === 'ACTIVOS' || efNorm === 'ABIERTAS' || efNorm === 'ABIERTOS') {
      regs = regs.filter(t => {
        const est = normEst(t.estado || t.Estado);
        return est !== 'CERRADO' && est !== 'CANCELADO';
      });
    } else if (efNorm === 'ASIGNAR' || efNorm === 'PORASIGNAR') {
      regs = regs.filter(t => {
        const est = normEst(t.estado || t.Estado);
        return est === 'CREADO' || est === 'PENDIENTE' || est === 'PENDIENTEREPROGRAMACION' || est === 'ENESPERA' || est === 'POSPONER';
      });
    } else {
      regs = regs.filter(t => normEst(t.estado || t.Estado) === efNorm);
    }
  } else if (!f.incluirCerrados) {
    const normEst = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim().replace(/[\s_-]+/g, '');
    regs = regs.filter(t => {
      const est = normEst(t.estado || t.Estado);
      return est !== 'CERRADO' && est !== 'CANCELADO';
    });
  }
  // Texto libre: SOLO ticket_id + entidad_nombre + actividad_nombre (una sola concatenación por fila)
  if (q) regs = regs.filter(t => (
    String(t.ticket_id || '') + ' ' + String(t.entidad_nombre || '') + ' ' + String(t.actividad_nombre || '')
  ).toLowerCase().indexOf(q) >= 0);
  if (fPrioridad) {
    if (fPrioridad === 'ALTA_CRITICA') {
      regs = regs.filter(t => {
        const pr = normSinTilde(t.prioridad);
        return pr === 'ALTA' || pr === 'CRITICA';
      });
    } else {
      regs = regs.filter(t => normSinTilde(t.prioridad) === fPrioridad);
    }
  }
  if (fTipo) regs = regs.filter(t => tipoTicketInferido_(t) === fTipo);
  if (f.desde) {
    const dStr = String(f.desde).slice(0, 10);
    regs = regs.filter(t => String(t.fecha_creacion || t.creado_en || t.fecha_programada || '').slice(0, 10) >= dStr);
  }
  if (f.hasta) {
    const hStr = String(f.hasta).slice(0, 10);
    regs = regs.filter(t => String(t.fecha_creacion || t.creado_en || t.fecha_programada || '').slice(0, 10) <= hStr);
  }

  if (fZona) {
    const mapaZona = maestroEntidades_();
    regs = regs.filter(t => String(asignarZonaTicket_(t, mapaZona) || '').toUpperCase().trim() === fZona);
  }

  // Precomputo de timestamp numérico para ordenar en O(N log N) sin instanciar Date() miles de veces
  for (let i = 0; i < regs.length; i++) {
    const t = regs[i];
    const fc = t.fecha_creacion || t.Fecha_Creacion;
    t._ts = fc instanceof Date ? fc.getTime() : (fc ? new Date(fc).getTime() : 0);
  }

  if (u && ['NOC', 'JEFE_NOC'].includes(u.rol)) {
    regs.sort((a, b) => {
      const ai = String(a.tipo_entidad || '').toUpperCase() === 'INFRAESTRUCTURA' ? 0 : 1;
      const bi = String(b.tipo_entidad || '').toUpperCase() === 'INFRAESTRUCTURA' ? 0 : 1;
      if (ai !== bi) return ai - bi;
      return b._ts - a._ts;
    });
  } else {
    regs.sort((a, b) => b._ts - a._ts);
  }

  const total = regs.length;
  const paginas = Math.max(1, Math.ceil(total / limite));
  const p = Math.min(pagina, paginas);
  const off = (p - 1) * limite;
  const sub = regs.slice(off, off + limite);

  // Precomputo único de puntos de actividades para evitar lecturas remotas repetitivas
  let mapaPuntosActividades_ = null;
  const obtenerPuntosActividad_ = (actId, actNom) => {
    if (!mapaPuntosActividades_) {
      mapaPuntosActividades_ = {};
      const acts = catalogoActivo_('Actividades') || rows_('Actividades');
      acts.forEach(x => {
        const pto = Number(x.valor || 0);
        if (x.actividad_id) mapaPuntosActividades_[String(x.actividad_id).trim().toLowerCase()] = pto;
        if (x.nombre_actividad) mapaPuntosActividades_[String(x.nombre_actividad).trim().toLowerCase()] = pto;
        if (x.nombre) mapaPuntosActividades_[String(x.nombre).trim().toLowerCase()] = pto;
      });
    }
    const idKey = String(actId || '').trim().toLowerCase();
    const nomKey = String(actNom || '').trim().toLowerCase();
    if (idKey && mapaPuntosActividades_[idKey] !== undefined) return mapaPuntosActividades_[idKey];
    if (nomKey && mapaPuntosActividades_[nomKey] !== undefined) return mapaPuntosActividades_[nomKey];
    return null;
  };

  // Cargar mapa maestro solo si hay tickets en la página actual
  const mapa = sub.length > 0 ? maestroEntidades_() : {};

  // Enriquecer contacto, coordenadas y zona SOLO para la página actual (20 tickets)
  sub.forEach(t => {
    t.estado = String(t.estado || t.Estado || 'Creado').trim();
    t.evidencias_url = String(t.evidencias_url || t.Evidencias_URL || t.evidencias || '').trim();
    t.zona = asignarZonaTicket_(t, mapa);
    if (tipoTicketInferido_(t) !== 'INTERNO' && t.entidad_id) {
      const objC = mapa[String(t.tipo_entidad || 'CLIENTE').toUpperCase() + '_' + t.entidad_id];
      if (objC && typeof objC === 'object') {
        t.latitud = objC.latitud || '';
        t.longitud = objC.longitud || '';
      }
    }
    const c = datosContactoTicket_(t, mapa);
    t.telefono_entidad = c.telefono;
    t.telefono_respaldo = c.telefono_respaldo;
    t.contacto_respaldo_nombre = c.contacto_respaldo_nombre;
    t.contacto_respaldo_cargo = c.contacto_respaldo_cargo;

    if ((!t.puntos_otorgados || Number(t.puntos_otorgados) === 0) && tipoTicketInferido_(t) !== 'INTERNO') {
      const pto = obtenerPuntosActividad_(t.actividad_id, t.actividad_nombre);
      if (pto !== null) {
        t.puntos_otorgados = pto;
      }
    }
  });

  // Enriquecer tecnico_asignado y agenda usando rows_('Asignaciones') memoizado (sin 4 getRange extra)
  const ticketIdsSub = sub.map(x => String(x.ticket_id || '').trim()).filter(Boolean);
  if (ticketIdsSub.length > 0) {
    try {
      const setTicketIdsSub = new Set(ticketIdsSub);
      const valsAsig = rows_('Asignaciones') || [];
      if (valsAsig.length > 0) {
        const mapaAsig = {};
        const tz = Session.getScriptTimeZone();
        for (let i = 0; i < valsAsig.length; i++) {
          const row = valsAsig[i];
          const tkId = String(row.ticket_id || '').trim();
          if (!tkId || !setTicketIdsSub.has(tkId)) continue;
          if (!mapaAsig[tkId]) {
            mapaAsig[tkId] = {
              tecnico_nombre: '',
              tecnico_id: '',
              fecha_programada: '',
              hora_programada: '',
              estado_visita: '',
              observacion: '',
              evento: ''
            };
          }
          const tecNom = String(row.tecnico_nombre || '').trim();
          if (tecNom) {
            mapaAsig[tkId].tecnico_nombre = tecNom;
            mapaAsig[tkId].tecnico_id = String(row.tecnico_id || '').trim();
            if (row.fecha_programada) {
              let fVal = row.fecha_programada;
              if (fVal instanceof Date) {
                fVal = (fVal.getFullYear() <= 1900) ? '' : Utilities.formatDate(fVal, tz, 'yyyy-MM-dd');
              } else if (typeof fVal === 'string' && fVal.indexOf('1899-12-30') >= 0) {
                fVal = '';
              }
              mapaAsig[tkId].fecha_programada = fVal;
            }
            if (row.hora_programada) {
              let hVal = row.hora_programada;
              if (hVal instanceof Date) {
                hVal = Utilities.formatDate(hVal, tz, 'HH:mm');
              } else if (typeof hVal === 'string') {
                hVal = hVal.replace(/1899-12-30[ T]?/g, '').trim();
                const mR = hVal.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
                if (mR) hVal = mR[1] + ' - ' + mR[2];
                else {
                  const m = hVal.match(/(\d{1,2}:\d{2})/);
                  if (m) hVal = m[1];
                }
              }
              mapaAsig[tkId].hora_programada = hVal;
            }
          }
          const estV = String(row.estado_visita || '').trim();
          const evt = String(row.evento || '').trim();
          const obs = String(row.observacion || '').trim();
          if (estV || evt) {
            mapaAsig[tkId].estado_visita = estV || (evt === 'VISITA_CONFIRMADA' ? 'Confirmada' : (evt === 'VISITA_NOVEDAD' ? 'Por Confirmar' : ''));
            if (obs) mapaAsig[tkId].observacion = obs;
            if (evt) mapaAsig[tkId].evento = evt;
          }
        }
        sub.forEach(t => {
          const a = mapaAsig[String(t.ticket_id || '').trim()];
          if (a) {
            if (a.tecnico_nombre) t.tecnico_asignado = a.tecnico_nombre;
            if (a.tecnico_id) t.tecnico_id = a.tecnico_id;
            if (!t.fecha_programada && a.fecha_programada) t.fecha_programada = a.fecha_programada;
            if (!t.hora_programada && a.hora_programada) t.hora_programada = a.hora_programada;
            t.estado_visita = a.estado_visita;
            t.ultima_observacion_visita = a.observacion;
            t.ultimo_evento = a.evento;
          }
          if (t.estado === 'Programado' && t.estado_visita !== 'Confirmada') {
            t.estado_visita = 'Por Confirmar';
          }
        });
      }
    } catch (eAsig) {
      Logger.log('[-] Error enriqueciendo técnicos en listarTicketsPaginado: ' + eAsig.message);
    }
  }

  const zonas = (_memMaestroZonas && _memMaestroZonas.length) ? _memMaestroZonas : ['CENTRO', 'ESTE', 'NORTE', 'OESTE', 'RURAL', 'SUR', 'URBANA'];
  const resumenVivo = (u && (u.rol === 'TECNICO' || u.rol === 'BODEGA')) ? undefined : resumenTickets_(rows_('Tickets'));
  return serializarParaCliente_({ tickets: proyectarTicketsPorRol_(sub, u), total: total, pagina: p, paginas: paginas, zonas: zonas, resumen: resumenVivo });
}

/**
 * Helper de identidad Usuario <-> Técnico.
 * Resuelve el tecnico_id a partir del email registrado en la hoja Tecnicos.
 */
function tecnicoIdPorEmail_(email) {
  if (!email) return null;
  const e = String(email).toLowerCase().trim();
  const numCed = e.replace(/\D/g, '');
  const tecs = rows_('Tecnicos') || [];
  const t = tecs.find(x => {
    const em = String(x.email || '').toLowerCase().trim();
    const ced = String(x.cedula || '').replace(/\D/g, '');
    return em === e || (numCed && ced && ced === numCed);
  });
  return t ? String(t.tecnico_id || '').trim() : null;
}

/**
 * Proyector central de DTO por rol (Cierra H-02).
 * Aplica vistas restringidas para TECNICO y BODEGA. Para el resto de roles retorna sin restricción.
 */
function proyectarTicketsPorRol_(tickets, u) {
  if (!tickets || !u) return tickets;
  const esArray = Array.isArray(tickets);
  const lista = esArray ? tickets : [tickets];
  const rol = String(u.rol || '').toUpperCase();
  const email = String(u.email || '').toLowerCase().trim();

  if (rol === 'TECNICO') {
    const miTecId = tecnicoIdPorEmail_(email);
    if (!miTecId) return esArray ? [] : null;

    const todasAsigs = rows_('Asignaciones') || [];
    const ticketsAsignadosIds = new Set();
    todasAsigs.forEach(a => {
      const tecIdStr = String(a.tecnico_id || '');
      if (tecIdStr.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId)) {
        ticketsAsignadosIds.add(String(a.ticket_id || '').trim());
      }
    });

    const filtrados = lista.filter(t => {
      const tkId = String(t.ticket_id || '').trim();
      const tecIdTicket = String(t.tecnico_id || '');
      const enTicket = tecIdTicket.split(/[,;\s]+/).map(s => s.trim()).includes(miTecId);
      const enAsig = ticketsAsignadosIds.has(tkId);
      return enTicket || enAsig;
    });

    const proyectados = filtrados.map(t => ({
      ticket_id: t.ticket_id,
      estado: t.estado,
      tipo_ticket: t.tipo_ticket,
      tipo_entidad: t.tipo_entidad,
      entidad_nombre: t.entidad_nombre,
      actividad_nombre: t.actividad_nombre,
      direccion_servicio: t.direccion_servicio,
      descripcion: t.descripcion,
      materiales: t.materiales,
      telefono_entidad: t.telefono_entidad,
      telefono_respaldo: t.telefono_respaldo,
      contacto_respaldo_nombre: t.contacto_respaldo_nombre,
      contacto_respaldo_cargo: t.contacto_respaldo_cargo,
      latitud: t.latitud,
      longitud: t.longitud,
      zona: t.zona,
      fecha_programada: t.fecha_programada,
      hora_programada: t.hora_programada,
      tecnico_id: t.tecnico_id,
      tecnico_nombre: t.tecnico_nombre || t.tecnico_asignado,
      tecnico_asignado: t.tecnico_asignado || t.tecnico_nombre,
      estado_visita: t.estado_visita,
      puntos_otorgados: t.puntos_otorgados,
      personal_requerido: t.personal_requerido,
      ultima_observacion_visita: t.ultima_observacion_visita,
      ultimo_evento: t.ultimo_evento
    }));

    return esArray ? proyectados : (proyectados[0] || null);
  }

  if (rol === 'BODEGA') {
    const conMaterial = lista.filter(t => {
      const mat = String(t.materiales || '').trim();
      return mat !== '' && mat !== '[]' && mat !== '{}';
    });

    const sourceList = conMaterial;
    const proyectados = sourceList.map(t => ({
      ticket_id: t.ticket_id,
      estado: t.estado,
      prioridad: t.prioridad,
      tipo_ticket: t.tipo_ticket,
      entidad_id: t.entidad_id,
      entidad_nombre: t.entidad_nombre,
      actividad_id: t.actividad_id,
      actividad_nombre: t.actividad_nombre,
      direccion_servicio: '',
      municipio: t.municipio,
      zona: t.zona,
      latitud: '',
      longitud: '',
      telefono_entidad: '',
      telefono_respaldo: '',
      contacto_respaldo_nombre: '',
      contacto_respaldo_cargo: '',
      fecha_creacion: t.fecha_creacion,
      fecha_programada: t.fecha_programada,
      hora_programada: t.hora_programada,
      tecnico_id: t.tecnico_id,
      tecnico_nombre: t.tecnico_nombre || t.tecnico_asignado,
      tecnico_asignado: t.tecnico_asignado || t.tecnico_nombre,
      estado_visita: t.estado_visita,
      puntos_otorgados: t.puntos_otorgados,
      personal_requerido: t.personal_requerido,
      ultima_observacion_visita: t.ultima_observacion_visita,
      ultimo_evento: t.ultimo_evento,
      materiales: t.materiales,
      descripcion: t.descripcion
    }));

    return esArray ? proyectados : (proyectados[0] || null);
  }

  return tickets;
}

/**
 * Busca un ticket por ID en la hoja Tickets_Historico si no se encuentra en Tickets activa.
 */
function buscarTicketEnHistorico_(id) {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const shH = ss.getSheetByName('Tickets_Historico');
    if (!shH || shH.getLastRow() < 2) return null;
    const lastCol = shH.getLastColumn();
    const headers = shH.getRange(1, 1, 1, lastCol).getValues()[0];
    const nombreCol_ = v => String(nuevaCol_(String(v == null ? '' : v).trim())).toLowerCase();
    const idx = headers.map(nombreCol_);
    const iId = idx.indexOf('ticket_id');
    if (iId < 0) return null;
    const ids = shH.getRange(2, iId + 1, shH.getLastRow() - 1, 1).getValues();
    let fila = -1;
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0] == null ? '' : ids[i][0]).trim() === String(id)) { fila = i + 2; break; }
    }
    if (fila <= 0) return null;
    const vals = shH.getRange(fila, 1, 1, lastCol).getValues()[0];
    const t = { _row: fila, _esHistorico: true };
    headers.forEach((h, j) => {
      const rawH = String(h == null ? '' : h).trim();
      if (!rawH) return;
      t[rawH] = vals[j];
      const normH = rawH.toLowerCase();
      if (normH !== rawH) t[normH] = vals[j];
      const mapped = nuevaCol_(rawH);
      if (mapped && mapped !== rawH && mapped !== normH) t[mapped] = vals[j];
    });
    return t;
  } catch (err) { Logger.log('Aviso buscando en historico: ' + err); return null; }
}

function buscarHistorialEnHistorico_(id) {
  const historial = [];
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const shAH = ss.getSheetByName('Asignaciones_Historico');
    if (!shAH || shAH.getLastRow() < 2) return historial;
    const lastCol = shAH.getLastColumn();
    const headers = shAH.getRange(1, 1, 1, lastCol).getValues()[0];
    const nombreCol_ = v => String(nuevaCol_(String(v == null ? '' : v).trim())).toLowerCase();
    const iId = headers.map(nombreCol_).indexOf('ticket_id');
    if (iId < 0) return historial;
    const vals = shAH.getRange(2, 1, shAH.getLastRow() - 1, lastCol).getValues();
    vals.forEach((r, idxFila) => {
      if (String(r[iId]).trim() === String(id)) {
        const o = { _row: idxFila + 2 };
        headers.forEach((h, j) => {
          const rawH = String(h == null ? '' : h).trim();
          if (rawH) o[rawH] = r[j];
        });
        historial.push(o);
      }
    });
  } catch (err) { Logger.log('Aviso buscando historial en historico: ' + err); }
  return historial;
}

