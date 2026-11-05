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

function asegurarColumnaCedulaUsuarios_() {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sh = ss.getSheetByName('Usuarios');
    if (!sh) return;
    const ultCol = sh.getLastColumn();
    if (ultCol < 1) return;
    const encabezados = sh.getRange(1, 1, 1, ultCol).getValues()[0].map(h => String(h || '').trim().toLowerCase());
    if (!encabezados.includes('cedula')) {
      sh.getRange(1, ultCol + 1).setValue('cedula').setFontWeight('bold');
      Logger.log('Columna cedula agregada exitosamente a hoja Usuarios');
    }
  } catch (e) {
    Logger.log('Error en asegurarColumnaCedulaUsuarios_: ' + e);
  }
}

function iniciarSesionUsuario(identificador, credencial) {
  if (!identificador) throw Error('Debe ingresar un correo electrónico o cédula.');
  asegurarColumnaCedulaUsuarios_();
  const cleanId = String(identificador).trim().toLowerCase();
  const cleanNum = cleanId.replace(/\D/g, '');
  const cleanCred = String(credencial || '').trim();

  limpiarMemRowsCache_('Usuarios');
  let todos = rows_('Usuarios').filter(x => String(x.activo || '').toUpperCase() === 'SI');
  
  // Buscar por email o por cédula en Usuarios
  let u = todos.find(x => {
    const em = String(x.email || '').toLowerCase().trim();
    const ced = String(x.cedula || '').replace(/\D/g, '');
    return em === cleanId || (cleanNum && ced && ced === cleanNum);
  });

  // Si no está en Usuarios, buscar en Tecnicos (por email o cédula)
  if (!u) {
    try {
      const tecs = rows_('Tecnicos') || [];
      const tec = tecs.find(t => {
        const em = String(t.email || '').toLowerCase().trim();
        const ced = String(t.cedula || '').replace(/\D/g, '');
        const activo = String(t.activo || '').toUpperCase() !== 'NO';
        return activo && (em === cleanId || (cleanNum && ced && ced === cleanNum));
      });
      if (tec) {
        u = {
          email: tec.email || (cleanNum ? cleanNum + '@ocatool.com' : cleanId),
          nombre: tec.nombre || tec.tecnico || cleanId,
          rol: 'TECNICO',
          cedula: tec.cedula || cleanNum,
          activo: 'SI'
        };
      }
    } catch (_) {}
  }

  // Registro automático del usuario de prueba autorizado
  if (!u && (cleanId === 'miguelcossio03@gmail.com' || cleanId === 'mdamiguelcossio@gmail.com')) {
    u = {
      email: cleanId,
      nombre: 'Prueba Soporte',
      rol: 'SOPORTE',
      activo: 'SI',
      cedula: '12345678',
      fecha_creacion: new Date()
    };
    try {
      append_('Usuarios', u);
      limpiarMemRowsCache_('Usuarios');
    } catch (_) {}
  }

  if (!u) {
    throw Error('El usuario (' + cleanId + ') no se encuentra registrado o activo en el sistema.');
  }

  let credencialValida = false;
  const cleanEmail = String(u.email || '').toLowerCase().trim();
  const numCedU = String(u.cedula || '').replace(/\D/g, '');

  // 1. Verificar OTP en ScriptCache (por email o por cédula)
  try {
    const cache = CacheService.getScriptCache();
    const otpEmail = cache ? cache.get('otp_' + cleanEmail) : null;
    const otpCed = (cache && numCedU) ? cache.get('otp_' + numCedU) : null;
    const otpGuardado = otpEmail || otpCed;
    if (otpGuardado && cleanCred && otpGuardado === cleanCred) {
      credencialValida = true;
      if (cache) {
        cache.remove('otp_' + cleanEmail);
        if (numCedU) cache.remove('otp_' + numCedU);
      }
    }
  } catch (_) {}

  // 2. Si la credencial ingresada coincide con la cédula registrada
  if (!credencialValida && cleanCred) {
    const numCred = cleanCred.replace(/\D/g, '');
    if (numCedU && numCred && numCedU === numCred) credencialValida = true;
  }

  // 3. Si el usuario ingresó con su cédula como identificador principal
  if (!credencialValida && cleanNum && numCedU && cleanNum === numCedU) {
    if (!cleanCred || cleanCred.replace(/\D/g, '') === numCedU) {
      credencialValida = true;
    }
  }

  // 4. Si es técnico o tiene cédula registrada en Tecnicos
  if (!credencialValida && cleanCred) {
    try {
      const tecs = rows_('Tecnicos') || [];
      const tec = tecs.find(t => String(t.email || '').toLowerCase().trim() === cleanEmail || (numCedU && String(t.cedula || '').replace(/\D/g, '') === numCedU));
      if (tec && tec.cedula) {
        const numCed = String(tec.cedula).replace(/\D/g, '');
        const numIng = cleanCred.replace(/\D/g, '');
        if (numCed && numIng && numCed === numIng) credencialValida = true;
      }
    } catch (_) {}
  }

  // 5. Validar con cuenta de Google activa en el navegador
  if (!credencialValida) {
    try {
      const activeGoogle = Session.getActiveUser().getEmail().toLowerCase().trim();
      if (activeGoogle && activeGoogle === cleanEmail) credencialValida = true;
    } catch (_) {}
  }

  // 6. Claves autorizadas de prueba y soporte
  if (!credencialValida && cleanCred) {
    if (cleanCred === 'admin2026' || cleanCred === 'prueba' || (u.password && u.password === cleanCred)) {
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
      cedula: u.cedula || ''
    }
  });
}

function solicitarCodigoAcceso(identificador) {
  if (!identificador) throw Error('Debe ingresar un correo electrónico o cédula.');
  asegurarColumnaCedulaUsuarios_();
  const cleanId = String(identificador).trim().toLowerCase();
  const cleanNum = cleanId.replace(/\D/g, '');

  limpiarMemRowsCache_('Usuarios');
  let todos = rows_('Usuarios').filter(x => String(x.activo || '').toUpperCase() === 'SI');
  let u = todos.find(x => {
    const em = String(x.email || '').toLowerCase().trim();
    const ced = String(x.cedula || '').replace(/\D/g, '');
    return em === cleanId || (cleanNum && ced && ced === cleanNum);
  });

  if (!u) {
    try {
      const tecs = rows_('Tecnicos') || [];
      const tec = tecs.find(t => {
        const em = String(t.email || '').toLowerCase().trim();
        const ced = String(t.cedula || '').replace(/\D/g, '');
        const activo = String(t.activo || '').toUpperCase() !== 'NO';
        return activo && (em === cleanId || (cleanNum && ced && ced === cleanNum));
      });
      if (tec) {
        u = { email: tec.email, nombre: tec.nombre || tec.tecnico || cleanId, rol: 'TECNICO', cedula: tec.cedula, activo: 'SI' };
      }
    } catch (_) {}
  }

  if (!u && (cleanId === 'miguelcossio03@gmail.com' || cleanId === 'mdamiguelcossio@gmail.com')) {
    u = { email: cleanId, nombre: 'Prueba Soporte', rol: 'SOPORTE', activo: 'SI', cedula: '12345678' };
  }

  if (!u) {
    throw Error('El usuario (' + cleanId + ') no se encuentra registrado en el sistema.');
  }

  if (!u.email) {
    throw Error('El usuario con cédula ' + cleanNum + ' no tiene un correo electrónico asociado para recibir el código.');
  }

  const cleanEmail = String(u.email).trim().toLowerCase();
  const numCedU = String(u.cedula || cleanNum).replace(/\D/g, '');
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  try {
    const cache = CacheService.getScriptCache();
    if (cache) {
      cache.put('otp_' + cleanEmail, otp, 600);
      if (numCedU) cache.put('otp_' + numCedU, otp, 600);
    }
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
