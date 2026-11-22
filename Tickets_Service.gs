/**
 * Tickets_Service.gs — Servicio Consolidado de Tickets: Consultas, Operaciones y Ciclo de Vida.
 * Consolidado arquitectónicamente desde Consultas_Tickets.gs, Tickets_Operaciones.gs y Tickets_CicloVida.gs.
 */

/* --- SOURCE: Consultas_Tickets.gs --- */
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
    ticketsIniciales: primerLote,
    serverTs: Date.now()
  });
}

/**
 * Alias canónico comprimido para Bootstrap Inicial de sesión, catálogos y lote inicial.
 */
function obtenerBootstrapInicial(omitirCatalogos) {
  return obtenerArranque(omitirCatalogos);
}

/**
 * Sincronización ultraligera por Deltas (~40ms sin cambios):
 * Si clientVersion === version_estado en caché, retorna { changed: false } con payload mínimo.
 */
function obtenerDeltaSync(clientVersion) {
  const u = usuario_();
  let versionActual = '';
  try {
    const cache = CacheService.getScriptCache();
    versionActual = cache ? (cache.get('version_estado') || '') : '';
    if (!versionActual) {
      const shAud = ss_().getSheetByName('Registro_Cambios') || ss_().getSheetByName('Auditoria');
      const shTk = ss_().getSheetByName('Tickets');
      versionActual = (shAud ? shAud.getLastRow() : 0) + '_' + (shTk ? shTk.getLastRow() : 0);
      if (cache) cache.put('version_estado', versionActual, 120);
    }
  } catch (_) {
    versionActual = String(Date.now());
  }

  if (clientVersion && String(clientVersion) === String(versionActual)) {
    return serializarParaCliente_({
      ok: true,
      changed: false,
      version: versionActual,
      serverTs: Date.now()
    });
  }

  const lote = listarTicketsPaginado({ pagina: 1, limite: 50, estado: 'activas' });
  const resumen = (u.rol === 'TECNICO' || u.rol === 'BODEGA')
    ? { total: 0, programados: 0, pendientes: 0, cerrados: 0, activas: 0 }
    : ((lote && lote.resumen) || resumenTickets_(rows_('Tickets')));

  return serializarParaCliente_({
    ok: true,
    changed: true,
    version: versionActual,
    resumen: resumen,
    ticketsIniciales: lote,
    serverTs: Date.now()
  });
}

/**
 * Verificación ultraligera de versión de base de datos (~100 ms).
 * Lee los metadatos de filas de Auditoria y Tickets sin procesar arrays ni rangos pesados.
 */

function tipoTicketInferido_(t) {
  const entTipo = String(t.tipo_entidad || t.entidad_tipo || '').toUpperCase().trim();
  if (entTipo === 'ESCUELA') return 'ESCUELA';
  if (entTipo === 'INFRAESTRUCTURA' || entTipo === 'INFRA') return 'INFRAESTRUCTURA';
  if (entTipo === 'INTERNO') return 'INTERNO';

  let tipo = String(t.tipo_ticket || '').toUpperCase().trim();
  if (!tipo || tipo === 'CLIENTE') {
    const entId = String(t.entidad_id || '').toUpperCase().trim();
    if (entId.indexOf('ESC-') === 0) return 'ESCUELA';
    if (entId.indexOf('INF') === 0) return 'INFRAESTRUCTURA';
  }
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
   const nombreCol_ = v => String(nuevaCol_(String(v == null ? '' : v).trim())).toLowerCase();
   let ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', id);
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
   ticket.tipo_ticket = tipoTicketInferido_(ticket);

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
    t.tipo_ticket = tipoTicketInferido_(t);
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

function sanitizarTicketPorRol_(tickets, u) {
  return proyectarTicketsPorRol_(tickets, u);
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
      const esRet = /RETIRO BODEGA/i.test(String(t.descripcion || '')) || /DESINSTAL/i.test(String(t.actividad_nombre || ''));
      return (mat !== '' && mat !== '[]' && mat !== '{}') || esRet;
    });

    const sourceList = conMaterial;
    const proyectados = sourceList.map(t => ({
      ticket_id: t.ticket_id,
      estado: t.estado,
      prioridad: t.prioridad,
      tipo_ticket: tipoTicketInferido_(t),
      tipo_entidad: t.tipo_entidad || '',
      entidad_id: t.entidad_id,
      entidad_nombre: t.entidad_nombre,
      actividad_id: t.actividad_id,
      actividad_nombre: t.actividad_nombre,
      direccion_servicio: 'Reservado (Logística Bodega)',
      municipio: t.municipio || '',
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

/* --- SOURCE: Tickets_Operaciones.gs --- */
/**
 * Tickets_Operaciones.gs — Creación, edición operativa y registro de entidades.
 * Módulo desacoplado de Tickets (SRP). Todas las funciones operan dentro de conLock_.
 */

function buscarEntidadCacheada_(hoja, fnPredicado, soloRows) {
  if (!soloRows && typeof catalogoActivo_ === 'function') {
    try {
      const cat = catalogoActivo_(hoja);
      if (Array.isArray(cat) && cat.length) {
        const hit = cat.find(fnPredicado);
        if (hit) return hit;
      }
    } catch (_) {}
  }
  return (rows_(hoja) || []).find(fnPredicado) || null;
}

function buscarActividadCacheada_(fnPredicado) {
  if (typeof catalogoActivo_ === 'function') {
    try {
      const cat = catalogoActivo_('Actividades');
      if (Array.isArray(cat) && cat.length) {
        const hit = cat.find(fnPredicado);
        if (hit) return hit;
      }
    } catch (_) {}
  }
  return (rows_('Actividades') || []).find(fnPredicado) || null;
}

function crearTicket(d){
   return conLock_(()=>{
      const u=permitir_(['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
      const esInterno=String(d.tipoTicket).toUpperCase()==='INTERNO';
      if(!d.actividadId)throw Error('La actividad es obligatoria.');
      if(!esInterno&&(!d.entidadId||!d.tipoEntidad))throw Error('Cliente/Escuela/Infraestructura y actividad son obligatorios.');
      const esRetiro = String(d.modoOperacion || d.modo || '').toUpperCase() === 'RETIRO';
      const causa = String(d.causa || '').trim();
      const obs = String(d.observaciones || '').trim();
      let procedimiento = String(d.procedimiento || '').trim();
      if (!procedimiento) {
        if (esRetiro) {
          procedimiento = 'RETIRO BODEGA: ' + (obs || 'Retiro de materiales en sitio');
        } else {
          procedimiento = obs ? ('Obs: ' + obs) : 'Intervención técnica en sitio';
        }
      }
      const solucion = String(d.solucion || '').trim() || 'Pendiente intervención en sitio';
      const descripcionBreve=String(d.descripcionBreve||'').trim();
      if(esInterno){
        if(!descripcionBreve)throw Error('La descripción breve es obligatoria.');
      }else if(!causa){
        throw Error('Debe seleccionar al menos un diagnóstico / causa inicial.');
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
          c = buscarEntidadCacheada_('Escuelas', x => normId(x.escuela_id) === entidadBuscada);
        } else if (esInfra) {
          c = buscarEntidadCacheada_('Infraestructura', x => normId(x.infra_id) === entidadBuscada);
        } else {
          c = buscarEntidadCacheada_('Clientes', x => normId(x.cliente_id) === entidadBuscada);
        }
      }

      const t = buscarActividadCacheada_(x=>normId(x.actividad_id)===normId(d.actividadId));
      if(!t)throw Error('Actividad no válida.');
      if(!esInterno&&!c)throw Error('Cliente/Escuela/Infraestructura no válidos.');

      const categoriaActividad = esInterno ? 'INTERNO' : String(d.tipoEntidad || '').trim().toUpperCase();
      const rawTipoAct = String(t.tipo_entidad || '').trim().toUpperCase();
      const tipoActividad = !rawTipoAct ? ''
        : (rawTipoAct === 'TODAS' || rawTipoAct === 'TODOS' || rawTipoAct === 'ALL') ? 'TODAS'
        : rawTipoAct.startsWith('INTERN') ? 'INTERNO'
        : rawTipoAct.startsWith('CLI') ? 'CLIENTE'
        : rawTipoAct.startsWith('ESC') ? 'ESCUELA'
        : rawTipoAct.startsWith('INFRA') ? 'INFRAESTRUCTURA'
        : rawTipoAct;
      if (tipoActividad && tipoActividad !== 'TODAS' && tipoActividad !== categoriaActividad) {
        throw Error('La actividad seleccionada no aplica a este tipo de ticket (' + categoriaActividad + ').');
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
      const listaMatFinal = esRetiro && (!Array.isArray(d.materiales) || d.materiales.length === 0)
        ? [{ id: 'RETIRO-BODEGA', nombre: 'RETIRO EN SITIO: Materiales / equipos por recibir en Bodega', cantidad: 1, unidad: 'RETIRO', es_retiro: true }]
        : (Array.isArray(d.materiales) ? d.materiales : []);
      const materiales=JSON.stringify(listaMatFinal);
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

function construirDescYMaterialesEdicion_(p, esInterno) {
  const esRetiro = !esInterno && String(p.modoOperacion || p.modo || '').toUpperCase() === 'RETIRO';
  const tieneCampoTexto = (p.causa !== undefined || p.procedimiento !== undefined || p.solucion !== undefined || p.observaciones !== undefined || p.modoOperacion !== undefined || p.modo !== undefined);
  let nuevaDesc = '';

  if (esInterno) {
    if (p.descripcionBreve !== undefined || p.descripcion !== undefined) {
      nuevaDesc = String(p.descripcionBreve || p.descripcion || '').trim();
    }
  } else if (tieneCampoTexto) {
    const causaTxt = String(p.causa || '').trim();
    const obsTxt = String(p.observaciones || '').trim();
    let procTxt = String(p.procedimiento || '').trim();
    if (!procTxt) {
      if (esRetiro) {
        procTxt = 'RETIRO BODEGA: ' + (obsTxt || 'Retiro de materiales en sitio');
      } else {
        procTxt = obsTxt ? ('Obs: ' + obsTxt) : 'Intervención técnica en sitio';
      }
    }
    const solTxt = String(p.solucion || '').trim() || 'Pendiente intervención en sitio';
    nuevaDesc = 'CAUSA: ' + causaTxt + '\nPROCEDIMIENTO: ' + procTxt + '\nSOLUCION: ' + solTxt;
  } else if (p.descripcion !== undefined) {
    nuevaDesc = String(p.descripcion).trim();
  }

  let matsFinal;
  if (p.materiales !== undefined || p.modoOperacion !== undefined || p.modo !== undefined) {
    const rawArr = Array.isArray(p.materiales) ? p.materiales : [];
    const limpios = rawArr.filter(m => m && !(m.es_retiro || String(m.id || '').toUpperCase() === 'RETIRO-BODEGA'));
    if (esInterno) {
      matsFinal = [];
    } else if (esRetiro && limpios.length === 0) {
      matsFinal = [{ id: 'RETIRO-BODEGA', nombre: 'RETIRO EN SITIO: Materiales / equipos por recibir en Bodega', cantidad: 1, unidad: 'RETIRO', es_retiro: true }];
    } else {
      matsFinal = limpios;
    }
  }

  return { nuevaDesc: nuevaDesc, matsFinal: matsFinal };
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

    const lotesAudit = [];

    // 1. Prioridad
    if (d.prioridad && String(d.prioridad) !== String(t.prioridad)) {
      lotesAudit.push({ campo: 'prioridad', antes: t.prioridad, despues: d.prioridad });
      cambios.prioridad = d.prioridad;
    }

    // 1.b Personal Requerido
    if (d.personalRequerido !== undefined) {
      const nuevoPersonal = Math.max(1, Number(d.personalRequerido || 1));
      const actualPersonal = Math.max(1, Number(t.personal_requerido || 1));
      if (nuevoPersonal !== actualPersonal) {
        lotesAudit.push({ campo: 'personal_requerido', antes: actualPersonal, despues: nuevoPersonal });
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
          ent = buscarEntidadCacheada_('Escuelas', x => normId(x.escuela_id) === normId(nuevoEntidadId));
          if (ent) {
            nuevoNombre = resolverNombreEntidad_('ESCUELA', ent);
            dir = ent.municipio || '';
          }
        } else if (nuevoTipoEntidad === 'INFRAESTRUCTURA') {
          ent = buscarEntidadCacheada_('Infraestructura', x => normId(x.infra_id) === normId(nuevoEntidadId));
          if (ent) { nuevoNombre = ent.nombre; dir = ent.municipio || ''; }
        } else {
          ent = buscarEntidadCacheada_('Clientes', x => normId(x.cliente_id) === normId(nuevoEntidadId));
          if (ent) { nuevoNombre = ent.nombre_completo || ent.nombre; dir = ent.municipio || ''; }
        }
        if (!ent) throw new Error('La entidad seleccionada no existe.');
      }
      if (nuevoTipoEntidad !== t.tipo_entidad) {
        lotesAudit.push({ campo: 'tipo_entidad', antes: t.tipo_entidad, despues: nuevoTipoEntidad });
        cambios.tipo_entidad = nuevoTipoEntidad;
      }
      if (nuevoEntidadId !== t.entidad_id) {
        lotesAudit.push({ campo: 'entidad_id', antes: t.entidad_id, despues: nuevoEntidadId });
        cambios.entidad_id = nuevoEntidadId;
      }
      if (nuevoNombre && nuevoNombre !== t.entidad_nombre) {
        lotesAudit.push({ campo: 'entidad_nombre', antes: t.entidad_nombre, despues: nuevoNombre });
        cambios.entidad_nombre = nuevoNombre;
      }
      if (dir && dir.toLowerCase() !== String(t.direccion_servicio || '').toLowerCase()) {
        lotesAudit.push({ campo: 'direccion_servicio', antes: t.direccion_servicio, despues: dir.toLowerCase() });
        cambios.direccion_servicio = dir.toLowerCase();
      }
    }

    // 3. Actividad
    if (d.actividadId && d.actividadId !== t.actividad_id) {
      const act = buscarActividadCacheada_(x => normId(x.actividad_id) === normId(d.actividadId) || (x.nombre_actividad && normId(x.nombre_actividad) === normId(d.actividadId)));
      if (!act) throw new Error('La actividad seleccionada no existe.');
      const nomAct = act.nombre_actividad || String(act.descripcion || '').slice(0, 80);
      lotesAudit.push({ campo: 'actividad_id', antes: t.actividad_id, despues: act.actividad_id });
      lotesAudit.push({ campo: 'actividad_nombre', antes: t.actividad_nombre, despues: nomAct });
      cambios.actividad_id = act.actividad_id;
      cambios.actividad_nombre = nomAct;
      if (t.estado !== 'Cerrado') {
        let entObj = null;
        if (nuevoTipoEntidad === 'CLIENTE') entObj = buscarEntidadCacheada_('Clientes', x => normId(x.cliente_id) === normId(nuevoEntidadId));
        else if (nuevoTipoEntidad === 'ESCUELA') entObj = buscarEntidadCacheada_('Escuelas', x => normId(x.codigo_dane || x.escuela_id) === normId(nuevoEntidadId));
        const nuevosPuntos = calcularPuntosTipologia_(act, t.tipo_ticket, entObj);
        lotesAudit.push({ campo: 'puntos_otorgados', antes: t.puntos_otorgados, despues: nuevosPuntos });
        cambios.puntos_otorgados = nuevosPuntos;
      }
    }

    // 4. Descripción y 5. Materiales (unificado con Stitch Operativo / Retiro / Interno)
    const { nuevaDesc, matsFinal } = construirDescYMaterialesEdicion_(d, esInterno);
    if (nuevaDesc && nuevaDesc !== String(t.descripcion || '').trim()) {
      lotesAudit.push({ campo: 'descripcion', antes: t.descripcion, despues: nuevaDesc });
      cambios.descripcion = nuevaDesc;
    }

    if (matsFinal !== undefined) {
      const strMat = JSON.stringify(matsFinal);
      if (strMat !== String(t.materiales || '')) {
        lotesAudit.push({ campo: 'materiales', antes: t.materiales, despues: strMat });
        cambios.materiales = strMat;
      }
    }

    // 6. Evidencias: se conservan los archivos históricos en Drive y se actualiza el enlace vigente
    if (Array.isArray(d.evidencias) && d.evidencias.length > 0) {
      const urlPrev = String(t.evidencias_url || '').trim();
      const nuevasUrls = guardarEvidencias_(d.evidencias, t.ticket_id);
      const urlFinal = nuevasUrls.join('\n');
      lotesAudit.push({ campo: 'evidencias_url', antes: urlPrev, despues: urlFinal });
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
      lotesAudit.push({ campo: 'estado', antes: t.estado, despues: d.estado });
      cambios.estado = d.estado;
      if (String(d.estado).trim().toUpperCase() === 'CANCELADO') {
        cambios.puntos_otorgados = 0;
      }
    }

    if (lotesAudit.length > 0) {
      auditLote_(u, 'Tickets', t.ticket_id, 'MODIFICACION_ADMIN', lotesAudit, motivo);
    }

    update_('Tickets', t._row, cambios);
    invalidarPuntajesTecnicos_();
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
    const t = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId) || rows_('Tickets').find(x => String(x.ticket_id).trim() === ticketId);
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
    const lotesAudit = [];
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
          ent = buscarEntidadCacheada_('Escuelas', x => normId(x.escuela_id) === normId(nuevoEntidadId) || normId(x.codigo_dane) === normId(nuevoEntidadId));
          if (ent) {
            nuevoNombre = resolverNombreEntidad_('ESCUELA', ent);
            dir = ent.municipio || '';
            zona = ent.zona || '';
            lat = ent.latitud || '';
            lng = ent.longitud || '';
          }
        } else if (nuevoTipoEntidad === 'INFRAESTRUCTURA') {
          ent = buscarEntidadCacheada_('Infraestructura', x => normId(x.infra_id) === normId(nuevoEntidadId), true);
          if (ent) {
            nuevoNombre = ent.nombre;
            dir = ent.municipio || '';
            zona = ent.zona || '';
            lat = ent.latitud || '';
            lng = ent.longitud || '';
          }
        } else {
          ent = buscarEntidadCacheada_('Clientes', x => normId(x.cliente_id) === normId(nuevoEntidadId));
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
        lotesAudit.push({ campo: 'tipo_entidad', antes: t.tipo_entidad, despues: nuevoTipoEntidad });
        cambios.tipo_entidad = nuevoTipoEntidad;
        huboCambios = true;
      }
      if (normId(nuevoEntidadId) !== normId(t.entidad_id)) {
        lotesAudit.push({ campo: 'entidad_id', antes: t.entidad_id, despues: nuevoEntidadId });
        cambios.entidad_id = nuevoEntidadId;
        huboCambios = true;
      }
      if (nuevoNombre && nuevoNombre !== t.entidad_nombre) {
        lotesAudit.push({ campo: 'entidad_nombre', antes: t.entidad_nombre, despues: nuevoNombre });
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
      const act = buscarActividadCacheada_(x => normId(x.actividad_id) === normId(nuevaActId) || (x.nombre_actividad && normId(x.nombre_actividad) === normId(nuevaActId)));
      if (!act) throw new Error('La actividad/tipología seleccionada no existe: ' + nuevaActId);
      const nomAct = act.nombre_actividad || String(act.descripcion || '').slice(0, 80);
      lotesAudit.push({ campo: 'actividad_id', antes: t.actividad_id, despues: act.actividad_id });
      lotesAudit.push({ campo: 'actividad_nombre', antes: t.actividad_nombre, despues: nomAct });
      cambios.actividad_id = act.actividad_id;
      cambios.actividad_nombre = nomAct;
      if (t.estado !== 'Cerrado') {
        let entObj = null;
        if (t.tipo_entidad === 'CLIENTE') entObj = buscarEntidadCacheada_('Clientes', x => normId(x.cliente_id) === normId(t.entidad_id));
        else if (t.tipo_entidad === 'ESCUELA') entObj = buscarEntidadCacheada_('Escuelas', x => normId(x.codigo_dane || x.escuela_id) === normId(t.entidad_id));
        const nuevosPuntos = calcularPuntosTipologia_(act, t.tipo_ticket, entObj);
        lotesAudit.push({ campo: 'puntos_otorgados', antes: t.puntos_otorgados, despues: nuevosPuntos });
        cambios.puntos_otorgados = nuevosPuntos;
      }
      huboCambios = true;
    }

    // 2. Prioridad
    if (payload.prioridad && String(payload.prioridad) !== String(t.prioridad)) {
      lotesAudit.push({ campo: 'prioridad', antes: t.prioridad, despues: payload.prioridad });
      cambios.prioridad = payload.prioridad;
      huboCambios = true;
    }

    // 3. Personal Requerido
    if (payload.personalRequerido !== undefined) {
      const nuevoP = Math.max(1, Number(payload.personalRequerido || 1));
      if (nuevoP !== Math.max(1, Number(t.personal_requerido || 1))) {
        lotesAudit.push({ campo: 'personal_requerido', antes: t.personal_requerido, despues: nuevoP });
        cambios.personal_requerido = nuevoP;
        huboCambios = true;
      }
    }

    // 4. Materiales y 5. Diagnóstico / Descripción (unificado con Stitch)
    const esInternoEdit = String(payload.tipoTicket || t.tipo_ticket).toUpperCase() === 'INTERNO';
    const { nuevaDesc, matsFinal } = construirDescYMaterialesEdicion_(payload, esInternoEdit);

    if (matsFinal !== undefined) {
      const strMat = JSON.stringify(matsFinal);
      if (strMat !== String(t.materiales || '')) {
        lotesAudit.push({ campo: 'materiales', antes: t.materiales, despues: strMat });
        cambios.materiales = strMat;
        huboCambios = true;
      }
    }

    if (nuevaDesc && nuevaDesc !== String(t.descripcion || '').trim()) {
      lotesAudit.push({ campo: 'descripcion', antes: t.descripcion, despues: nuevaDesc });
      cambios.descripcion = nuevaDesc;
      huboCambios = true;
    }

    // 6. Evidencias fotográficas (solo agregar nuevas sin borrar previas si viene [])
    if (Array.isArray(payload.evidencias) && payload.evidencias.length > 0) {
      const nuevasFiles = payload.evidencias.filter(e => e && e.base64);
      if (nuevasFiles.length > 0) {
        const prevList = String(t.evidencias_url || '').split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
        const urlsNuevas = guardarEvidencias_(nuevasFiles, t.ticket_id);
        const urlFinal = prevList.concat(urlsNuevas).join('\n');
        const urlPrev = String(t.evidencias_url || '').trim();
        if (urlFinal !== urlPrev) {
          lotesAudit.push({ campo: 'evidencias_url', antes: urlPrev, despues: urlFinal });
          cambios.evidencias_url = urlFinal;
          huboCambios = true;
        }
      }
    }

    if (lotesAudit.length > 0) {
      auditLote_(u, 'Tickets', t.ticket_id, 'EDICION_TICKET', lotesAudit, motivoAudit);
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
      fallas: String(datos.fallas !== undefined && datos.fallas !== null ? datos.fallas : '').trim(),
      activo: String(datos.activo || 'SI').toUpperCase() === 'NO' ? 'NO' : 'SI',
      fecha_creacion: new Date()
    };

    append_('Clientes', nuevoCliente);
    audit_(usuario, 'Clientes', id, 'ALTA_CLIENTE', '', '', '', String(datos.motivo || 'Alta de cliente desde creación de ticket'));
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

/* --- SOURCE: Tickets_CicloVida.gs --- */
/**
 * Tickets_CicloVida.gs — Máquina de estados, auditoría, cierres y aprobaciones de tickets.
 * Módulo desacoplado de Tickets (SRP). Transiciones auditadas y consistentes con WORKFLOW.
 */

function cerrarTicket(d) {
  return conLock_(() => {
    const u = permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']);
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', d.ticketId) || rows_('Tickets').find(x => x.ticket_id === d.ticketId);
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
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId) || rows_('Tickets').find(t => t.ticket_id === ticketId);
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
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId) || rows_('Tickets').find(x => x.ticket_id === ticketId);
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
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId) || rows_('Tickets').find(x => x.ticket_id === ticketId);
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
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId) || rows_('Tickets').find(x => x.ticket_id === ticketId);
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
    const ticket = leerFilaPorIdO1_('Tickets', 'ticket_id', ticketId) || rows_('Tickets').find(x => x.ticket_id === ticketId);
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
