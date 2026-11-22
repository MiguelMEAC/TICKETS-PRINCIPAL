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
    campo:     esAdm || campo,
    flota:     esAdm || ['SOPORTE', 'JEFE_SOPORTE', 'PROGRAMACION'].includes(rol)
  };
}

let _memUsuarioActivo_ = null;
let _memSecretoAuth_ = null;
let _memUsuariosActivos_ = null;
let _memUsuariosMapO1_ = null;

// ============================================================
// 2. CRIPTOGRAFÍA, TOKENS HMAC-SHA256 Y GESTIÓN DE SESIÓN
// ============================================================

function obtenerSecretoAuth_() {
  if (_memSecretoAuth_) return _memSecretoAuth_;
  let cache = null;
  try {
    cache = CacheService.getScriptCache();
    const hit = cache ? cache.get('auth_sec_v1') : null;
    if (hit) {
      _memSecretoAuth_ = hit;
      return hit;
    }
  } catch (_) {}

  const props = PropertiesService.getScriptProperties();
  let sec = props.getProperty('AUTH_SECRET_KEY');
  if (!sec) {
    sec = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('AUTH_SECRET_KEY', sec);
  }
  _memSecretoAuth_ = sec;
  try {
    if (cache && sec) cache.put('auth_sec_v1', sec, 3600);
  } catch (_) {}
  return sec;
}

function obtenerUsuariosActivosSesion_(forzarLive) {
  if (!forzarLive) {
    if (Array.isArray(_memUsuariosActivos_)) return _memUsuariosActivos_;
    try {
      const cache = CacheService.getScriptCache();
      const hit = cache ? cache.get('usr_activos_v2') : null;
      if (hit) {
        const parsed = JSON.parse(hit);
        if (Array.isArray(parsed)) {
          _memUsuariosActivos_ = parsed;
          return parsed;
        }
      }
    } catch (_) {}
  }

  limpiarMemRowsCache_('Usuarios');
  limpiarMemRowsCache_('Tecnicos');
  const mapa = {};

  // 1. Usuarios administrativos y de soporte registrados en Usuarios
  (rows_('Usuarios') || []).forEach(x => {
    const em = String(x.email || '').trim().toLowerCase();
    const rol = String(x.rol || '').toUpperCase().trim();
    const act = String(x.activo || 'SI').trim().toUpperCase() !== 'NO';
    if (em && act && ROLES.includes(rol)) {
      mapa[em] = {
        _row: x._row,
        email: em,
        nombre: x.nombre || x.email || '',
        rol: rol,
        cedula: String(x.cedula || x.identificacion || x.documento || '').replace(/\D/g, ''),
        password: String(x.password || x.pin || x.clave || '').trim(),
        pin: String(x.pin || x.password || x.clave || '').trim(),
        alerta_material_email: String(x.alerta_material_email || '').trim().toUpperCase() === 'SI' || x.alerta_material_email === true
      };
    }
  });

  // 1.1 Si el usuario en Usuarios no tenía cédula, intentar heredarla de Tecnicos por email
  try {
    (rows_('Tecnicos') || []).forEach(t => {
      const emT = String(t.email || '').trim().toLowerCase();
      const cedT = String(t.cedula || '').replace(/\D/g, '');
      if (emT && cedT && mapa[emT] && !mapa[emT].cedula) {
        mapa[emT].cedula = cedT;
      }
    });
  } catch (_) {}

  // 2. Personal técnico de campo registrado en Tecnicos (fuente de verdad para cuadrillas)
  (rows_('Tecnicos') || []).forEach(t => {
    const ced = String(t.cedula || '').replace(/\D/g, '');
    const emTec = String(t.email || '').trim().toLowerCase();
    const esActivo = String(t.activo || '').trim().toUpperCase() !== 'NO';

    if (esActivo) {
      const emailClave = emTec || (ced ? ced + '@ocatool.com' : '');
      if (emailClave) {
        const prev = mapa[emailClave];
        if (!prev || prev.rol === 'TECNICO') {
          mapa[emailClave] = {
            email: emailClave,
            nombre: t.nombre || t.tecnico || emailClave,
            rol: 'TECNICO',
            cedula: ced,
            tecnico_id: String(t.tecnico_id || '').trim(),
            alerta_material_email: false
          };
        }
      }
      if (ced && emTec && emTec !== (ced + '@ocatool.com')) {
        mapa[ced + '@ocatool.com'] = {
          email: ced + '@ocatool.com',
          emailReal: emTec,
          nombre: t.nombre || t.tecnico || emTec,
          rol: 'TECNICO',
          cedula: ced,
          tecnico_id: String(t.tecnico_id || '').trim(),
          alerta_material_email: false
        };
      }
    } else {
      if (emTec) delete mapa[emTec];
      if (ced) delete mapa[ced + '@ocatool.com'];
    }
  });

  const lista = Object.values(mapa);
  _memUsuariosActivos_ = lista;
  construirIndiceUsuariosO1_(lista);
  try {
    const cache = CacheService.getScriptCache();
    const json = JSON.stringify(lista);
    if (cache && json.length < 95000) cache.put('usr_activos_v2', json, 600);
  } catch (_) {}
  return lista;
}

function construirIndiceUsuariosO1_(lista) {
  const byEmail = {};
  const byCedula = {};
  if (Array.isArray(lista)) {
    for (let i = 0; i < lista.length; i++) {
      const u = lista[i];
      if (!u || !u.email) continue;
      const em = String(u.email).trim().toLowerCase();
      if (!byEmail[em]) byEmail[em] = u;
      if (u.emailReal) {
        const er = String(u.emailReal).trim().toLowerCase();
        if (er && !byEmail[er]) byEmail[er] = u;
      }
      const ced = String(u.cedula || '').replace(/\D/g, '');
      if (ced && !byCedula[ced]) byCedula[ced] = u;
    }
  }
  _memUsuariosMapO1_ = { byEmail, byCedula, lista };
  return _memUsuariosMapO1_;
}

function buscarUsuarioEnListaSesion_(lista, emailBuscado) {
  if (!Array.isArray(lista) || !emailBuscado) return null;
  const clean = String(emailBuscado).trim().toLowerCase();
  const cleanNum = clean.replace(/\D/g, '');
  if (!_memUsuariosMapO1_ || _memUsuariosMapO1_.lista !== lista) {
    construirIndiceUsuariosO1_(lista);
  }
  if (_memUsuariosMapO1_.byEmail[clean]) return _memUsuariosMapO1_.byEmail[clean];
  if (cleanNum && _memUsuariosMapO1_.byCedula[cleanNum]) return _memUsuariosMapO1_.byCedula[cleanNum];
  for (let i = 0; i < lista.length; i++) {
    if (lista[i] && lista[i].email && lista[i].email.startsWith(clean)) return lista[i];
  }
  return null;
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

function precargarCacheSesion_() {
  if (_memSecretoAuth_) return;
  try {
    const cache = CacheService.getScriptCache();
    if (!cache) return;
    const sec = cache.get('auth_sec_v1');
    if (sec && !_memSecretoAuth_) {
      _memSecretoAuth_ = sec;
    }
  } catch (_) {}
}

function establecerUsuarioSesion_(identificador) {
  if (!identificador) {
    _memUsuarioActivo_ = null;
    throw Error('Sesión no iniciada o token ausente.');
  }
  precargarCacheSesion_();

  const payload = validarTokenSesion_(identificador);
  if (!payload || !payload.email) {
    _memUsuarioActivo_ = null;
    throw Error('Sesión inválida o expirada. Por favor inicie sesión nuevamente.');
  }

  const emailBuscado = String(payload.email).trim().toLowerCase();
  let rolReal = payload.rolReal;
  let rolEfectivo = payload.rolSim;

  // VALIDACIÓN EN MEMORIA / CACHÉ: evitar lecturas repetidas a Google Sheets en cada llamada API
  const todos = obtenerUsuariosActivosSesion_(false);
  const u = buscarUsuarioEnListaSesion_(todos, emailBuscado);
  if (!u || !ROLES.includes(u.rol)) {
    _memUsuarioActivo_ = null;
    throw Error('Usuario (' + emailBuscado + ') no autorizado o inactivo.');
  }

  if (!rolReal) rolReal = u.rol;
  if (!rolEfectivo || (rolReal !== 'ADMIN' && rolEfectivo !== rolReal)) {
    rolEfectivo = u.rol;
  }

  _memUsuarioActivo_ = {
    email: u.email,
    nombre: u.nombre || u.email,
    rol: rolEfectivo,
    rolReal: rolReal,
    cedula: u.cedula || '',
    tecnico_id: u.tecnico_id || '',
    alerta_material_email: !!u.alerta_material_email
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
    const encabezados = obtenerHeadersHoja_('Usuarios').map(h => String(h || '').trim().toLowerCase());
    if (!encabezados.includes('cedula')) {
      sh.getRange(1, ultCol + 1).setValue('cedula').setFontWeight('bold');
      limpiarMemRowsCache_('Usuarios', true);
      Logger.log('Columna cedula agregada exitosamente a hoja Usuarios');
    }
  } catch (e) {
    Logger.log('Error en asegurarColumnaCedulaUsuarios_: ' + e);
  }
}

function iniciarSesionUsuario(identificador, credencial) {
  if (!identificador) throw Error('Debe ingresar un correo electrónico o cédula.');
  const cleanId = String(identificador).trim().toLowerCase();
  const cleanNum = cleanId.replace(/\D/g, '');
  const cleanCred = String(credencial || '').trim();

  // 0. Buscar primero en memoria/caché para evitar leer hojas completas en cada login
  let todos = obtenerUsuariosActivosSesion_(false);
  let u = buscarUsuarioEnListaSesion_(todos, cleanId);
  if (!u) {
    try {
      const tecsTodos = tableCachedO1_('Tecnicos', 300) || [];
      const tecInactivo = tecsTodos.find(t => {
        const em = String(t.email || '').toLowerCase().trim();
        const ced = String(t.cedula || '').replace(/\D/g, '');
        const inactivo = String(t.activo || '').toUpperCase() === 'NO';
        return inactivo && (em === cleanId || (cleanNum && ced && ced === cleanNum));
      });
      if (tecInactivo) {
        throw Error('El usuario técnico (' + (tecInactivo.nombre || cleanId) + ') se encuentra inactivo en el sistema.');
      }
    } catch (errInac) {
      if (errInac.message && errInac.message.includes('inactivo')) throw errInac;
    }
    todos = obtenerUsuariosActivosSesion_(true);
    u = buscarUsuarioEnListaSesion_(todos, cleanId);
  }

  if (!u) {
    throw Error('El usuario (' + cleanId + ') no se encuentra registrado o activo en el sistema.');
  }

  let credencialValida = false;
  const cleanEmail = String(u.email || '').toLowerCase().trim();
  let numCedU = String(u.cedula || '').replace(/\D/g, '');
  if (!numCedU) {
    try {
      const tecs = tableCachedO1_('Tecnicos', 300) || [];
      const tec = tecs.find(t => String(t.email || '').toLowerCase().trim() === cleanEmail);
      if (tec && tec.cedula) {
        numCedU = String(tec.cedula).replace(/\D/g, '');
        u.cedula = numCedU;
      }
    } catch (_) {}
  }
  const cleanNumCred = cleanCred.replace(/\D/g, '');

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

  // 2. Acceso por Cédula registrada (Válido para TODOS los usuarios con cédula registrada en Usuarios o Técnicos)
  if (!credencialValida && cleanNumCred) {
    if (numCedU && numCedU === cleanNumCred) {
      credencialValida = true;
    }
    if (!credencialValida) {
      try {
        const tecs = tableCachedO1_('Tecnicos', 300) || [];
        const tec = tecs.find(t => String(t.email || '').toLowerCase().trim() === cleanEmail || (numCedU && String(t.cedula || '').replace(/\D/g, '') === numCedU));
        if (tec && tec.cedula) {
          const numCed = String(tec.cedula).replace(/\D/g, '');
          if (numCed && numCed === cleanNumCred) {
            credencialValida = true;
            if (!u.cedula) u.cedula = numCed;
          }
        }
      } catch (_) {}
    }
  }

  // 3. Contraseña o PIN configurado en el registro del usuario (si existe en Usuarios)
  if (!credencialValida && cleanCred) {
    if (u.password && String(u.password).trim() === cleanCred) credencialValida = true;
    if (u.pin && String(u.pin).trim() === cleanCred) credencialValida = true;
  }

  // 4. Validar con cuenta de Google activa en el navegador
  if (!credencialValida) {
    try {
      const activeGoogle = Session.getActiveUser().getEmail().toLowerCase().trim();
      if (activeGoogle && activeGoogle === cleanEmail) credencialValida = true;
    } catch (_) {}
  }

  if (!credencialValida) {
    throw Error('Credencial incorrecta. Digite su número de cédula, su contraseña o solicite un código OTP a su correo.');
  }

  const token = generarTokenSesion_(u.email, u.rol, u.rol);
  establecerUsuarioSesion_(token);
  let arranque = null;
  try {
    if (typeof obtenerArranque === 'function') arranque = obtenerArranque(false);
  } catch (_) {}

  return serializarParaCliente_({
    exito: true,
    token: token,
    usuario: {
      email: u.email,
      nombre: u.nombre || u.email,
      rol: u.rol,
      cedula: u.cedula || ''
    },
    arranque: arranque
  });
}

function solicitarCodigoAcceso(identificador) {
  if (!identificador) throw Error('Debe ingresar un correo electrónico o cédula.');
  const cleanId = String(identificador).trim().toLowerCase();
  const cleanNum = cleanId.replace(/\D/g, '');

  let todos = obtenerUsuariosActivosSesion_(false);
  let u = buscarUsuarioEnListaSesion_(todos, cleanId);
  if (!u) {
    todos = obtenerUsuariosActivosSesion_(true);
    u = buscarUsuarioEnListaSesion_(todos, cleanId);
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
  let arranque = null;
  try {
    if (typeof obtenerArranque === 'function') arranque = obtenerArranque(false);
  } catch (_) {}
  return {
    exito: true,
    token: nuevoToken,
    rol: rolUpper,
    arranque: arranque
  };
}

function usuario_() {
  if (_memUsuarioActivo_) return _memUsuarioActivo_;

  let email = '';
  try {
    email = Session.getActiveUser().getEmail().trim().toLowerCase();
  } catch (e) {}
  if (!email) throw Error('No fue posible obtener el correo corporativo.');

  const todos = obtenerUsuariosActivosSesion_(false);
  const u = buscarUsuarioEnListaSesion_(todos, email);
  if (!u || !ROLES.includes(u.rol)) throw Error('Usuario (' + email + ') no autorizado o inactivo.');

  _memUsuarioActivo_ = {
    email: u.email,
    nombre: u.nombre || u.email,
    rol: u.rol,
    cedula: u.cedula || '',
    tecnico_id: u.tecnico_id || '',
    alerta_material_email: String(u.alerta_material_email || '').trim().toUpperCase() === 'SI' || u.alerta_material_email === true
  };

  return _memUsuarioActivo_;
}

function invalidarCacheUsuario_(email) {
  try {
    const cache = CacheService.getScriptCache();
    if (cache) {
      const keys = ['usr_activos_v2', 'usr_activos_v1'];
      if (email) keys.push('usr_act_' + String(email).trim().toLowerCase());
      cache.removeAll(keys);
    }
  } catch (e) {}
  _memUsuarioActivo_ = null;
  _memUsuariosActivos_ = null;
  _memUsuariosMapO1_ = null;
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
  try { CacheService.getScriptCache().remove('version_estado'); } catch (_) {}
}

function auditLote_(u, entidad, id, accion, listaCambios, detalle='') {
  if (!Array.isArray(listaCambios) || !listaCambios.length) return;
  if (listaCambios.length === 1) {
    const c = listaCambios[0];
    audit_(u, entidad, id, accion, c.campo || '', c.antes ?? '', c.despues ?? '', detalle);
    return;
  }
  const ahora = new Date();
  const lotes = listaCambios.map(c => ({
    cambio_id: Utilities.getUuid(),
    fecha: ahora,
    usuario_email: u.email,
    entidad: entidad,
    entidad_id: id,
    accion: accion,
    campo: c.campo || '',
    valor_anterior: c.antes ?? '',
    valor_nuevo: c.despues ?? '',
    detalle: detalle
  }));
  appendLote_('Registro_Cambios', lotes);
  try { CacheService.getScriptCache().remove('version_estado'); } catch (_) {}
}

function auditoria(buscar, desde, hasta) {
  permitir_(['ADMIN']);
  const q = normalizarBusqueda_(buscar);
  const dDesde = desde ? String(desde) : '';
  const dHasta = hasta ? String(hasta) : '';
  const registros = (tableCachedO1_('Registro_Cambios', 120) || []).filter(r => {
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
