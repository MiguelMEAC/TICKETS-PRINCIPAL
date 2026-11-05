/**
 * Seguridad_Sesion.gs — Módulo de Seguridad, Autenticación, Sesión, Token HMAC y Auditoría.
 * Sistema de Gestión de Tickets · OCA TICS
 */

// ============================================================
// 1. SESIÓN Y PERMISOS DECLARATIVOS POR ROL
// ============================================================

function sesion() {
  const u = usuario_();
  return { usuario: u, permisos: permisosDeRol_(u.rol) };
}

// Fuente única de verdad de permisos declarativos por rol.
function permisosDeRol_(rol) {
  const esAdm = rol === 'ADMIN';
  const jefatura = ['JEFE_SOPORTE','JEFE_NOC'].includes(rol);
  const operativo = ['SOPORTE','NOC'].includes(rol);      // 1ra y 2da línea
  const logistica = rol === 'PROGRAMACION';
  const campo = rol === 'TECNICO';
  const bodega = rol === 'BODEGA';
  return {
    crear:     esAdm || jefatura || operativo || logistica,
    editar:    esAdm || jefatura || operativo || logistica,   // logística: solo programación (validado en backend)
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

// ============================================================
// 2. CRIPTOGRAFÍA, TOKENS HMAC-SHA256 Y GESTIÓN DE SESIÓN
// ============================================================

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

  if (!u) {
    try {
      const tecs = rows_('Tecnicos') || [];
      const tec = tecs.find(t => String(t.email || '').toLowerCase().trim() === cleanEmail && String(t.activo || '').toUpperCase() !== 'NO');
      if (tec) {
        u = { email: cleanEmail, nombre: tec.nombre || tec.tecnico || cleanEmail, rol: 'TECNICO', activo: 'SI' };
      }
    } catch (_) {}
  }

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

  if (!u) {
    try {
      const tecs = rows_('Tecnicos') || [];
      const tec = tecs.find(t => String(t.email || '').toLowerCase().trim() === cleanEmail && String(t.activo || '').toUpperCase() !== 'NO');
      if (tec) {
        u = { email: cleanEmail, nombre: tec.nombre || tec.tecnico || cleanEmail, rol: 'TECNICO', activo: 'SI' };
      }
    } catch (_) {}
  }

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

  const nombreDest = u.nombre || u.email;
  const asunto = '🔐 Código de Acceso OCA TICS: ' + otp;
  const htmlBody = '<div style="font-family:\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.05);">' +
    '<div style="text-align:center;margin-bottom:18px;">' +
      '<span style="font-size:18px;font-weight:900;letter-spacing:1px;color:#FF5E14;">OCA TICS S.A.S.</span>' +
      '<p style="font-size:11px;color:#64748b;margin:2px 0 0 0;">Gestión de Tickets &amp; Operaciones</p>' +
    '</div>' +
    '<h2 style="color:#0f172a;margin-top:0;font-size:16px;">Código de Verificación</h2>' +
    '<p style="color:#475569;font-size:13px;line-height:1.5;">Hola <strong>' + nombreDest + '</strong>, tu código de acceso para ingresar al sistema es:</p>' +
    '<div style="text-align:center;margin:24px 0;">' +
      '<span style="display:inline-block;padding:12px 28px;font-size:28px;font-weight:bold;letter-spacing:6px;background:#fff7ed;color:#FF5E14;border-radius:8px;border:1px dashed #fdba74;">' +
        otp +
      '</span>' +
    '</div>' +
    '<p style="color:#64748b;font-size:12px;text-align:center;margin-bottom:20px;">⏱️ Válido durante <strong>10 minutos</strong>. No compartas este código con nadie.</p>' +
    '<div style="border-top:1px solid #f1f5f9;padding-top:14px;text-align:center;">' +
      '<p style="color:#94a3b8;font-size:11px;margin:0;">Si no solicitaste este acceso, puedes ignorar este mensaje.</p>' +
    '</div>' +
  '</div>';

  try {
    MailApp.sendEmail({
      to: cleanEmail,
      subject: asunto,
      htmlBody: htmlBody
    });
    return { exito: true, mensaje: 'Código enviado exitosamente a ' + cleanEmail };
  } catch (errMail) {
    Logger.log('MailApp error: ' + (errMail && errMail.message ? errMail.message : errMail));
    throw Error('No se pudo enviar el correo a ' + cleanEmail + ': ' + (errMail && errMail.message ? errMail.message : errMail));
  }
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

// ============================================================
// 3. AUDITORÍA Y REGISTRO DE CAMBIOS TRANSACCIONALES
// ============================================================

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
