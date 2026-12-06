/**
 * Seguridad_Sesion.gs — Módulo de Seguridad, Autenticación, Sesión, Token HMAC y Auditoría.
 * Sistema de Gestión de Tickets · OCA TICS
 */

// ============================================================
// 1. SESIÓN Y PERMISOS DECLARATIVOS POR ROL
// ============================================================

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
    sec = conLock_(() => {
      let secLock = props.getProperty('AUTH_SECRET_KEY');
      if (!secLock) {
        secLock = Utilities.getUuid() + '-' + Utilities.getUuid();
        props.setProperty('AUTH_SECRET_KEY', secLock);
      }
      return secLock;
    });
  }
  _memSecretoAuth_ = sec;
  try {
    if (cache && sec) cache.put('auth_sec_v1', sec, 3600);
  } catch (_) {}
  return sec;
}

function obtenerUsuariosActivosSesion_(forzarLive) {
  let cache = null;
  try { cache = CacheService.getScriptCache(); } catch (_) {}

  if (forzarLive) {
    try {
      if (cache && cache.get('usr_live_cd') === '1') {
        if (Array.isArray(_memUsuariosActivos_)) return _memUsuariosActivos_;
        const hitCd = cache.get('usr_activos_v2');
        if (hitCd) {
          const parsedCd = JSON.parse(hitCd);
          if (Array.isArray(parsedCd)) {
            _memUsuariosActivos_ = parsedCd;
            return parsedCd;
          }
        }
      }
    } catch (_) {}
  } else {
    if (Array.isArray(_memUsuariosActivos_)) return _memUsuariosActivos_;
    try {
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

  if (forzarLive) {
    limpiarMemRowsCache_('Usuarios');
    limpiarMemRowsCache_('Tecnicos');
  }
  const fuenteUsr = forzarLive ? (rows_('Usuarios') || []) : (tableCachedO1_('Usuarios', 300) || []);
  const fuenteTec = forzarLive ? (rows_('Tecnicos') || []) : (tableCachedO1_('Tecnicos', 300) || []);
  const mapa = {};
  const revocados = new Set();

  // 1. Usuarios administrativos y de soporte registrados en Usuarios (sin almacenar secretos en caché compartida)
  (fuenteUsr || []).forEach(x => {
    const em = String(x.email || '').trim().toLowerCase();
    const rol = String(x.rol || '').toUpperCase().trim();
    const actRaw = String(x.activo || 'SI').trim().toUpperCase();
    const act = !['NO', 'FALSE', 'INACTIVO', '0'].includes(actRaw);
    if (em && !act) {
      revocados.add(em);
      return;
    }
    if (em && act && ROLES.includes(rol)) {
      mapa[em] = {
        _row: x._row,
        email: em,
        nombre: x.nombre || x.email || '',
        rol: rol,
        cedula: String(x.cedula || x.identificacion || x.documento || '').replace(/\D/g, ''),
        tienePassword: Boolean(String(x.password || x.pin || x.clave || '').trim()),
        alerta_material_email: String(x.alerta_material_email || '').trim().toUpperCase() === 'SI' || x.alerta_material_email === true
      };
    }
  });

  // 1.1 Si el usuario en Usuarios no tenía cédula, intentar heredarla de Tecnicos por email
  try {
    (fuenteTec || []).forEach(t => {
      const emT = String(t.email || '').trim().toLowerCase();
      const cedT = String(t.cedula || '').replace(/\D/g, '');
      if (emT && cedT && mapa[emT] && !mapa[emT].cedula) {
        mapa[emT].cedula = cedT;
      }
    });
  } catch (_) {}

  // 2. Personal técnico de campo registrado en Tecnicos (respetando revocaciones o bajas previas en Usuarios)
  (fuenteTec || []).forEach(t => {
    const ced = String(t.cedula || '').replace(/\D/g, '');
    const emTec = String(t.email || '').trim().toLowerCase();
    const actTecRaw = String(t.activo || 'SI').trim().toUpperCase();
    const esActivo = !['NO', 'FALSE', 'INACTIVO', '0'].includes(actTecRaw);

    if (esActivo) {
      const emailClave = emTec || (ced ? ced + '@ocatool.com' : '');
      if (emailClave && !revocados.has(emailClave) && !(emTec && revocados.has(emTec))) {
        const prev = mapa[emailClave];
        if (!prev || prev.rol === 'TECNICO') {
          mapa[emailClave] = Object.assign({}, prev || {}, {
            email: emailClave,
            nombre: t.nombre || t.tecnico || (prev && prev.nombre) || emailClave,
            rol: 'TECNICO',
            cedula: ced || (prev && prev.cedula) || '',
            tecnico_id: String(t.tecnico_id || '').trim(),
            alerta_material_email: (prev && prev.alerta_material_email) || false
          });
        }
      }
      if (ced && emTec && emTec !== (ced + '@ocatool.com') && !revocados.has(emTec) && !revocados.has(ced + '@ocatool.com')) {
        const prevReal = mapa[emTec];
        if (!prevReal || prevReal.rol === 'TECNICO') {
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
      }
    } else {
      if (emTec && mapa[emTec] && mapa[emTec].rol === 'TECNICO') delete mapa[emTec];
      if (ced && mapa[ced + '@ocatool.com'] && mapa[ced + '@ocatool.com'].rol === 'TECNICO') delete mapa[ced + '@ocatool.com'];
    }
  });

  const lista = Object.values(mapa);
  _memUsuariosActivos_ = lista;
  construirIndiceUsuariosO1_(lista);
  try {
    const cWrite = cache || CacheService.getScriptCache();
    const json = JSON.stringify(lista);
    const bytesLen = typeof bytesUtf8Longitud_ === 'function' ? bytesUtf8Longitud_(json) : (json.length * 2);
    if (cWrite && bytesLen < 95000) cWrite.put('usr_activos_v2', json, 600);
    if (forzarLive && cWrite) cWrite.put('usr_live_cd', '1', 10);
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
      if (/^\d{5,15}$/.test(ced) && !byCedula[ced]) byCedula[ced] = u;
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
  if (/^\d{5,15}$/.test(cleanNum) && _memUsuariosMapO1_.byCedula[cleanNum]) return _memUsuariosMapO1_.byCedula[cleanNum];
  if (!clean.includes('@') && clean.length >= 3) {
    for (let i = 0; i < lista.length; i++) {
      const em = lista[i] && lista[i].email ? String(lista[i].email).trim().toLowerCase() : '';
      if (em && em.split('@')[0] === clean) return lista[i];
    }
  }
  return null;
}

function timingSafeEqual_(a, b) {
  const sa = String(a == null ? '' : a);
  const sb = String(b == null ? '' : b);
  const len = Math.max(sa.length, sb.length);
  let diff = sa.length ^ sb.length;
  for (let i = 0; i < len; i++) {
    const ca = i < sa.length ? sa.charCodeAt(i) : 0;
    const cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= (ca ^ cb);
  }
  return diff === 0;
}

function hashOtpSeguro_(email, otp) {
  const msg = 'otp|' + String(email || '').trim().toLowerCase() + '|' + String(otp || '').trim();
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(msg, obtenerSecretoAuth_()));
}

function hashPasswordSeguro_(plain) {
  const txt = String(plain || '').trim();
  if (!txt) return '';
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(salt + ':' + txt, obtenerSecretoAuth_()));
  return 'hmac$' + salt + '$' + sig;
}

function generarOtpCriptografico_() {
  const entropia = Utilities.getUuid() + '|' + Date.now() + '|' + Math.random();
  const bytes = Utilities.computeHmacSha256Signature(entropia, obtenerSecretoAuth_());
  const n = (
    ((bytes[0] & 0xff) << 24) |
    ((bytes[1] & 0xff) << 16) |
    ((bytes[2] & 0xff) << 8) |
    (bytes[3] & 0xff)
  ) >>> 0;
  return String(100000 + (n % 900000));
}

function verificarPasswordHash_(guardado, ingresado) {
  const g = String(guardado || '').trim();
  const ing = String(ingresado || '').trim();
  if (!g || !ing) return false;
  if (g.indexOf('sha256$') === 0) {
    const parts = g.split('$');
    if (parts.length !== 3 || typeof Utilities.computeDigest !== 'function' || !Utilities.DigestAlgorithm) return false;
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, parts[1] + ':' + ing, Utilities.Charset.UTF_8);
    const hex = bytes.map(b => ((b & 0xff).toString(16).padStart(2, '0'))).join('');
    return timingSafeEqual_(parts[2].toLowerCase(), hex);
  }
  if (g.indexOf('hmac$') === 0) {
    const parts = g.split('$');
    if (parts.length !== 3) return false;
    const sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[1] + ':' + ing, obtenerSecretoAuth_()));
    return timingSafeEqual_(parts[2], sig);
  }
  return timingSafeEqual_(g, ing);
}

function escaparHtmlBasico_(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function enmascararEmail_(email) {
  const em = String(email || '').trim().toLowerCase();
  const at = em.indexOf('@');
  if (at <= 0) return '***';
  const loc = em.slice(0, at);
  const dom = em.slice(at + 1);
  const vis = loc.length <= 2 ? loc.slice(0, 1) : loc.slice(0, 2);
  return vis + '***@' + dom;
}

function generarTokenSesion_(email, rolReal, rolSimulado, expOverride) {
  const payload = {
    email: String(email).trim().toLowerCase(),
    rolReal: String(rolReal || '').toUpperCase(),
    rolSim: String(rolSimulado || rolReal || '').toUpperCase(),
    exp: (typeof expOverride === 'number' && Number.isFinite(expOverride)) ? expOverride : (Date.now() + (30 * 24 * 3600 * 1000))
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
    if (!timingSafeEqual_(expectedSig, parts[1])) return null;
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

  // VALIDACIÓN EN MEMORIA / CACHÉ: evitar lecturas repetidas a Google Sheets en cada llamada API
  const todos = obtenerUsuariosActivosSesion_(false);
  const u = buscarUsuarioEnListaSesion_(todos, emailBuscado);
  if (!u || !ROLES.includes(u.rol)) {
    _memUsuarioActivo_ = null;
    throw Error('Usuario (' + emailBuscado + ') no autorizado o inactivo.');
  }

  const rolReal = u.rol;
  let rolEfectivo = payload.rolSim;
  if (!rolEfectivo || rolReal !== 'ADMIN' || !ROLES.includes(rolEfectivo)) {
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

function iniciarSesionUsuario(identificador, credencial) {
  if (!identificador) throw Error('Debe ingresar un correo electrónico o cédula.');
  const cleanId = String(identificador).trim().toLowerCase();
  const cleanNum = cleanId.replace(/\D/g, '');
  const cleanCred = String(credencial || '').trim();

  // 0. Buscar primero en memoria/caché; si falta, refrescar en vivo ANTES de rechazar por caché obsoleta
  let todos = obtenerUsuariosActivosSesion_(false);
  let u = buscarUsuarioEnListaSesion_(todos, cleanId);
  if (!u) {
    todos = obtenerUsuariosActivosSesion_(true);
    u = buscarUsuarioEnListaSesion_(todos, cleanId);
  }

  if (!u) {
    throw Error('Usuario no autorizado o inactivo.');
  }

  const cleanEmail = String(u.emailReal || u.email || '').toLowerCase().trim();
  const cache = (() => { try { return CacheService.getScriptCache(); } catch (_) { return null; } })();
  const bfKey = 'bf_login_' + cleanEmail;
  const bfFailKey = 'bf_fail_' + cleanEmail;
  if (cache && cache.get(bfKey) === '1') {
    throw Error('Demasiados intentos fallidos. Por seguridad la cuenta fue bloqueada temporalmente (5 minutos).');
  }

  let credencialValida = false;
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

  // 1. Verificar OTP almacenado mediante hash HMAC en ScriptCache
  if (cache && cleanCred) {
    try {
      const otpEmail = cache.get('otp_' + cleanEmail);
      const otpCed = /^\d{5,15}$/.test(numCedU) ? cache.get('otp_' + numCedU) : null;
      const otpHashGuardado = otpEmail || otpCed;
      if (otpHashGuardado) {
        const otpIngresadoHash = hashOtpSeguro_(cleanEmail, cleanCred);
        if (timingSafeEqual_(otpHashGuardado, otpIngresadoHash)) {
          credencialValida = true;
          cache.remove('otp_' + cleanEmail);
          if (/^\d{5,15}$/.test(numCedU)) cache.remove('otp_' + numCedU);
        }
      }
    } catch (_) {}
  }

  // Leer contraseña/PIN bajo demanda desde tabla cacheada (nunca desde caché compartida de sesión)
  let pwdGuardado = '';
  let pinGuardado = '';
  try {
    const filaCred = (tableCachedO1_('Usuarios', 300) || []).find(r =>
      r && String(r.email || '').trim().toLowerCase() === cleanEmail
    );
    if (filaCred) {
      pwdGuardado = String(filaCred.password || filaCred.clave || '').trim();
      pinGuardado = String(filaCred.pin || '').trim();
    }
  } catch (_) {}
  const tienePwdOPin = Boolean(pwdGuardado || pinGuardado || u.tienePassword);

  // 2. Acceso por Cédula: únicamente cuando el usuario NO tiene password ni PIN configurado
  if (!credencialValida && !tienePwdOPin && /^\d{5,15}$/.test(cleanNumCred)) {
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

  // 3. Contraseña o PIN configurado en el registro del usuario (comparación tiempo constante / hash)
  if (!credencialValida && cleanCred) {
    if (pwdGuardado && verificarPasswordHash_(pwdGuardado, cleanCred)) credencialValida = true;
    if (!credencialValida && pinGuardado && verificarPasswordHash_(pinGuardado, cleanCred)) credencialValida = true;
  }

  // 4. Validar con cuenta de Google activa en el navegador
  if (!credencialValida) {
    try {
      const activeGoogle = Session.getActiveUser().getEmail().toLowerCase().trim();
      if (activeGoogle && (activeGoogle === cleanEmail || activeGoogle === String(u.email || '').toLowerCase().trim())) {
        credencialValida = true;
      }
    } catch (_) {}
  }

  if (!credencialValida) {
    if (cache) {
      let bloqueo = false;
      conLock_(() => {
        const fails = Number(cache.get(bfFailKey) || 0) + 1;
        cache.put(bfFailKey, String(fails), 300);
        if (fails >= 5) {
          cache.put(bfKey, '1', 300);
          cache.remove('otp_' + cleanEmail);
          if (/^\d{5,15}$/.test(numCedU)) cache.remove('otp_' + numCedU);
          bloqueo = true;
        }
      });
      if (bloqueo) {
        throw Error('Demasiados intentos fallidos. Por seguridad el acceso fue bloqueado temporalmente (5 minutos).');
      }
    }
    throw Error(tienePwdOPin
      ? 'Credencial incorrecta. Digite su contraseña/PIN o solicite un código OTP a su correo.'
      : 'Credencial incorrecta. Digite su número de cédula o solicite un código OTP a su correo.');
  }

  if (cache) {
    try {
      cache.remove(bfFailKey);
      cache.remove(bfKey);
    } catch (_) {}
  }

  const token = generarTokenSesion_(u.email, u.rol, u.rol);
  establecerUsuarioSesion_(token);
  let arranque = null;
  try {
    if (typeof obtenerArranque === 'function') arranque = obtenerArranque(false);
  } catch (_) {}

  const usuarioOut = serializarParaCliente_({
    email: u.email,
    nombre: u.nombre || u.email,
    rol: u.rol,
    cedula: u.cedula || ''
  });
  return {
    exito: true,
    token: token,
    usuario: usuarioOut,
    arranque: arranque
  };
}

function solicitarCodigoAcceso(identificador) {
  if (!identificador) throw Error('Debe ingresar un correo electrónico o cédula.');
  const cleanId = String(identificador).trim().toLowerCase();

  let todos = obtenerUsuariosActivosSesion_(false);
  let u = buscarUsuarioEnListaSesion_(todos, cleanId);
  if (!u) {
    todos = obtenerUsuariosActivosSesion_(true);
    u = buscarUsuarioEnListaSesion_(todos, cleanId);
  }

  if (!u) {
    throw Error('El usuario no se encuentra registrado o activo en el sistema.');
  }

  const cleanEmail = String(u.emailReal || u.email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw Error('El usuario no tiene un correo electrónico válido asociado para recibir el código.');
  }

  const cache = (() => { try { return CacheService.getScriptCache(); } catch (_) { return null; } })();
  const uCed = String(u.cedula || '').replace(/\D/g, '');
  const otp = generarOtpCriptografico_();
  const otpHash = hashOtpSeguro_(cleanEmail, otp);
  const horaKey = 'otp_global_' + Utilities.formatDate(new Date(), 'America/Bogota', 'yyyyMMddHH');

  if (cache) {
    conLock_(() => {
      if (cache.get('bf_login_' + cleanEmail) === '1') {
        throw Error('Cuenta temporalmente bloqueada por múltiples intentos fallidos. Intente en unos minutos.');
      }
      if (cache.get('otp_cd_' + cleanEmail) === '1') {
        throw Error('Ya se envió un código recientemente. Espere 45 segundos antes de solicitar otro.');
      }
      const globalCount = Number(cache.get(horaKey) || 0);
      if (globalCount >= 80) {
        throw Error('Límite temporal de envío de códigos alcanzado. Intente más tarde.');
      }
      cache.put(horaKey, String(globalCount + 1), 3600);
      cache.put('otp_cd_' + cleanEmail, '1', 45);
      cache.put('otp_' + cleanEmail, otpHash, 600);
      if (/^\d{5,15}$/.test(uCed)) cache.put('otp_' + uCed, otpHash, 600);
    });
  }

  const nombreDest = escaparHtmlBasico_(u.nombre || u.email);
  const asunto = '🔐 Código de Acceso OCA TICS';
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
    return { exito: true, mensaje: 'Código enviado exitosamente a ' + enmascararEmail_(cleanEmail) };
  } catch (errMail) {
    // Rollback del cooldown/cuota y OTP si MailApp falla antes de enviar
    if (cache) {
      try {
        cache.remove('otp_cd_' + cleanEmail);
        cache.remove('otp_' + cleanEmail);
        if (/^\d{5,15}$/.test(uCed)) cache.remove('otp_' + uCed);
        const curG = Number(cache.get(horaKey) || 0);
        if (curG > 0) cache.put(horaKey, String(curG - 1), 3600);
      } catch (_) {}
    }
    Logger.log('MailApp error: ' + (errMail && errMail.message ? errMail.message : errMail));
    throw Error('No se pudo enviar el correo de verificación a ' + enmascararEmail_(cleanEmail) + '.');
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
  const uActual = establecerUsuarioSesion_(token);
  if (!uActual || uActual.rolReal !== 'ADMIN') {
    throw Error('Acceso denegado: Solo el Administrador puede simular roles.');
  }
  const rolUpper = String(rolDestino || '').toUpperCase().trim();
  if (!ROLES.includes(rolUpper)) {
    throw Error('Rol destino no válido: ' + rolUpper);
  }
  const nuevoToken = generarTokenSesion_(payload.email, 'ADMIN', rolUpper, payload.exp);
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
    rolReal: u.rol,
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
      const keys = ['usr_activos_v2', 'usr_activos_v1', 'usr_live_cd'];
      if (email) keys.push('usr_act_' + String(email).trim().toLowerCase());
      cache.removeAll(keys);
    }
  } catch (e) {}
  if (!email || (_memUsuarioActivo_ && String(_memUsuarioActivo_.email || '').trim().toLowerCase() === String(email).trim().toLowerCase())) {
    _memUsuarioActivo_ = null;
  }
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
}

function auditoria(buscar, desde, hasta, limiteOpt) {
  permitir_(['ADMIN']);
  const q = normalizarBusqueda_(buscar);
  const rawDesde = desde ? String(desde).trim().slice(0, 10) : '';
  const rawHasta = hasta ? String(hasta).trim().slice(0, 10) : '';
  const dDesde = /^\d{4}-\d{2}-\d{2}$/.test(rawDesde) ? rawDesde : '';
  const dHasta = /^\d{4}-\d{2}-\d{2}$/.test(rawHasta) ? rawHasta : '';
  const limite = Math.min(Math.max(1, Number(limiteOpt) || 300), 1000);
  const desdeMs = dDesde ? new Date(dDesde + 'T00:00:00.000-05:00').getTime() : 0;
  const hastaMs = dHasta ? new Date(dHasta + 'T23:59:59.999-05:00').getTime() : 0;

  let verAud = '';
  try {
    verAud = typeof obtenerVersionEstadoSegura_ === 'function' ? obtenerVersionEstadoSegura_() : (CacheService.getScriptCache().get('version_estado') || '');
  } catch (_) {}
  const qKey = q.length > 24 ? (typeof hashCortoCache_ === 'function' ? hashCortoCache_(q) : q.slice(0, 24) + '_' + q.length) : q;
  const audKey = verAud ? ('aud_v1_' + verAud + '_' + qKey + '_' + dDesde + '_' + dHasta + '_' + limite).slice(0, 220) : '';
  if (audKey) {
    try {
      const c = CacheService.getScriptCache();
      const rawHit = c ? c.get(audKey) : null;
      if (rawHit) {
        const parsed = JSON.parse(rawHit);
        if (Array.isArray(parsed)) return parsed;
      }
      if (typeof cacheGetGrandes_ === 'function') {
        const bigHit = cacheGetGrandes_(audKey);
        if (Array.isArray(bigHit)) return bigHit;
      }
    } catch (_) {}
  }

  const fuente = tableCachedO1_('Registro_Cambios', 120) || [];
  const filtrados = [];
  for (let i = 0; i < fuente.length; i++) {
    const r = fuente[i];
    if (!r) continue;
    const f = r.fecha ? new Date(r.fecha) : null;
    const ts = (f && !isNaN(f.getTime())) ? f.getTime() : 0;
    if (desdeMs && (!ts || ts < desdeMs)) continue;
    if (hastaMs && (!ts || ts > hastaMs)) continue;
    if (q) {
      const txt = String(r.usuario_email == null ? '' : r.usuario_email) + ' ' +
                  String(r.entidad == null ? '' : r.entidad) + ' ' +
                  String(r.entidad_id == null ? '' : r.entidad_id) + ' ' +
                  String(r.accion == null ? '' : r.accion) + ' ' +
                  String(r.campo == null ? '' : r.campo);
      if (normalizarBusqueda_(txt).indexOf(q) < 0) continue;
    }
    filtrados.push({ r: r, ts: ts });
  }
  filtrados.sort((a, b) => b.ts - a.ts);
  const salida = serializarParaCliente_(filtrados.slice(0, limite).map(x => x.r));
  if (audKey) {
    try {
      const c = CacheService.getScriptCache();
      if (c && Array.isArray(salida)) {
        const j = JSON.stringify(salida);
        const bLen = typeof bytesUtf8Longitud_ === 'function' ? bytesUtf8Longitud_(j) : (j.length * 2);
        if (bLen < 95000) c.put(audKey, j, 120);
        else if (typeof cachePutGrandes_ === 'function') cachePutGrandes_(audKey, salida, 120);
      }
    } catch (_) {}
  }
  return salida;
}
