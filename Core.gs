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
  'Creado': ['Programado', 'Cancelado', 'PENDIENTE_REPROGRAMACION'],
  'Programado': ['Pendiente', 'Auditar', 'Cancelado', 'POSPONER', 'EN_ESPERA', 'PENDIENTE_REPROGRAMACION'],
  'Pendiente': ['Programado', 'Auditar', 'Cancelado', 'POSPONER', 'EN_ESPERA', 'PENDIENTE_REPROGRAMACION'],
  'Auditar': ['Cerrado', 'PENDIENTE_REPROGRAMACION', 'REVISOR_SOPORTE', 'DEBUILT_PENDIENTE'],
  'PENDIENTE_REPROGRAMACION': ['Programado', 'Cancelado'],
  'REVISOR_SOPORTE': ['Auditar', 'Cancelado'],
  'DEBUILT_PENDIENTE': ['Auditar', 'Cancelado'],
  'POSPONER': ['Programado', 'Pendiente', 'Auditar', 'PENDIENTE_REPROGRAMACION', 'Cancelado'],
  'EN_ESPERA': ['Programado', 'Pendiente', 'Auditar', 'PENDIENTE_REPROGRAMACION', 'Cancelado'],
  'Cerrado': [],
  'Cancelado': []
};

// Valida la transición de estado según WORKFLOW. ADMIN puede cualquier transición salvo violaciones críticas.
function validarTransicion(estadoActual, nuevoEstado, rol) {
  const act = String(estadoActual || '').trim();
  const nue = String(nuevoEstado || '').trim();
  if (act.toUpperCase() === nue.toUpperCase()) return true;
  if (act.toUpperCase() === 'AUDITAR' && nue.toUpperCase() === 'PROGRAMADO') {
    throw Error('Transición inválida: No se puede programar directamente un ticket en Auditoría. Debe ser rechazado a PENDIENTE_REPROGRAMACION.');
  }
  if (rol === 'ADMIN') return true;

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
  Usuarios:['email','nombre','rol','activo','fecha_creacion','alerta_material_email','cedula','pin'],
  Clientes:['cliente_id','nombre_completo','municipio','tecnologia','ancho_banda','nodo','latitud','longitud','telefono','zona','fallas','activo','fecha_creacion','telefono_respaldo','contacto_respaldo_nombre','contacto_respaldo_cargo','numero_abonado','documento','direccion','ip_wan'],
  Escuelas:['escuela_id','codigo_dane','establecimiento','sede','municipio','tecnologia','ancho_banda','nodo','latitud','longitud','telefono','contacto_docente','zona_sede','zona','fallas','activo','fecha_creacion','telefono_respaldo','contacto_respaldo_nombre','contacto_respaldo_cargo','proveedor_red'],
  Actividades:['actividad_id','nombre_actividad','valor','horas','descripcion','tipo_entidad','activo'],
  Materiales:['material_id','nombre','tipo','referencia','marca','tecnologia','unidad','activo'],
  Infraestructura:['infra_id','municipio','nombre','zona','infraestructura','contratista','tipo_sistema_energia','altura','latitud','longitud','depende_de','nombre_contacto','telefono_contacto','fallas','activo','fecha_creacion','telefono_respaldo','contacto_respaldo_nombre','contacto_respaldo_cargo'],
  Tecnicos:['tecnico_id','cedula','nombre','email','celular','zona_cobertura','especialidad','activo'],
  Tickets:['ticket_id','tipo_ticket','fecha_creacion','tipo_entidad','entidad_id','entidad_nombre','actividad_id','actividad_nombre','descripcion','direccion_servicio','prioridad','estado','puntos_otorgados','materiales','evidencias_url','creado_por','actualizado_por','fecha_actualizacion','personal_requerido'],
  Asignaciones:['asignacion_id','ticket_id','evento','fecha_programada','hora_programada','tecnico_id','tecnico_nombre','estado_visita','observacion','puntos_otorgados','evidencias_url','creado_por','fecha_registro'],
  Registro_Cambios:['cambio_id','fecha','usuario_email','entidad','entidad_id','accion','campo','valor_anterior','valor_nuevo','detalle'],
  Config_Notificaciones:['clave','valor','fecha_actualizacion','actualizado_por'],
  Notificaciones_Log:['notif_id','tipo','clave','ticket_id','destinatarios','estado','detalle','fecha_registro'],
  Frecuencias_Nodos:['frecuencia_id','nodo_nombre','ap_nombre','canal_mhz','frecuencia_mhz','min_mhz','max_mhz','referencia_equipo','estado','activo','actualizado_por','fecha_actualizacion','ip_antena'],
  Tickets_Historico:['ticket_id','tipo_ticket','fecha_creacion','tipo_entidad','entidad_id','entidad_nombre','actividad_id','actividad_nombre','descripcion','direccion_servicio','prioridad','estado','puntos_otorgados','materiales','evidencias_url','creado_por','actualizado_por','fecha_actualizacion','personal_requerido'],
  Asignaciones_Historico:['asignacion_id','ticket_id','evento','fecha_programada','hora_programada','tecnico_id','tecnico_nombre','estado_visita','observacion','puntos_otorgados','evidencias_url','creado_por','fecha_registro'],
  Registro_Cambios_Historico:['cambio_id','fecha','usuario_email','entidad','entidad_id','accion','campo','valor_anterior','valor_nuevo','detalle'],
  Vehiculos:['vehiculo_id','tipo','placa','marca_modelo','nombre_identificador','tecnico_id','tecnico_nombre','kilometraje_inicial','kilometraje_actual','zona_base','activo','fecha_creacion','tecnico_secundario_id','tecnico_secundario_nombre'],
  Control_Kilometraje:['registro_id','fecha','vehiculo_id','placa','tipo_vehiculo','tecnico_id','tecnico_nombre','km_inicial','km_final','km_recorridos','observaciones','registrado_por','fecha_registro'],
  Control_Combustible:['tanqueada_id','fecha','vehiculo_id','placa','tipo_vehiculo','tecnico_id','tecnico_nombre','km_odometro','galones','valor_total','valor_galon','estacion_servicio','observaciones','registrado_por','fecha_registro'],
  Liquidacion_Puntos:['liquidacion_id','ticket_id','fecha_cierre','mes','tecnico_id','tecnico_nombre','puntos','actividad_nombre','tipo_ticket','entidad_nombre','zona','operador']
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
  const valorBase = Number(String(actividad.valor == null ? 0 : actividad.valor).replace(',', '.'));
  if (!Number.isFinite(valorBase) || valorBase <= 0) return 0;

  const tipoAct = String(actividad.tipo_entidad || '').toUpperCase().trim();
  const esEscuela = tipoTk === 'ESCUELA' || tipoAct === 'ESCUELA' ||
    Boolean(clienteOTecnologia && typeof clienteOTecnologia === 'object' && (clienteOTecnologia.escuela_id || clienteOTecnologia.codigo_dane));
  if (esEscuela) {
    return valorBase;
  }

  const nombreAct = String(actividad.nombre_actividad || actividad.nombre || actividad.descripcion || '').toUpperCase();
  const descAct = String(actividad.descripcion || '').toUpperCase();
  const tecCliente = String(typeof clienteOTecnologia === 'object' && clienteOTecnologia !== null ? (clienteOTecnologia.tecnologia || '') : (clienteOTecnologia || '')).toUpperCase();

  const esFibra = nombreAct.includes('FIBRA') || nombreAct.includes('FTTH') || nombreAct.includes('GPON') ||
                  tecCliente.includes('FTTH') || tecCliente.includes('GPON') || tecCliente.includes('FIBRA');

  if (esFibra) {
    const esMantenimiento = nombreAct.includes('MANTEN') || nombreAct.includes('SOPORTE') || nombreAct.includes('REPARAC') ||
                            nombreAct.includes('REVISI') || nombreAct.includes('TRASLADO') || nombreAct.includes('RETIRO') ||
                            nombreAct.includes('DESINSTAL') || nombreAct.includes('FALLA');
    const esInstalacion = !esMantenimiento && /\b(INSTALAC\w*|ALTA\s+DE\s+SERVICIO|NUEVA\s+CONEXI\w*|NUEVO\s+SERVICIO)\b/.test(nombreAct);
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

// Favicon Oficial OCA TICS (Símbolo Telecom 32x32 PNG Naranja Corporativo #FF5E14)
const OCATICS_FAVICON_BASE64_ = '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';

let _memDoGetChecksDone = false;
let _memIndexShellHtml = null;

function compactarHtmlBoot_(raw) {
  if (!raw || typeof raw !== 'string') return raw;
  // 1. Compactar CSS estático de <style> eliminando comentarios /* ... */ y espacios superfluos
  let out = raw.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_, attrs, css) => {
    const cssClean = css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^[ \t]+|[ \t]+$/gm, '')
      .replace(/\n{2,}/g, '\n');
    return '<style' + attrs + '>' + cssClean + '</style>';
  });
  // 2. Recortar sangría inicial y líneas vacías sin alterar literales JS ni contenido en línea
  out = out.replace(/^[ \t]+/gm, '').replace(/\r?\n[ \t]*(?=\r?\n)/g, '');
  return out;
}

function doGet(e) {
  // Saneamiento de arranque: validar una sola vez por instancia V8 o bandera CacheService
  if (!_memDoGetChecksDone) {
    _memDoGetChecksDone = true;
    try {
      const cacheBoot = CacheService.getScriptCache();
      if (!cacheBoot || !cacheBoot.get('boot_checks_ok_v1')) {
        if (typeof asegurarPoblacionFrecuenciasUnaVez_ === 'function') {
          try { asegurarPoblacionFrecuenciasUnaVez_(); } catch (_) {}
        }
        if (typeof asegurarTriggerCierre7PM_ === 'function') {
          try { asegurarTriggerCierre7PM_(false); } catch (_) {}
        }
        if (cacheBoot) cacheBoot.put('boot_checks_ok_v1', '1', 3600);
      }
    } catch (_) {}
  }

  let u = (e && e.parameter && (e.parameter.u || e.parameter.user || e.parameter.email)) || '';
  if (!u && e && e.queryString) {
    const m = e.queryString.match(/(?:^|[?&])(?:u|user|email)=([^&]+)/i);
    if (m) {
      try { u = decodeURIComponent(m[1]); } catch (_) { u = m[1]; }
    }
  }
  const uEsc = String(u || '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/</g, '\\x3c')
    .replace(/>/g, '\\x3e')
    .replace(/\r/g, '')
    .replace(/\n/g, '');

  if (!_memIndexShellHtml) {
    const template = HtmlService.createTemplateFromFile('Index');
    template.urlUser = '__TELEOPS_INITIAL_USER_TOKEN__';
    template.faviconBase64 = OCATICS_FAVICON_BASE64_;
    _memIndexShellHtml = compactarHtmlBoot_(template.evaluate().getContent());
  }

  const htmlFinal = _memIndexShellHtml.replace('__TELEOPS_INITIAL_USER_TOKEN__', () => uEsc);
  const output = HtmlService.createHtmlOutput(htmlFinal)
    .setTitle('OCA TICS · Sistema de Gestión de Tickets')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

  return output;
}

const API_PUBLICA_ = new Set([
  'actualizarPrioridadTicketsLote', 'altaRapidaCliente', 'aprobarTicketJefe', 'archivarTicketsHistoricos', 'auditoria',
  'cambiarEstadoRadioAP', 'cambiarEstadoTicketAdmin', 'cancelarTicketAdmin', 'cerrarTicket', 'confirmarVisitaTicket',
  'crearNodoInfraestructuraRF', 'crearTicket', 'desactivarEntidadAdmin', 'desactivarVehiculoFlota',
  'detalleLiquidacionTecnico', 'detalleTicket', 'editarJornadaKmFlota', 'editarTanqueadaFlota',
  'editarTicket', 'editarTicketAdmin', 'eliminarJornadaKmFlota', 'eliminarRadioAP', 'eliminarTanqueadaFlota',
  'forzarSincronizacionBD', 'guardarConfigNotificacionesBodega', 'guardarEntidadAdmin', 'guardarFrecuenciaNodo',
  'guardarPreferenciaBodega', 'guardarVehiculoFlota', 'instalarTriggersDesatendidos', 'listarDespachosBodega',
  'listarEntidadAdminPaginado', 'listarProgramacion', 'listarTicketsPaginado',
  'marcarComoAuditar', 'marcarNovedadVisitaTicket', 'obtenerArranque', 'obtenerCatalogo',
  'obtenerConfigNotificacionesBodega', 'obtenerDatosInicialesFlota', 'obtenerFrecuenciasPorNodo',
  'obtenerHistorialVehiculoFlota', 'obtenerIndiceEntidadAdmin', 'obtenerJornadaPorFechaFlota',
  'obtenerNodosInfraestructura', 'obtenerNotificacionesInApp', 'obtenerOpcionesSelect',
  'obtenerBootstrapInicial', 'obtenerDeltaSync',
  'obtenerResumenFlotaCombustible', 'obtenerResumenNodosFrecuencias', 'obtenerTecnicosParaFlota',
  'obtenerVersionEstado', 'poblarHojaFrecuenciasDesdeExcelOriginal', 'posponerTicket', 'programarTicket', 'reasignarTecnicoVehiculoFlota', 'rechazarTicketJefe',
  'registrarKmFinalFlota', 'registrarKmInicialFlota', 'registrarNuevoCliente', 'registrarTanqueadaFlota',
  'reiniciarHistorialTicketsCeroApi', 'reportarFaltaMaterial', 'reportePuntosTecnicos', 'subsanarEvidenciasTicket'
]);

function ejecutarApi(fn, args, authToken) {
  const nombreFn = String(fn || '').trim();
  if (!API_PUBLICA_.has(nombreFn)) {
    throw Error('Operación de API no autorizada: ' + nombreFn);
  }
  if (typeof establecerUsuarioSesion_ === 'function') {
    establecerUsuarioSesion_(authToken);
  }
  const target = (typeof globalThis !== 'undefined' && globalThis[nombreFn]) || this[nombreFn];
  if (typeof target !== 'function') {
    throw Error('Función de backend no encontrada: ' + nombreFn);
  }
  return target.apply(null, Array.isArray(args) ? args : []);
}

const TEMPLATES_INCLUDE_PERMITIDOS_ = new Set([
  'Brand_Assets', 'CSS_Bundle', 'App_Core.js', 'UI_MiniMapa', 'UI_TicketCard',
  'Views_Auth_Perfiles', 'FormKit_Core.js', 'Views_Dashboard', 'Views_Programacion',
  'Views_Auditoria', 'Views_Reportes', 'Views_Admin', 'Views_SmartHub',
  'Views_Bodega', 'UI_CentroNotificaciones', 'Views_Frecuencias', 'Views_Combustible'
]);

function include(name) {
  const cleanName = String(name || '').trim();
  if (!TEMPLATES_INCLUDE_PERMITIDOS_.has(cleanName)) {
    throw Error('Plantilla no autorizada: ' + cleanName);
  }
  return HtmlService.createHtmlOutputFromFile(cleanName).getContent();
}

function inicializarSistema() {
  exigirAdminSetupInicial_();
  return actualizarBaseDeDatosInterno_();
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
let _memHeadersCache_ = {};
let _memIndicesO1_ = {};

function invalidarVersionEstado_() {
  const nuevaVer = String(Date.now()) + '_' + Math.floor(Math.random() * 1000);
  try {
    const cache = CacheService.getScriptCache();
    if (cache) cache.put('version_estado', nuevaVer, 600);
  } catch (_) {}
  return nuevaVer;
}

function obtenerVersionEstadoSegura_() {
  try {
    const cache = CacheService.getScriptCache();
    const hit = cache ? cache.get('version_estado') : null;
    if (hit) return String(hit).trim();
    const shAud = ss_().getSheetByName('Registro_Cambios') || ss_().getSheetByName('Auditoria');
    const shTk = ss_().getSheetByName('Tickets');
    const ver = (shAud ? shAud.getLastRow() : 0) + '_' + (shTk ? shTk.getLastRow() : 0);
    if (cache) cache.put('version_estado', ver, 600);
    return ver;
  } catch (_) {
    return '';
  }
}

function clavesIndiceO1DeHoja_(n) {
  const setKeys = new Set([
    'idx_o1_' + n,
    'idx_o1_' + n + '_ticket_id',
    'idx_o1_' + n + '_clave'
  ]);
  if (typeof ENTIDADES_ADMIN !== 'undefined' && ENTIDADES_ADMIN[n] && ENTIDADES_ADMIN[n].clave) {
    setKeys.add('idx_o1_' + n + '_' + ENTIDADES_ADMIN[n].clave);
  }
  if (n === 'Vehiculos') setKeys.add('idx_o1_Vehiculos_vehiculo_id');
  if (n === 'Control_Kilometraje') setKeys.add('idx_o1_Control_Kilometraje_registro_id');
  if (n === 'Control_Combustible') setKeys.add('idx_o1_Control_Combustible_tanqueada_id');
  return Array.from(setKeys);
}

function invalidarIndiceO1_(n) {
  if (n) {
    Object.keys(_memIndicesO1_).forEach(k => {
      if (k === n || k.indexOf(n + '|') === 0) delete _memIndicesO1_[k];
    });
    try { CacheService.getScriptCache().removeAll(clavesIndiceO1DeHoja_(n)); } catch (_) {}
  } else {
    _memIndicesO1_ = {};
    try {
      const c = CacheService.getScriptCache();
      if (c) {
        const allKeys = [];
        Object.keys(HEADERS).forEach(h => {
          clavesIndiceO1DeHoja_(h).forEach(k => allKeys.push(k));
        });
        if (allKeys.length) c.removeAll(allKeys);
      }
    } catch (_) {}
  }
}

function limpiarMemRowsCache_(n, incluirHeaders, incluirIndiceO1) {
  if (n) {
    delete _memRowsCache_[n];
    if (incluirIndiceO1) {
      invalidarIndiceO1_(n);
    }
    if (incluirHeaders) {
      delete _memHeadersCache_[n];
      try { CacheService.getScriptCache().remove('hdr_o1_' + n); } catch (_) {}
    }
    try {
      const c = CacheService.getScriptCache();
      if (c) {
        let totalChunks = 25;
        try {
          const metaRaw = c.get('tbl_o1_' + n + '_meta');
          if (metaRaw) {
            const metaObj = JSON.parse(metaRaw);
            if (metaObj && Number(metaObj.chunks) > totalChunks) {
              totalChunks = Math.min(64, Number(metaObj.chunks));
            }
          }
        } catch (_) {}
        const keys = ['tbl_o1_' + n + '_meta'];
        for (let k = 0; k < totalChunks; k++) keys.push('tbl_o1_' + n + '_' + k);
        c.removeAll(keys);
      }
    } catch (_) {}
  } else {
    _memRowsCache_ = {};
    if (incluirIndiceO1) _memIndicesO1_ = {};
    if (incluirHeaders) _memHeadersCache_ = {};
    try {
      const c = CacheService.getScriptCache();
      if (c) {
        const keys = [];
        Object.keys(HEADERS).forEach(h => {
          keys.push('tbl_o1_' + h + '_meta');
          for (let k = 0; k < 25; k++) keys.push('tbl_o1_' + h + '_' + k);
          if (incluirHeaders) keys.push('hdr_o1_' + h);
          if (incluirIndiceO1) clavesIndiceO1DeHoja_(h).forEach(ik => keys.push(ik));
        });
        if (keys.length) c.removeAll(keys);
      }
    } catch (_) {}
  }
}

function forzarSincronizacionBD() {
  const uSync = permitir_(['ADMIN', 'SOPORTE', 'NOC', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION', 'TECNICO', 'BODEGA']);
  if (uSync && uSync.rol !== 'ADMIN') {
    try {
      const cTh = CacheService.getScriptCache();
      const thKey = 'sync_bd_cd_' + String(uSync.email || 'anon').trim().toLowerCase();
      if (cTh) {
        if (cTh.get(thKey)) {
          return { ok: true, throttled: true, ts: Date.now() };
        }
        cTh.put(thKey, '1', 15);
      }
    } catch (_) {}
  }
  limpiarMemRowsCache_(null, true, true);
  const entidadesCat = [
    'Clientes', 'Escuelas', 'Infraestructura', 'Actividades',
    'Materiales', 'Tecnicos', 'Usuarios', 'Frecuencias_Nodos'
  ];
  if (typeof invalidarCacheEntidad_ === 'function') {
    entidadesCat.forEach(ent => {
      try { invalidarCacheEntidad_(ent); } catch (_) {}
    });
  }
  _memRowsCache_ = {};
  _memIndicesO1_ = {};
  _memHeadersCache_ = {};
  if (typeof _memUsuariosActivos_ !== 'undefined') _memUsuariosActivos_ = null;
  if (typeof _memUsuariosMapO1_ !== 'undefined') _memUsuariosMapO1_ = null;
  if (typeof _memReportePuntosCache !== 'undefined') _memReportePuntosCache = {};
  if (typeof invalidarCacheFlota_ === 'function') {
    try { invalidarCacheFlota_(); } catch (_) {}
  }
  invalidarVersionEstado_();
  if (typeof invalidarPuntajesTecnicos_ === 'function') {
    try { invalidarPuntajesTecnicos_(); } catch (_) {}
  }
  if (typeof invalidarVersionBonificaciones_ === 'function') {
    try { invalidarVersionBonificaciones_(false); } catch (_) {}
  }
  if (typeof invalidarCacheProgramacion_ === 'function') {
    try { invalidarCacheProgramacion_(); } catch (_) {}
  }
  return { ok: true, ts: Date.now() };
}

function obtenerHeadersHoja_(n) {
  if (_memHeadersCache_[n] && _memHeadersCache_[n].length) return _memHeadersCache_[n];
  try {
    const cHit = CacheService.getScriptCache().get('hdr_o1_' + n);
    if (cHit) {
      const parsed = JSON.parse(cHit);
      if (Array.isArray(parsed) && parsed.length) {
        _memHeadersCache_[n] = parsed;
        return parsed;
      }
    }
  } catch (_) {}
  const sh = sh_(n);
  const ultCol = sh.getLastColumn();
  if (ultCol < 1) return [];
  const hdr = sh.getRange(1, 1, 1, ultCol).getValues()[0];
  _memHeadersCache_[n] = hdr;
  try { CacheService.getScriptCache().put('hdr_o1_' + n, JSON.stringify(hdr), 600); } catch (_) {}
  return hdr;
}

function comprimirCacheStr_(str) {
  const s = String(str == null ? '' : str);
  try {
    if (s.length > 8192 && typeof Utilities !== 'undefined' && typeof Utilities.gzip === 'function' && typeof Utilities.base64Encode === 'function' && typeof Utilities.newBlob === 'function') {
      const gzBlob = Utilities.gzip(Utilities.newBlob(s, 'application/json'));
      const b64 = Utilities.base64Encode(gzBlob.getBytes());
      if (b64 && b64.length < s.length) return { gz: true, data: b64 };
    }
  } catch (_) {}
  return { gz: false, data: s };
}

function descomprimirCacheStr_(data, gz) {
  if (!gz) return String(data == null ? '' : data);
  try {
    if (typeof Utilities !== 'undefined' && typeof Utilities.ungzip === 'function' && typeof Utilities.base64Decode === 'function' && typeof Utilities.newBlob === 'function') {
      const bytes = Utilities.base64Decode(String(data));
      return Utilities.ungzip(Utilities.newBlob(bytes, 'application/x-gzip')).getDataAsString('UTF-8');
    }
  } catch (_) {}
  return '';
}

/**
 * Índice O(1) `{ [id]: rowNumber }` respaldado en RAM + CacheService (con soporte GZIP para > 10.000 filas).
 * Lee exclusivamente la columna de clave primaria cuando no está en caché.
 */
function bytesUtf8Longitud_(str) {
  const s = String(str == null ? '' : str);
  try {
    if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.newBlob === 'function') {
      return Utilities.newBlob(s).getBytes().length;
    }
  } catch (_) {}
  return s.length * 2;
}

function obtenerIndiceFilasO1_(n, pkField, forzarReconstruccion) {
  const pk = String(pkField || 'ticket_id').trim();
  const memKey = n + '|' + pk;
  const cacheKey = 'idx_o1_' + n + '_' + pk;
  const esCaseInsensitive = pk.toLowerCase() === 'email';

  if (!forzarReconstruccion && _memIndicesO1_[memKey]) return _memIndicesO1_[memKey];
  if (!forzarReconstruccion) {
    try {
      const c = CacheService.getScriptCache();
      const hit = c ? c.get(cacheKey) : null;
      if (hit) {
        const rawJson = hit.indexOf('GZ:') === 0 ? descomprimirCacheStr_(hit.slice(3), true) : hit;
        if (rawJson) {
          const parsed = JSON.parse(rawJson);
          if (parsed && typeof parsed === 'object') {
            _memIndicesO1_[memKey] = parsed;
            return parsed;
          }
        }
      }
    } catch (_) {}
  }

  const sh = sh_(n);
  const ult = sh.getLastRow();
  const mapa = {};
  if (ult >= 2) {
    const headers = obtenerHeadersHoja_(n);
    const colIdx = headers.findIndex(h => {
      const raw = String(h == null ? '' : h).trim();
      return raw === pk || raw.toLowerCase() === pk.toLowerCase() || nuevaCol_(raw).toLowerCase() === pk.toLowerCase();
    });
    if (colIdx >= 0) {
      const ids = sh.getRange(2, colIdx + 1, ult - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        const val = String(ids[i][0] == null ? '' : ids[i][0]).trim();
        if (val) {
          mapa[val] = i + 2;
          if (esCaseInsensitive) mapa[val.toLowerCase()] = i + 2;
        }
      }
    }
  }
  _memIndicesO1_[memKey] = mapa;
  try {
    const json = JSON.stringify(mapa);
    if (bytesUtf8Longitud_(json) < 95000) {
      CacheService.getScriptCache().put(cacheKey, json, 180);
    } else {
      const comp = comprimirCacheStr_(json);
      const valGuardar = comp.gz ? ('GZ:' + comp.data) : comp.data;
      if (bytesUtf8Longitud_(valGuardar) < 95000) CacheService.getScriptCache().put(cacheKey, valGuardar, 180);
    }
  } catch (_) {}
  return mapa;
}

/**
 * Lectura directa en tiempo constante O(1) (< 60ms) sin escaneo de toda la hoja.
 */
function leerFilaPorIdO1_(n, pkField, idValue) {
  const idStr = String(idValue == null ? '' : idValue).trim();
  if (!idStr) return null;
  const pk = String(pkField || 'ticket_id').trim();
  const esCaseInsensitive = pk.toLowerCase() === 'email';
  const lookupKey = esCaseInsensitive ? idStr.toLowerCase() : idStr;

  const coincideId = (obj) => {
    if (!obj) return false;
    const rawVal = String(obj[pk] || '').trim();
    return esCaseInsensitive ? (rawVal.toLowerCase() === lookupKey) : (rawVal === idStr);
  };

  const buildObj = (filaNum) => {
    const sh = sh_(n);
    if (filaNum < 2 || filaNum > sh.getLastRow()) return null;
    const headers = obtenerHeadersHoja_(n);
    if (!headers.length) return null;
    const vals = sh.getRange(filaNum, 1, 1, headers.length).getValues()[0];
    const obj = { _row: filaNum };
    for (let j = 0; j < headers.length; j++) {
      const rawH = String(headers[j] == null ? '' : headers[j]).trim();
      if (!rawH) continue;
      obj[rawH] = vals[j];
      const normH = rawH.toLowerCase();
      if (normH !== rawH) obj[normH] = vals[j];
      const mapped = nuevaCol_(rawH);
      if (mapped && mapped !== rawH && mapped !== normH) obj[mapped] = vals[j];
    }
    return obj;
  };

  let idx = obtenerIndiceFilasO1_(n, pk, false);
  let rowNum = idx[idStr] || (esCaseInsensitive ? idx[lookupKey] : undefined);
  if (rowNum) {
    const obj = buildObj(rowNum);
    if (coincideId(obj)) return obj;
  }
  // Re-indexar una sola vez si hubo desfase o miss por inserción reciente en otro worker
  invalidarIndiceO1_(n);
  idx = obtenerIndiceFilasO1_(n, pk, true);
  rowNum = idx[idStr] || (esCaseInsensitive ? idx[lookupKey] : undefined);
  if (rowNum) {
    const objRetry = buildObj(rowNum);
    if (coincideId(objRetry)) return objRetry;
  }
  return null;
}

function tableCachedO1_(n, ttlSegundos) {
  if (_memRowsCache_[n]) return _memRowsCache_[n];
  const ttl = Number(ttlSegundos || 180);
  let verAntes = '';
  let cacheRef = null;
  try {
    cacheRef = CacheService.getScriptCache();
    if (cacheRef) {
      verAntes = String(cacheRef.get('version_estado') || '');
      const metaRaw = cacheRef.get('tbl_o1_' + n + '_meta');
      if (metaRaw) {
        const meta = JSON.parse(metaRaw);
        const keys = [];
        for (let i = 0; i < (meta.chunks || 0); i++) keys.push('tbl_o1_' + n + '_' + i);
        const parts = keys.length ? cacheRef.getAll(keys) : {};
        let full = '';
        let ok = keys.length > 0;
        for (let i = 0; i < keys.length; i++) {
          if (!parts[keys[i]]) { ok = false; break; }
          full += parts[keys[i]];
        }
        if (ok && full) {
          const rawJson = meta.gz ? descomprimirCacheStr_(full, true) : full;
          if (rawJson) {
            const parsed = JSON.parse(rawJson);
            if (Array.isArray(parsed)) {
              _memRowsCache_[n] = parsed;
              return parsed;
            }
          }
        }
      }
    }
  } catch (_) {}

  const lista = rows_(n);
  // Normalizar objetos Date en zona America/Bogota de forma consistente en hit y miss
  const listaNormalizada = Array.isArray(lista) && lista.length > 0 ? serializarParaCliente_(lista) : lista;
  if (Array.isArray(listaNormalizada)) {
    _memRowsCache_[n] = listaNormalizada;
  }
  try {
    const c = cacheRef || CacheService.getScriptCache();
    if (c && Array.isArray(listaNormalizada)) {
      const verDespues = String(c.get('version_estado') || '');
      if (verAntes === verDespues) {
        const json = JSON.stringify(listaNormalizada);
        const comp = comprimirCacheStr_(json);
        const payloadStr = comp.data;
        const chunkLen = comp.gz ? 85000 : 60000;
        const chunks = [];
        for (let off = 0; off < payloadStr.length; off += chunkLen) {
          const part = payloadStr.slice(off, off + chunkLen);
          if (bytesUtf8Longitud_(part) < 95000) chunks.push(part);
          else {
            chunks.length = 0;
            break;
          }
        }
        if (chunks.length > 0 && chunks.length <= 45) {
          const batch = { ['tbl_o1_' + n + '_meta']: JSON.stringify({ chunks: chunks.length, gz: comp.gz, ts: Date.now() }) };
          chunks.forEach((ch, idx) => { batch['tbl_o1_' + n + '_' + idx] = ch; });
          c.putAll(batch, ttl);
        }
      }
    }
  } catch (_) {}
  return Array.isArray(listaNormalizada) ? listaNormalizada : lista;
}

function rows_(n) {
  if (_memRowsCache_[n]) return _memRowsCache_[n];
  const sh = sh_(n);
  const lr = sh.getLastRow();
  const lc = sh.getLastColumn();
  if (lr < 1 || lc < 1) {
    _memRowsCache_[n] = [];
    return [];
  }
  const hdrRow = sh.getRange(1, 1, 1, lc).getValues()[0] || [];
  let lcReal = hdrRow.length;
  while (lcReal > 0 && !String(hdrRow[lcReal - 1] || '').trim()) lcReal--;
  if (lcReal < 1) {
    _memRowsCache_[n] = [];
    return [];
  }
  const headersRaw = hdrRow.slice(0, lcReal);
  _memHeadersCache_[n] = headersRaw;
  if (lr < 2) {
    _memRowsCache_[n] = [];
    return [];
  }
  const v = [headersRaw].concat(sh.getRange(2, 1, lr - 1, lcReal).getValues());
  const colsMeta = headersRaw.map(h => {
    const rawH = String(h || '').trim();
    const normH = rawH.toLowerCase();
    const mapped = nuevaCol_(rawH);
    return {
      rawH: rawH,
      normH: normH !== rawH ? normH : '',
      mapped: (mapped && mapped !== rawH && mapped !== normH) ? mapped : ''
    };
  });
  const res = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    let tieneDato = false;
    for (let j = 0; j < r.length; j++) {
      if (r[j] !== '') { tieneDato = true; break; }
    }
    if (!tieneDato) continue;
    const o = { _row: i + 1 };
    for (let j = 0; j < colsMeta.length; j++) {
      const m = colsMeta[j];
      if (!m.rawH) continue;
      const val = r[j];
      o[m.rawH] = val;
      if (m.normH) o[m.normH] = val;
      if (m.mapped) o[m.mapped] = val;
    }
    res.push(o);
  }
  _memRowsCache_[n] = res;
  return res;
}

function sanitizarCeldaSheet_(val) {
  if (typeof val !== 'string' || !val) return val;
  if (/^[\t\r\n]*[=+\-@]/.test(val)) {
    if (/^-?\d+(?:\.\d+)?$/.test(val.trim())) return val;
    return "'" + val;
  }
  return val;
}

function append_(n, o) {
  const sh = sh_(n);
  const lastCol = sh.getLastColumn();
  let headers = lastCol < 1 ? [] : obtenerHeadersHoja_(n);
  if (!headers.length && HEADERS[n] && HEADERS[n].length) {
    sh.appendRow(HEADERS[n]);
    try { sh.setFrozenRows(1); } catch (_) {}
    headers = HEADERS[n];
    delete _memHeadersCache_[n];
  }
  if (!headers.length) {
    sh.appendRow((HEADERS[n] || []).map(h => sanitizarCeldaSheet_(o[h] ?? '')));
    limpiarMemRowsCache_(n, false, true);
    invalidarVersionEstado_();
    return;
  }
  const fila = headers.map(h => {
    const rawH = String(h || '').trim();
    const normH = rawH.toLowerCase();
    const mapped = nuevaCol_(rawH);
    let val = '';
    if (o[rawH] !== undefined) val = o[rawH];
    else if (o[normH] !== undefined) val = o[normH];
    else if (mapped && o[mapped] !== undefined) val = o[mapped];
    return sanitizarCeldaSheet_(val);
  });
  sh.appendRow(fila);
  limpiarMemRowsCache_(n, false, true);
  invalidarVersionEstado_();
}

function appendLote_(n, listaObjetos) {
  if (!Array.isArray(listaObjetos) || !listaObjetos.length) return;
  if (listaObjetos.length === 1) {
    append_(n, listaObjetos[0]);
    return;
  }
  const sh = sh_(n);
  const lastCol = sh.getLastColumn();
  let headers = lastCol < 1 ? [] : obtenerHeadersHoja_(n);
  if (!headers.length && HEADERS[n] && HEADERS[n].length) {
    sh.appendRow(HEADERS[n]);
    try { sh.setFrozenRows(1); } catch (_) {}
    headers = HEADERS[n];
    delete _memHeadersCache_[n];
  }
  if (!headers || !headers.length) return;
  const colsMeta = headers.map(h => {
    const rawH = String(h || '').trim();
    const normH = rawH.toLowerCase();
    const mapped = nuevaCol_(rawH);
    return { rawH: rawH, normH: normH, mapped: mapped };
  });
  const filas = listaObjetos.map(o => colsMeta.map(m => {
    let val = '';
    if (o[m.rawH] !== undefined) val = o[m.rawH];
    else if (o[m.normH] !== undefined) val = o[m.normH];
    else if (m.mapped && o[m.mapped] !== undefined) val = o[m.mapped];
    return sanitizarCeldaSheet_(val);
  }));
  sh.getRange(sh.getLastRow() + 1, 1, filas.length, headers.length).setValues(filas);
  limpiarMemRowsCache_(n, false, true);
  invalidarVersionEstado_();
}

function update_(n, row, o) {
  const sh = sh_(n);
  const headers = obtenerHeadersHoja_(n);
  const ultCol = (headers && headers.length) ? headers.length : sh.getLastColumn();
  if (ultCol < 1 || !headers || !headers.length) return;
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

  let modificoPk = false;
  const pkDef = (typeof ENTIDADES_ADMIN !== 'undefined' && ENTIDADES_ADMIN[n] && ENTIDADES_ADMIN[n].clave) || (n === 'Tickets' ? 'ticket_id' : '');
  Object.keys(o).forEach(k => {
    if (o[k] === undefined) return;
    const colIdx = mapaCol[k] !== undefined ? mapaCol[k] : mapaCol[k.toLowerCase()];
    if (colIdx !== undefined) {
      const valSaneado = sanitizarCeldaSheet_(o[k]);
      const actualVal = filaValores[colIdx];
      if (actualVal !== o[k] && actualVal !== valSaneado) {
        filaValores[colIdx] = valSaneado;
        modificado = true;
        if (pkDef && (k === pkDef || k.toLowerCase() === pkDef.toLowerCase())) modificoPk = true;
      }
    }
  });

  if (modificado) {
    // Re-sanitizar TODA la fila antes de setValues() para evitar reactivación de fórmulas (2do orden)
    for (let cIdx = 0; cIdx < filaValores.length; cIdx++) {
      filaValores[cIdx] = sanitizarCeldaSheet_(filaValores[cIdx]);
    }
    filaRango.setValues([filaValores]);
    limpiarMemRowsCache_(n, false, modificoPk);
    invalidarVersionEstado_();
  }
}

let _lockDepth_ = 0;

function conLock_(fn) {
  if (_lockDepth_ > 0) {
    _lockDepth_++;
    try {
      return fn();
    } finally {
      _lockDepth_--;
    }
  }
  const l = LockService.getScriptLock();
  const obtenido = l.tryLock(30000);
  if (!obtenido) {
    throw Error('El sistema se encuentra procesando otra transacción concurrente. Por favor, reintente en unos momentos.');
  }
  _lockDepth_ = 1;
  try {
    return fn();
  } finally {
    _lockDepth_ = 0;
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
      const hdr = obtenerHeadersHoja_(sheet);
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
  const prefNorm = String(prefix || '').trim().toUpperCase();
  const valoresPref = prefNorm
    ? valores.filter(v => String(v == null ? '' : v).trim().toUpperCase().indexOf(prefNorm) === 0)
    : valores;
  const fuenteNums = prefNorm ? valoresPref : valores;
  const n = fuenteNums.map(v => {
    const str = String(v == null ? '' : v).trim();
    const m = str.match(/(\d+)$/);
    return m ? Number(m[1]) : NaN;
  }).filter(x => !Number.isNaN(x));

  let nextNum = 0;
  if (n.length) {
    nextNum = n[0];
    for (let i = 1; i < n.length; i++) {
      if (n[i] > nextNum) nextNum = n[i];
    }
  }
  if (sheet === 'Tickets') {
    try {
      const props = PropertiesService.getScriptProperties();
      const propKey = 'SEQ_MAX_' + sheet + '_' + String(prefix || '').trim();
      const maxPrev = Number(props.getProperty(propKey) || 0);
      if (Number.isFinite(maxPrev) && maxPrev > nextNum) nextNum = maxPrev;
      nextNum = nextNum + 1;
      props.setProperty(propKey, String(nextNum));
    } catch (_) {
      nextNum = nextNum + 1;
    }
  } else {
    nextNum = nextNum + 1;
  }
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
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(valor)) {
        const dH = new Date(valor);
        if (!isNaN(dH.getTime())) return Utilities.formatDate(dH, Session.getScriptTimeZone(), 'HH:mm');
      }
      const matchRange = valor.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      if (matchRange) return matchRange[1] + ' - ' + matchRange[2];
      const matchTime = valor.match(/(\d{1,2}:\d{2})/);
      return matchTime ? matchTime[1] : '';
    }
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(valor)) {
      const dIso = new Date(valor);
      if (!isNaN(dIso.getTime())) {
        if (dIso.getFullYear() <= 1900) {
          return Utilities.formatDate(dIso, Session.getScriptTimeZone(), 'HH:mm');
        }
        return Utilities.formatDate(dIso, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
      }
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
  const tipo = String(tipoEntidad || '').toUpperCase();
  if (tipo === 'INTERNO') return 'LABOR INTERNA';
  if (!entidadObj) return '';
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

// ============================================================
// 5. COMPATIBILIDAD LIGERA DE MIGRACIONES & MANTENIMIENTO RUNTIME
// ============================================================
// Las migraciones históricas one-off (>1,100L) viven aisladas en:
// tools/migraciones/Migraciones_Historicas.gs

let _poblacionFrecCheckedMem = false;

function asegurarPoblacionFrecuenciasUnaVez_() {
  if (_poblacionFrecCheckedMem) return { ok: true, ya_ejecutado: true };
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('poblacion_excel_v81_completada') === 'SI') {
      _poblacionFrecCheckedMem = true;
      return { ok: true, ya_ejecutado: true };
    }
    const sh = ss_().getSheetByName('Frecuencias_Nodos');
    if (sh && sh.getLastRow() > 1) {
      props.setProperty('poblacion_excel_v81_completada', 'SI');
      _poblacionFrecCheckedMem = true;
      return { ok: true, ya_ejecutado: true };
    }
  } catch (_) {}
  return { ok: true, ya_ejecutado: true };
}

function poblarHojaFrecuenciasDesdeExcelOriginal() {
  permitir_(['ADMIN']);
  const sh = ss_().getSheetByName('Frecuencias_Nodos');
  const total = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
  return {
    ok: true,
    total_enlaces: total,
    mensaje: 'Tabla Frecuencias_Nodos verificada (' + total + ' enlaces). Seed histórico archivado en tools/migraciones/Migraciones_Historicas.gs.'
  };
}

function exigirAdminSetupInicial_() {
  const shUsr = ss_().getSheetByName('Usuarios');
  if (shUsr && shUsr.getLastRow() > 1) {
    permitir_(['ADMIN']);
  }
}

function actualizarBaseDeDatos() {
  exigirAdminSetupInicial_();
  return actualizarBaseDeDatosInterno_();
}

function actualizarBaseDeDatosInterno_() {
  return conLock_(() => {
    const ss = ss_();
    const hojasCreadas = [];
    const columnasAgregadas = {};
    Object.keys(HEADERS).forEach(nombreHoja => {
      const colsCanon = HEADERS[nombreHoja] || [];
      let sh = ss.getSheetByName(nombreHoja);
      if (!sh) {
        sh = ss.insertSheet(nombreHoja);
        sh.appendRow(colsCanon);
        try { sh.setFrozenRows(1); } catch (_) {}
        hojasCreadas.push(nombreHoja);
        return;
      }
      const lastCol = sh.getLastColumn();
      const fila1 = lastCol > 0 ? sh.getRange(1, 1, 1, lastCol).getValues()[0] : [];
      const actuales = fila1.map(h => String(h || '').trim().toLowerCase());
      const faltantes = colsCanon.filter(c => !actuales.includes(String(c || '').trim().toLowerCase()));
      if (faltantes.length) {
        const totalNecesario = lastCol + faltantes.length;
        if (sh.getMaxColumns() < totalNecesario) {
          sh.insertColumnsAfter(sh.getMaxColumns(), totalNecesario - sh.getMaxColumns());
        }
        sh.getRange(1, lastCol + 1, 1, faltantes.length).setValues([faltantes]);
        columnasAgregadas[nombreHoja] = faltantes;
      }
    });
    limpiarMemRowsCache_(null, true, true);
    invalidarVersionEstado_();
    return { ok: true, migraciones: 'runtime_ligero', hojasCreadas, columnasAgregadas };
  });
}

const HOJAS_RESET_TICKETS_ = [
  'Tickets', 'Asignaciones', 'Liquidacion_Puntos', 'Registro_Cambios', 'Auditoria',
  'Notificaciones_Log', 'Tickets_Historico', 'Asignaciones_Historico', 'Registro_Cambios_Historico'
];

function reiniciarHistorialTicketsCeroApi(confirmacion) {
  const u = permitir_(['ADMIN']);
  if (u && u.rolReal && u.rolReal !== 'ADMIN') {
    throw Error('Solo un Administrador real puede ejecutar el reinicio.');
  }
  if (String(confirmacion || '').trim().toUpperCase() !== 'REINICIAR') {
    throw Error('Confirmación inválida. Debe escribir exactamente REINICIAR.');
  }
  return conLock_(() => {
    const tz = Session.getScriptTimeZone() || 'America/Bogota';
    const ts = Utilities.formatDate(new Date(), tz, 'yyyyMMdd_HHmmss');
    const copia = DriveApp.getFileById(SPREADSHEET_ID).makeCopy('BACKUP_PRE_RESET_TICKETS_' + ts);
    const ss = ss_();
    let totalFilasEliminadas = 0;
    const detalleHojas = [];
    HOJAS_RESET_TICKETS_.forEach(nombreHoja => {
      const sh = ss.getSheetByName(nombreHoja);
      if (!sh) return;
      const lastRow = sh.getLastRow();
      if (lastRow > 1) {
        const filas = lastRow - 1;
        const cols = Math.max(sh.getLastColumn(), 1);
        sh.getRange(2, 1, filas, cols).clearContent();
        if (lastRow > 2) { try { sh.deleteRows(3, lastRow - 2); } catch (_) {} }
        totalFilasEliminadas += filas;
        detalleHojas.push({ hoja: nombreHoja, filasEliminadas: filas });
      }
    });
    try {
      const props = PropertiesService.getScriptProperties();
      props.deleteProperty('SEQ_MAX_Tickets_OR-');
      props.deleteProperty('SEQ_MAX_Tickets_INT-');
    } catch (_) {}
    SpreadsheetApp.flush();
    limpiarMemRowsCache_(null, true, true);
    if (typeof invalidarCacheProgramacion_ === 'function') invalidarCacheProgramacion_();
    if (typeof invalidarPuntajesTecnicos_ === 'function') invalidarPuntajesTecnicos_();
    if (typeof invalidarVersionBonificaciones_ === 'function') invalidarVersionBonificaciones_(true);
    try {
      if (typeof audit_ === 'function') {
        audit_(u, 'Sistema', 'REINICIO_CERO', 'REINICIO_HISTORIAL', 'total_filas', String(totalFilasEliminadas), '0', 'Respaldo: ' + copia.getId());
      }
    } catch (_) {}
    invalidarVersionEstado_();
    return {
      ok: true,
      backupId: copia.getId(),
      backupUrl: copia.getUrl(),
      totalFilasEliminadas,
      detalleHojas,
      fecha: new Date().toISOString()
    };
  });
}

/**
 * Diagnóstico de salud estructural de todas las hojas de la BD (solo ADMIN).
 * Reporta dimensiones reales vs máximas, filtros nativos activos, fórmulas y columnas faltantes frente a HEADERS.
 */
function diagnosticarSaludBD_() {
  permitir_(['ADMIN']);
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const hojas = ss.getSheets() || [];
  const reporte = [];

  for (let i = 0; i < hojas.length; i++) {
    const sh = hojas[i];
    const nombre = sh.getName();
    const lastRow = sh.getLastRow();
    const maxRows = typeof sh.getMaxRows === 'function' ? sh.getMaxRows() : lastRow;
    const lastCol = sh.getLastColumn();
    const maxCols = typeof sh.getMaxColumns === 'function' ? sh.getMaxColumns() : lastCol;
    const tieneFiltro = typeof sh.getFilter === 'function' ? (sh.getFilter() !== null) : false;

    let formulas = 0;
    if (lastRow >= 2 && lastCol >= 1 && typeof sh.getRange === 'function') {
      try {
        const rng = sh.getRange(2, 1, lastRow - 1, lastCol);
        if (rng && typeof rng.getFormulas === 'function') {
          const fMat = rng.getFormulas();
          for (let r = 0; r < fMat.length; r++) {
            const fila = fMat[r];
            for (let c = 0; c < fila.length; c++) {
              if (fila[c]) formulas++;
            }
          }
        }
      } catch (_) {}
    }

    let columnasFaltantes = [];
    const esperadas = HEADERS[nombre];
    if (Array.isArray(esperadas) && esperadas.length > 0) {
      let actuales = [];
      if (lastRow >= 1 && lastCol >= 1) {
        actuales = (sh.getRange(1, 1, 1, lastCol).getValues()[0] || [])
          .map(h => String(h || '').trim().toLowerCase());
      }
      const setActuales = new Set(actuales);
      columnasFaltantes = esperadas.filter(col => {
        const cLow = String(col || '').trim().toLowerCase();
        return cLow && !setActuales.has(cLow);
      });
    }

    reporte.push({
      hoja: nombre,
      lastRow,
      maxRows,
      filasVaciasSobrantes: Math.max(0, maxRows - lastRow),
      lastCol,
      maxCols,
      tieneFiltro,
      formulas,
      columnasFaltantes
    });
  }

  return {
    ok: true,
    fecha: new Date().toISOString(),
    totalHojas: reporte.length,
    hojas: reporte
  };
}

/**
 * Compacta filas vacías sobrantes (+50 de margen sobre lastRow) y remueve filtros nativos
 * en hojas transaccionales bajo candado atómico conLock_() (solo ADMIN).
 */
function compactarHojasBD_() {
  const u = permitir_(['ADMIN']);
  const HOJAS_TRANSACCIONALES_ = new Set([
    'Tickets', 'Asignaciones', 'Registro_Cambios', 'Notificaciones_Log',
    'Liquidacion_Puntos', 'Control_Kilometraje', 'Control_Combustible',
    'Sesiones_Activas', 'Frecuencias_Nodos'
  ]);
  const MARGEN_FILAS_ = 50;

  return conLock_(() => {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const hojas = ss.getSheets() || [];
    let filasEliminadas = 0;
    let filtrosEliminados = 0;
    const detalle = [];

    for (let i = 0; i < hojas.length; i++) {
      const sh = hojas[i];
      const nombre = sh.getName();
      let filtroRemovido = false;
      if (HOJAS_TRANSACCIONALES_.has(nombre) && typeof sh.getFilter === 'function') {
        const flt = sh.getFilter();
        if (flt && typeof flt.remove === 'function') {
          flt.remove();
          filtroRemovido = true;
          filtrosEliminados++;
        }
      }

      const lastRow = sh.getLastRow();
      const maxRows = typeof sh.getMaxRows === 'function' ? sh.getMaxRows() : lastRow;
      const objetivoMax = Math.max(lastRow + MARGEN_FILAS_, MARGEN_FILAS_ + 2);
      let eliminadasHoja = 0;
      if (maxRows > objetivoMax && typeof sh.deleteRows === 'function') {
        const sobrantes = maxRows - objetivoMax;
        sh.deleteRows(objetivoMax + 1, sobrantes);
        eliminadasHoja = sobrantes;
        filasEliminadas += sobrantes;
      }

      if (filtroRemovido || eliminadasHoja > 0) {
        detalle.push({ hoja: nombre, filasEliminadas: eliminadasHoja, filtroRemovido });
      }
    }

    SpreadsheetApp.flush();
    limpiarMemRowsCache_(null, true, false);
    try {
      if (typeof audit_ === 'function') {
        audit_(u, 'Sistema', 'COMPACTAR_BD', 'MANTENIMIENTO', 'filas_eliminadas', '0', String(filasEliminadas), 'filtros=' + filtrosEliminados);
      }
    } catch (_) {}

    return {
      ok: true,
      fecha: new Date().toISOString(),
      hojasRevisadas: hojas.length,
      filasEliminadas,
      filtrosEliminados,
      detalle
    };
  }, 30000);
}



