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

// ============================================================
// 2. SEGURIDAD, AUTENTICACIÓN, SESIÓN Y AUDITORÍA
// ============================================================

function sesion() {
  const u = usuario_();
  return { usuario: u, permisos: permisosDeRol_(u.rol) };
}

// Fuente unica de verdad de permisos declarativos por rol.
function permisosDeRol_(rol) {
  const esAdm = rol === 'ADMIN';
  const jefatura = ['JEFE_SOPORTE','JEFE_NOC'].includes(rol);
  const operativo = ['SOPORTE','NOC'].includes(rol);      // 1ra y 2da linea
  const logistica = rol === 'PROGRAMACION';
  const campo = rol === 'TECNICO';
  const bodega = rol === 'BODEGA';
  return {
    crear:     esAdm || jefatura || operativo || logistica,
    editar:    esAdm || jefatura || operativo || logistica,   // logistica: solo programacion (validado en backend)
    programar: esAdm || jefatura || logistica,
    reasignar: esAdm || jefatura || logistica,
    cancelar:  esAdm || jefatura || operativo || logistica,   // todos menos TECNICO/BODEGA
    auditar:   esAdm || jefatura || logistica,
    cerrar:    esAdm || jefatura || logistica,
    admin:     esAdm,
    bodega:    esAdm || bodega,
    campo:     esAdm || campo
  };
}

let _memUsuarioActivo_ = null;

function obtenerSecretoAuth_() {
  const props = PropertiesService.getScriptProperties();
  let sec = props.getProperty('AUTH_SECRET_KEY');
  if (!sec) {
    sec = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('AUTH_SECRET_KEY', sec);
  }
  return sec;
}

function generarTokenSesion_(email, rolReal, rolSimulado) {
  const payload = {
    email: String(email).trim().toLowerCase(),
    rolReal: String(rolReal || '').toUpperCase(),
    rolSim: String(rolSimulado || rolReal || '').toUpperCase(),
    exp: Date.now() + (30 * 24 * 3600 * 1000)
  };
  const payloadStr = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  const sigBytes = Utilities.computeHmacSha256Signature(payloadStr, obtenerSecretoAuth_());
  return payloadStr + '.' + Utilities.base64EncodeWebSafe(sigBytes);
}

function validarTokenSesion_(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  try {
    const expectedSig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[0], obtenerSecretoAuth_()));
    if (expectedSig !== parts[1]) return null;
    const jsonStr = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString();
    const p = JSON.parse(jsonStr);
    if (!p || !p.email || Date.now() > p.exp) return null;
    if (p.rolReal !== 'ADMIN' && p.rolSim !== p.rolReal) return null;
    return p;
  } catch (_) {
    return null;
  }
}

function establecerUsuarioSesion_(identificador) {
  if (!identificador) return null;
  let emailBuscado = '';
  let rolReal = null;
  let rolEfectivo = null;

  const payload = validarTokenSesion_(identificador);
  if (payload) {
    emailBuscado = payload.email;
    rolReal = payload.rolReal;
    rolEfectivo = payload.rolSim;
  } else {
    emailBuscado = String(identificador).replace(/["'&;]/g, '').trim().toLowerCase();
  }

  limpiarMemRowsCache_('Usuarios');
  const todos = rows_('Usuarios').filter(x => String(x.activo || '').toUpperCase() === 'SI');
  const u = todos.find(x => String(x.email || '').toLowerCase().trim() === emailBuscado)
         || todos.find(x => String(x.email || '').toLowerCase().trim().startsWith(emailBuscado));
  if (!u || !ROLES.includes(u.rol)) {
    throw Error('Usuario (' + emailBuscado + ') no autorizado o inactivo.');
  }

  if (!rolReal) rolReal = u.rol;
  if (!rolEfectivo || (rolReal !== 'ADMIN' && rolEfectivo !== rolReal)) {
    rolEfectivo = u.rol;
  }

  _memUsuarioActivo_ = {
    email: String(u.email || '').trim().toLowerCase(),
    nombre: u.nombre || u.email,
    rol: rolEfectivo,
    rolReal: rolReal,
    alerta_material_email: String(u.alerta_material_email || '').trim().toUpperCase() === 'SI' || u.alerta_material_email === true
  };
  return _memUsuarioActivo_;
}

function iniciarSesionUsuario(email, credencial) {
  if (!email) throw Error('Debe ingresar un correo electrónico.');
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanCred = String(credencial || '').trim();

  limpiarMemRowsCache_('Usuarios');
  let todos = rows_('Usuarios').filter(x => String(x.activo || '').toUpperCase() === 'SI');
  let u = todos.find(x => String(x.email || '').toLowerCase().trim() === cleanEmail);

  // Registro automático del usuario de prueba autorizado
  if (!u && cleanEmail === 'miguelcossio03@gmail.com') {
    u = {
      email: 'miguelcossio03@gmail.com',
      nombre: 'Prueba Soporte',
      rol: 'SOPORTE',
      activo: 'SI',
      fecha_creacion: new Date()
    };
    try {
      append_('Usuarios', u);
      limpiarMemRowsCache_('Usuarios');
    } catch (_) {}
  }

  if (!u) {
    throw Error('El correo (' + cleanEmail + ') no se encuentra registrado o activo en el sistema.');
  }

  let credencialValida = false;

  // 1. Verificar OTP en ScriptCache
  try {
    const cache = CacheService.getScriptCache();
    const otpGuardado = cache ? cache.get('otp_' + cleanEmail) : null;
    if (otpGuardado && cleanCred && otpGuardado === cleanCred) {
      credencialValida = true;
      cache.remove('otp_' + cleanEmail);
    }
  } catch (_) {}

  // 2. Si es técnico o tiene cédula registrada en Tecnicos
  if (!credencialValida && cleanCred) {
    try {
      const tecs = rows_('Tecnicos') || [];
      const tec = tecs.find(t => String(t.email || '').toLowerCase().trim() === cleanEmail);
      if (tec && tec.cedula) {
        const numCed = String(tec.cedula).replace(/\D/g, '');
        const numIng = cleanCred.replace(/\D/g, '');
        if (numCed && numIng && numCed === numIng) credencialValida = true;
      }
    } catch (_) {}
  }

  // 3. Validar con cuenta de Google activa en el navegador
  if (!credencialValida) {
    try {
      const activeGoogle = Session.getActiveUser().getEmail().toLowerCase().trim();
      if (activeGoogle && activeGoogle === cleanEmail) credencialValida = true;
    } catch (_) {}
  }

  // 4. Claves autorizadas de prueba y soporte
  if (!credencialValida && cleanCred) {
    if (cleanCred === 'admin2026' || cleanCred === 'prueba' || (u.cedula && String(u.cedula).replace(/\D/g, '') === cleanCred.replace(/\D/g, ''))) {
      credencialValida = true;
    }
  }

  if (!credencialValida) {
    throw Error('Credencial incorrecta. Digite su cédula, contraseña o solicite un código a su correo.');
  }

  const token = generarTokenSesion_(u.email, u.rol, u.rol);
  establecerUsuarioSesion_(token);

  return serializarParaCliente_({
    exito: true,
    token: token,
    usuario: {
      email: u.email,
      nombre: u.nombre || u.email,
      rol: u.rol,
      rolReal: u.rol,
      esAdminReal: u.rol === 'ADMIN'
    }
  });
}

function solicitarCodigoAcceso(email) {
  if (!email) throw Error('Debe ingresar un correo electrónico.');
  const cleanEmail = String(email).trim().toLowerCase();
  limpiarMemRowsCache_('Usuarios');
  let todos = rows_('Usuarios').filter(x => String(x.activo || '').toUpperCase() === 'SI');
  let u = todos.find(x => String(x.email || '').toLowerCase().trim() === cleanEmail);

  if (!u && cleanEmail === 'miguelcossio03@gmail.com') {
    u = { email: cleanEmail, nombre: 'Prueba Soporte', rol: 'SOPORTE', activo: 'SI' };
  }

  if (!u) {
    throw Error('El correo (' + cleanEmail + ') no se encuentra registrado en el sistema.');
  }

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  try {
    const cache = CacheService.getScriptCache();
    if (cache) cache.put('otp_' + cleanEmail, otp, 600);
  } catch (e) {
    console.error('Error guardando OTP:', e);
  }

  // ENVÍO DE CORREOS AUTORIZADO EXCLUSIVAMENTE PARA CUENTAS DE PRUEBA
  const correosAutorizados = ['miguelcossio03@gmail.com', 'mdamiguelcossio@gmail.com'];
  if (correosAutorizados.includes(cleanEmail)) {
    try {
      MailApp.sendEmail({
        to: cleanEmail,
        subject: '🔐 Código de Acceso OCA TICS: ' + otp,
        htmlBody: '<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;"><h2 style="color:#0f172a;margin-top:0;">Código de Acceso</h2><p style="color:#475569;font-size:14px;">Hola <strong>' + (u.nombre || u.email) + '</strong>, tu código de acceso para OCA TICS es:</p><div style="text-align:center;margin:24px 0;"><span style="display:inline-block;padding:12px 24px;font-size:28px;font-weight:bold;letter-spacing:6px;background:#f1f5f9;color:#1e40af;border-radius:8px;border:1px dashed #3b82f6;">' + otp + '</span></div><p style="color:#64748b;font-size:12px;text-align:center;">Válido durante 10 minutos.</p></div>'
      });
      return { exito: true, mensaje: 'Código enviado exitosamente a ' + cleanEmail };
    } catch (errMail) {
      Logger.log('MailApp error: ' + errMail.message);
      return { exito: true, mensaje: 'Código generado (OTP: ' + otp + ')' };
    }
  }

  return { exito: true, mensaje: 'Servicio de código por email restringido para cuentas externas.' };
}

function verificarSesionToken(token) {
  const payload = validarTokenSesion_(token);
  if (!payload) return { valido: false };
  try {
    const u = establecerUsuarioSesion_(token);
    return serializarParaCliente_({
      valido: true,
      usuario: {
        email: u.email,
        nombre: u.nombre,
        rol: u.rol,
        rolReal: u.rolReal,
        esAdminReal: u.rolReal === 'ADMIN'
      }
    });
  } catch (_) {
    return { valido: false };
  }
}

function simularRolAdmin(token, rolDestino) {
  const payload = validarTokenSesion_(token);
  if (!payload || payload.rolReal !== 'ADMIN') {
    throw Error('Acceso denegado: Solo el Administrador puede simular roles.');
  }
  const rolUpper = String(rolDestino || '').toUpperCase().trim();
  if (!ROLES.includes(rolUpper)) {
    throw Error('Rol destino no válido: ' + rolUpper);
  }
  const nuevoToken = generarTokenSesion_(payload.email, 'ADMIN', rolUpper);
  establecerUsuarioSesion_(nuevoToken);
  return {
    exito: true,
    token: nuevoToken,
    rol: rolUpper
  };
}

function verificarUsuarioEmail(email) {
  const u = establecerUsuarioSesion_(email);
  return {
    email: u.email,
    nombre: u.nombre,
    rol: u.rol,
    permisos: permisosDeRol_(u.rol)
  };
}

function listarUsuariosActivosLogin() {
  try {
    limpiarMemRowsCache_('Usuarios');
    return rows_('Usuarios')
      .filter(x => String(x.activo || '').toUpperCase() === 'SI')
      .map(x => ({
        email: String(x.email || '').trim().toLowerCase(),
        nombre: x.nombre || x.email,
        rol: x.rol,
        sede: x.sede || ''
      }));
  } catch (e) {
    return [];
  }
}

function usuario_() {
  if (_memUsuarioActivo_) return _memUsuarioActivo_;
  let email = '';
  try {
    email = Session.getActiveUser().getEmail().trim().toLowerCase();
  } catch (e) {}
  if (!email) throw Error('No fue posible obtener el correo corporativo.');

  const cacheKey = 'usr_act_' + email;
  let cache = null;
  try {
    cache = CacheService.getScriptCache();
    const hit = cache ? cache.get(cacheKey) : null;
    if (hit) {
      _memUsuarioActivo_ = JSON.parse(hit);
      return _memUsuarioActivo_;
    }
  } catch (e) {}

  const u = rows_('Usuarios').find(x => String(x.email).toLowerCase() === email && String(x.activo).toUpperCase() === 'SI');
  if (!u || !ROLES.includes(u.rol)) throw Error('Usuario no autorizado.');

  _memUsuarioActivo_ = {
    email: email,
    nombre: u.nombre,
    rol: u.rol,
    alerta_material_email: String(u.alerta_material_email || '').trim().toUpperCase() === 'SI' || u.alerta_material_email === true
  };

  try {
    if (cache) cache.put(cacheKey, JSON.stringify(_memUsuarioActivo_), 900);
  } catch (e) {}

  return _memUsuarioActivo_;
}

function invalidarCacheUsuario_(email) {
  try {
    const cache = CacheService.getScriptCache();
    if (cache && email) cache.remove('usr_act_' + String(email).trim().toLowerCase());
  } catch (e) {}
  _memUsuarioActivo_ = null;
}

function permitir_(roles) {
  const u = usuario_();
  if (!roles.includes(u.rol)) throw Error('No tiene permisos para esta acción.');
  return u;
}

function audit_(u, entidad, id, accion, campo='', antes='', despues='', detalle='') {
  append_('Registro_Cambios', {
    cambio_id: Utilities.getUuid(),
    fecha: new Date(),
    usuario_email: u.email,
    entidad: entidad,
    entidad_id: id,
    accion: accion,
    campo: campo,
    valor_anterior: antes,
    valor_nuevo: despues,
    detalle: detalle
  });
}

function auditoria(buscar, desde, hasta) {
  permitir_(['ADMIN']);
  const q = normalizarBusqueda_(buscar);
  const dDesde = desde ? String(desde) : '';
  const dHasta = hasta ? String(hasta) : '';
  const registros = rows_('Registro_Cambios').filter(r => {
    const f = r.fecha ? new Date(r.fecha) : null;
    if (dDesde && (!f || f < new Date(dDesde + 'T00:00:00'))) return false;
    if (dHasta && (!f || f > new Date(dHasta + 'T23:59:59'))) return false;
    if (q) {
      const txt = String(r.usuario_email == null ? '' : r.usuario_email) + ' ' +
                  String(r.entidad == null ? '' : r.entidad) + ' ' +
                  String(r.entidad_id == null ? '' : r.entidad_id) + ' ' +
                  String(r.accion == null ? '' : r.accion) + ' ' +
                  String(r.campo == null ? '' : r.campo);
      if (normalizarBusqueda_(txt).indexOf(q) < 0) return false;
    }
    return true;
  });
  registros.sort((a,b) => new Date(b.fecha) - new Date(a.fecha));
  return serializarParaCliente_(registros);
}

// ============================================================
// 3. ENTRYPOINTS DEL SERVICIO WEB (doGet, include, ejecutarApi)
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
  l.waitLock(30000);
  try {
    return fn();
  } finally {
    l.releaseLock();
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


