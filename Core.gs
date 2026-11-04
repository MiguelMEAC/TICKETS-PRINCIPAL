/**
 * Core.gs — Backend Maestro: Configuración, Seguridad, Sesión, Entrypoints y Motor ORM para Google Sheets.
 * Arquitectura Integral TeleOps (Google Apps Script V8).
 */

// ============================================================
// 1. CONFIGURACIÓN GLOBAL, WORKFLOW Y CONSTANTES DEL SISTEMA
// ============================================================

const SPREADSHEET_ID = '1RIac2LzWUsBUYQSEQEzvqMgtB_TDO4oVHQwcjcLxSzM';
const ROOT_EVIDENCIAS = 'Evidencias_Tickets';
const ROLES = ['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','SOPORTE','NOC','TECNICO','BODEGA'];

// Máquina de estados del ticket (transiciones válidas por rol no-ADMIN).
const WORKFLOW = {
  'Creado': ['Programado', 'Cancelado'],
  'Programado': ['Pendiente', 'Auditar', 'Cancelado', 'POSPONER', 'EN_ESPERA', 'PENDIENTE_REPROGRAMACION'],
  'Pendiente': ['Programado', 'Auditar', 'Cancelado', 'POSPONER', 'EN_ESPERA'],
  'Auditar': ['Cerrado', 'Programado', 'Pendiente', 'PENDIENTE_REPROGRAMACION', 'REVISOR_SOPORTE', 'DEBUILT_PENDIENTE'],
  'PENDIENTE_REPROGRAMACION': ['Programado', 'Cancelado'],
  'REVISOR_SOPORTE': ['Auditar', 'Cancelado'],
  'DEBUILT_PENDIENTE': ['Auditar', 'Cancelado'],
  'POSPONER': ['Programado', 'Pendiente', 'Auditar', 'Cancelado'],
  'EN_ESPERA': ['Programado', 'Pendiente', 'Auditar', 'Cancelado'],
  'Cerrado': [],
  'Cancelado': []
};

// Valida la transición de estado según WORKFLOW. ADMIN puede cualquier transición.
function validarTransicion(estadoActual, nuevoEstado, rol) {
  if (rol === 'ADMIN') return true;
  const act = String(estadoActual || '').trim();
  const nue = String(nuevoEstado || '').trim();
  if (act.toUpperCase() === nue.toUpperCase()) return true;

  const normKey = s => s.toUpperCase().replace(/\s+/g, '_');
  const actNorm = normKey(act);
  const nueNorm = normKey(nue);

  for (const k in WORKFLOW) {
    if (normKey(k) === actNorm) {
      const destinos = WORKFLOW[k];
      if (destinos && destinos.some(d => normKey(d) === nueNorm)) return true;
    }
  }
  throw new Error('Transición no permitida: ' + estadoActual + ' -> ' + nuevoEstado);
}

const HEADERS = {
  Usuarios:['email','nombre','rol','activo','fecha_creacion','alerta_material_email'],
  Clientes:['cliente_id','nombre_completo','municipio','tecnologia','ancho_banda','nodo','latitud','longitud','telefono','zona','fallas','activo','fecha_creacion','telefono_respaldo','contacto_respaldo_nombre','contacto_respaldo_cargo'],
  Escuelas:['escuela_id','codigo_dane','establecimiento','sede','municipio','tecnologia','ancho_banda','nodo','latitud','longitud','telefono','contacto_docente','zona_sede','zona','fallas','activo','fecha_creacion','telefono_respaldo','contacto_respaldo_nombre','contacto_respaldo_cargo'],
  Actividades:['actividad_id','nombre_actividad','valor','horas','descripcion','tipo_entidad','activo'],
  Materiales:['material_id','nombre','tipo','referencia','marca','tecnologia','unidad','activo'],
  Infraestructura:['infra_id','municipio','nombre','zona','infraestructura','contratista','tipo_sistema_energia','altura','latitud','longitud','depende_de','nombre_contacto','telefono_contacto','fallas','activo','fecha_creacion','telefono_respaldo','contacto_respaldo_nombre','contacto_respaldo_cargo'],
  Tecnicos:['tecnico_id','cedula','nombre','email','celular','zona_cobertura','especialidad','activo'],
  Tickets:['ticket_id','tipo_ticket','fecha_creacion','tipo_entidad','entidad_id','entidad_nombre','actividad_id','actividad_nombre','descripcion','direccion_servicio','prioridad','estado','puntos_otorgados','materiales','evidencias_url','creado_por','actualizado_por','fecha_actualizacion','personal_requerido'],
  Asignaciones:['asignacion_id','ticket_id','evento','fecha_programada','hora_programada','tecnico_id','tecnico_nombre','estado_visita','observacion','puntos_otorgados','evidencias_url','creado_por','fecha_registro'],
  Registro_Cambios:['cambio_id','fecha','usuario_email','entidad','entidad_id','accion','campo','valor_anterior','valor_nuevo','detalle'],
  Config_Notificaciones:['clave','valor','fecha_actualizacion','actualizado_por'],
  Notificaciones_Log:['notif_id','tipo','clave','ticket_id','destinatarios','estado','detalle','fecha_registro'],
  Frecuencias_Nodos:['frecuencia_id','nodo_nombre','ap_nombre','canal_mhz','frecuencia_mhz','min_mhz','max_mhz','referencia_equipo','azimut','estado','activo','actualizado_por','fecha_actualizacion']
};

const ENTIDADES_ADMIN = {
  Usuarios: { clave: 'email', campos: HEADERS.Usuarios },
  Clientes: { clave: 'cliente_id', prefijo: 'CLI-', campos: HEADERS.Clientes },
  Escuelas: { clave: 'escuela_id', prefijo: 'ESC-', campos: HEADERS.Escuelas },
  Infraestructura: { clave: 'infra_id', prefijo: 'INF', campos: HEADERS.Infraestructura },
  Actividades: { clave: 'actividad_id', prefijo: 'ACT-', campos: HEADERS.Actividades },
  Materiales: { clave: 'material_id', prefijo: 'MAT-', campos: HEADERS.Materiales },
  Tecnicos: { clave: 'tecnico_id', prefijo: 'TEC-', campos: HEADERS.Tecnicos },
  Frecuencias_Nodos: { clave: 'frecuencia_id', prefijo: 'FRQ-', campos: HEADERS.Frecuencias_Nodos }
};

/**
 * REGLA DE NEGOCIO #7 — Cálculo Estricto de Puntos y Bonificaciones por Tipología:
 * 1. Tickets internos (INT-) suman estrictamente 0 pts.
 * 2. Fibra Óptica (FTTH / GPON) solo suma puntos en INSTALACIONES. En mantenimientos, revisiones o soporte suma 0 pts.
 * 3. Demás tipologías/tecnologías: otorgan el 100% del puntaje oficial de la tipología (Actividades.valor).
 */
function calcularPuntosTipologia_(actividad, tipoTicket, clienteOTecnologia) {
  const tipoTk = String(tipoTicket || '').toUpperCase().trim();
  if (tipoTk === 'INTERNO' || tipoTk.startsWith('INT')) {
    return 0;
  }
  if (!actividad) return 0;
  const valorBase = Number(actividad.valor || 0);
  if (valorBase <= 0) return 0;

  const nombreAct = String(actividad.nombre_actividad || actividad.nombre || actividad.descripcion || '').toUpperCase();
  const descAct = String(actividad.descripcion || '').toUpperCase();
  const tecCliente = String(typeof clienteOTecnologia === 'object' && clienteOTecnologia !== null ? (clienteOTecnologia.tecnologia || '') : (clienteOTecnologia || '')).toUpperCase();

  const esFibra = nombreAct.includes('FIBRA') || nombreAct.includes('FTTH') || nombreAct.includes('GPON') ||
                  descAct.includes('FIBRA') || descAct.includes('FTTH') || descAct.includes('GPON') ||
                  tecCliente.includes('FTTH') || tecCliente.includes('GPON') || tecCliente.includes('FIBRA');

  if (esFibra) {
    const esInstalacion = nombreAct.includes('INSTALAC') || nombreAct.includes('ALTA') || nombreAct.includes('NUEVA') ||
                          descAct.includes('INSTALAC') || descAct.includes('ALTA');
    if (!esInstalacion) {
      return 0;
    }
  }

  return valorBase;
}

// NOTA ARQUITECTÓNICA: Las funciones de Seguridad, Sesión, Token HMAC, Autenticación y Auditoría
// han sido modularizadas en Seguridad_Sesion.gs para mantener Core.gs en un tamaño óptimo (<400L) y alta cohesión.

// ============================================================
// 2. ENTRYPOINTS DEL SERVICIO WEB (doGet, include, ejecutarApi)
// ============================================================

function doGet(e) {
  const template = HtmlService.createTemplateFromFile('Index');
  let u = (e && e.parameter && (e.parameter.u || e.parameter.user || e.parameter.email)) || '';
  if (!u && e && e.queryString) {
    const m = e.queryString.match(/(?:^|[?&])(?:u|user|email)=([^&]+)/i);
    if (m) u = decodeURIComponent(m[1]);
  }
  template.urlUser = u;
  return template.evaluate()
    .setTitle('Gestión de Tickets')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function ejecutarApi(fn, args, authEmail) {
  if (authEmail && typeof establecerUsuarioSesion_ === 'function') {
    establecerUsuarioSesion_(authEmail);
  }
  let target = null;
  try {
    target = eval(fn);
  } catch (_) {
    target = (typeof globalThis !== 'undefined' && globalThis[fn]) || this[fn];
  }
  if (typeof target !== 'function') {
    throw Error('Función de backend no encontrada: ' + fn);
  }
  return target.apply(null, Array.isArray(args) ? args : []);
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function inicializarSistema() {
  return actualizarBaseDeDatos();
}

function autorizarTodo() {
  SpreadsheetApp.openById(SPREADSHEET_ID);
  try { MailApp.getRemainingDailyQuota(); } catch (_) {}
  Logger.log('Autorizado con éxito!');
}

// ============================================================
// 4. MOTOR ORM, CACHÉ EN MEMORIA Y HELPER DE HOJAS
// ============================================================

let _ssInstanciaCache = null;

function ss_() {
  if (!_ssInstanciaCache) {
    _ssInstanciaCache = SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  return _ssInstanciaCache;
}

function sh_(n) {
  const s = ss_().getSheetByName(n);
  if (!s) throw Error('Falta la hoja ' + n + '. Ejecute inicializarSistema.');
  return s;
}

let _memRowsCache_ = {};

function limpiarMemRowsCache_(n) {
  if (n) {
    delete _memRowsCache_[n];
  } else {
    _memRowsCache_ = {};
  }
}

function rows_(n) {
  if (_memRowsCache_[n]) return _memRowsCache_[n];
  const v = sh_(n).getDataRange().getValues();
  if (v.length < 2) {
    _memRowsCache_[n] = [];
    return [];
  }
  const res = v.slice(1).filter(r => r.some(x => x !== '')).map((r, i) => {
    const o = { _row: i + 2 };
    v[0].forEach((h, j) => {
      const rawH = String(h || '').trim();
      o[rawH] = r[j];
      const normH = rawH.toLowerCase();
      if (normH !== rawH) o[normH] = r[j];
      const mapped = nuevaCol_(rawH);
      if (mapped && mapped !== rawH && mapped !== normH) o[mapped] = r[j];
    });
    return o;
  });
  _memRowsCache_[n] = res;
  return res;
}

function append_(n, o) {
  limpiarMemRowsCache_(n);
  const sh = sh_(n);
  const ultCol = sh.getLastColumn();
  if (ultCol < 1) {
    sh.appendRow((HEADERS[n] || []).map(h => o[h] ?? ''));
    return;
  }
  const headers = sh.getRange(1, 1, 1, ultCol).getValues()[0];
  const fila = headers.map(h => {
    const rawH = String(h || '').trim();
    const normH = rawH.toLowerCase();
    const mapped = nuevaCol_(rawH);
    if (o[rawH] !== undefined) return o[rawH];
    if (o[normH] !== undefined) return o[normH];
    if (mapped && o[mapped] !== undefined) return o[mapped];
    return '';
  });
  sh.appendRow(fila);
}

function update_(n, row, o) {
  limpiarMemRowsCache_(n);
  const sh = sh_(n);
  const ultCol = sh.getLastColumn();
  if (ultCol < 1) return;
  const headers = sh.getRange(1, 1, 1, ultCol).getValues()[0];
  const filaRango = sh.getRange(row, 1, 1, ultCol);
  const filaValores = filaRango.getValues()[0];
  let modificado = false;

  const mapaCol = {};
  headers.forEach((h, idx) => {
    const rawH = String(h || '').trim();
    mapaCol[rawH] = idx;
    mapaCol[rawH.toLowerCase()] = idx;
    const mapped = nuevaCol_(rawH);
    if (mapped) mapaCol[mapped] = idx;
  });

  Object.keys(o).forEach(k => {
    const colIdx = mapaCol[k] !== undefined ? mapaCol[k] : mapaCol[k.toLowerCase()];
    if (colIdx !== undefined) {
      if (filaValores[colIdx] !== o[k]) {
        filaValores[colIdx] = o[k];
        modificado = true;
      }
    }
  });

  if (modificado) {
    filaRango.setValues([filaValores]);
  }
}

function conLock_(fn) {
  const l = LockService.getScriptLock();
  const obtenido = l.tryLock(30000);
  if (!obtenido) {
    throw Error('El sistema se encuentra procesando otra transacción concurrente. Por favor, reintente en unos momentos.');
  }
  try {
    return fn();
  } finally {
    try { l.releaseLock(); } catch (_) {}
  }
}

function id_(prefix, sheet, field, registros) {
  let valores = [];
  if (Array.isArray(registros)) {
    valores = registros.map(r => r[field]);
  } else {
    const s = sh_(sheet);
    const lastRow = s.getLastRow();
    if (lastRow > 1) {
      const lastCol = s.getLastColumn();
      const hdr = s.getRange(1, 1, 1, lastCol).getValues()[0];
      let colIdx = -1;
      hdr.forEach((h, i) => {
        const raw = String(h == null ? '' : h).trim();
        if (raw === field || raw.toLowerCase() === String(field).toLowerCase() || nuevaCol_(raw) === field) colIdx = i;
      });
      if (colIdx < 0) throw Error('Columna no encontrada: ' + field + ' en ' + sheet);
      const datos = s.getRange(2, colIdx + 1, lastRow - 1, 1).getValues();
      valores = datos.map(f => f[0]);
    }
  }
  const n = valores.map(v => {
    const str = String(v == null ? '' : v);
    const m = str.match(/\d+/);
    return m ? Number(m[0]) : NaN;
  }).filter(x => !Number.isNaN(x));

  let nextNum = 0;
  if (n.length) {
    nextNum = n[0];
    for (let i = 1; i < n.length; i++) {
      if (n[i] > nextNum) nextNum = n[i];
    }
  }
  nextNum = nextNum + 1;
  if (prefix === 'INF') return prefix + nextNum;
  return prefix + String(nextNum).padStart(4, '0');
}

function serializarParaCliente_(valor) {
  if (valor instanceof Date) {
    if (valor.getFullYear() <= 1900) {
      return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'HH:mm');
    }
    return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  }
  if (typeof valor === 'string') {
    if (valor.indexOf('1899-12-30') >= 0) {
      const matchRange = valor.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      if (matchRange) return matchRange[1] + ' - ' + matchRange[2];
      const matchTime = valor.match(/(\d{1,2}:\d{2})/);
      return matchTime ? matchTime[1] : '';
    }
    return valor;
  }
  if (Array.isArray(valor)) return valor.map(serializarParaCliente_);
  if (valor && typeof valor === 'object') {
    const copia = {};
    Object.keys(valor).forEach(clave => {
      const v = valor[clave];
      if ((clave.includes('fecha') || clave === 'fecha_programada') && (v instanceof Date && v.getFullYear() <= 1900)) {
        copia[clave] = '';
        return;
      }
      if ((clave.includes('fecha') || clave === 'fecha_programada') && typeof v === 'string' && v.indexOf('1899-12-30') >= 0) {
        copia[clave] = '';
        return;
      }
      copia[clave] = serializarParaCliente_(v);
    });
    return copia;
  }
  return valor;
}

const MAPEO_COLS_ = {
  Email:'email',Nombre:'nombre',Rol:'rol',Activo:'activo',Fecha_Creacion:'fecha_creacion',
  Cliente_ID:'cliente_id',Nombre_Completo:'nombre_completo',Municipio:'municipio',Tecnologia:'tecnologia',Ancho_Banda:'ancho_banda',Nodo:'nodo',Coordenadas:'latitud',Telefono:'telefono',Zona:'zona',Fallas:'fallas',
  Escuela_ID:'escuela_id',Codigo_Dane:'codigo_dane',Establecimiento:'establecimiento',Sede:'sede',Contacto_Docente:'contacto_docente',Zona_Sede:'zona_sede',
  Actividad_ID:'actividad_id',Nombre_Actividad:'nombre_actividad',Valor:'valor',Horas:'horas',Descripcion:'descripcion',
  Material_ID:'material_id',Tipo:'tipo',Referencia:'referencia',Marca:'marca',Unidad:'unidad',
  ID:'infra_id',Infra_ID:'infra_id',MUNICIPIO:'municipio',NOMBRE:'nombre',ZONA:'zona',INFRAESTRUCTURA:'infraestructura',CONTRATISTA:'contratista','TIPO DE SISTEMA DE ENERGIA':'tipo_sistema_energia',ALTURA:'altura',COORDENADAS:'latitud',DEPENDE_DE:'depende_de','NOMBRE DE CONTACTO':'nombre_contacto',TELEFONO_CONTACTO:'telefono_contacto',FALLAS:'fallas',ACTIVO:'activo',Altura_Torre:'altura',
  Tecnico_ID:'tecnico_id',Cedula:'cedula',Celular:'celular',Zona_Cobertura:'zona_cobertura',Especialidad:'especialidad',Puntaje_Actual:'puntaje_actual',
  Ticket_ID:'ticket_id',Tipo_Ticket:'tipo_ticket',Tipo_Entidad:'tipo_entidad',Entidad_ID:'entidad_id',Entidad_Nombre:'entidad_nombre',Actividad_Nombre:'actividad_nombre',Direccion_Servicio:'direccion_servicio',Prioridad:'prioridad',Estado:'estado',Puntos_Otorgados:'puntos_otorgados',Materiales:'materiales',Evidencias_URL:'evidencias_url',Creado_Por:'creado_por',Actualizado_Por:'actualizado_por',Fecha_Actualizacion:'fecha_actualizacion',Personal_Requerido:'personal_requerido',Tecnicos_Requeridos:'personal_requerido',
  Asignacion_ID:'asignacion_id',Evento:'evento',Fecha_Programada:'fecha_programada',Hora_Programada:'hora_programada',Tecnico_Nombre:'tecnico_nombre',Estado_Visita:'estado_visita',Observacion:'observacion',Fecha_Registro:'fecha_registro',
  Cambio_ID:'cambio_id',Fecha:'fecha',Usuario_Email:'usuario_email',Entidad:'entidad',Accion:'accion',Campo:'campo',Valor_Anterior:'valor_anterior',Valor_Nuevo:'valor_nuevo',Detalle:'detalle'
};

const MAPEO_COLS_BAJA_ = {};
Object.keys(MAPEO_COLS_).forEach(k => MAPEO_COLS_BAJA_[k.toLowerCase()] = MAPEO_COLS_[k]);

function nuevaCol_(h) {
  const k = String(h == null ? '' : h).trim().toLowerCase();
  return MAPEO_COLS_BAJA_[k] || String(h == null ? '' : h).trim();
}

/**
 * Resuelve de forma centralizada y determinística el nombre legible de cualquier entidad (Escuela, Infraestructura, Cliente, Interno).
 */
function resolverNombreEntidad_(tipoEntidad, entidadObj) {
  if (!entidadObj) return '';
  const tipo = String(tipoEntidad || '').toUpperCase();
  if (tipo === 'INTERNO') return 'INTERNO';
  if (tipo === 'INFRAESTRUCTURA') return String(entidadObj.nombre || entidadObj.nodo || 'NODO INFRA').trim();
  if (tipo === 'ESCUELA') {
    const est = entidadObj.establecimiento ? String(entidadObj.establecimiento).trim() : '';
    const sede = entidadObj.sede ? String(entidadObj.sede).trim() : '';
    // Regla de Negocio: La sede educativa es el destino operativo real, sin concatenar la institución para no saturar
    if (sede) return sede;
    if (est) return est;
    return 'Escuela #' + String(entidadObj.escuela_id || entidadObj.codigo_dane || '').trim();
  }
  return String(entidadObj.nombre_completo || entidadObj.nombre || '').trim();
}


