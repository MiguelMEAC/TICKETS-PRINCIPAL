/**
 * Modulo_Combustible_Logs.gs — Bitácoras de Kilometraje, Tanqueadas, Edición/Eliminación y Reportes.
 * Sistema de Gestión de Tickets · OCA TICS
 */

// ============================================================
// 1. CONSULTA DE HISTORIAL, FECHAS RETROACTIVAS Y RESUMEN
// ============================================================

function obtenerJornadaPorFechaFlota(vehiculoId, fechaStr) {
  permitir_(ROLES_FLOTA_);
  const vId = String(vehiculoId || '').trim();
  if (!vId) throw new Error('Vehículo no especificado.');
  const targetFecha = normalizarFechaYMD_(fechaStr) || ahoraColombia_('yyyy-MM-dd');
  const ver = precargarMetaCacheFlota_();
  const cacheKey = 'flota_jf_' + ver + '_' + vId + '_' + targetFecha;
  const cached = leerCacheVistaYBundleFlota_(cacheKey, ver);
  if (cached.hit) return cached.hit;

  const bundle = obtenerBundleFlota_(ver, cached);
  const veh = bundle.vehiculos.find(v => String(v.vehiculo_id || '').trim() === vId);
  if (!veh) throw new Error('Vehículo no encontrado: ' + vId);

  const jornadasVeh = bundle.jornadas.filter(j => String(j.vehiculo_id || '').trim() === vId);
  const jFecha = jornadasVeh.find(j => normalizarFechaYMD_(j.fecha) === targetFecha);
  const odometroPrevio = obtenerOdometroPrevioCronologicoFlota_(veh, targetFecha, jornadasVeh);

  const abiertasPrev = jornadasVeh
    .filter(j => {
      const f = normalizarFechaYMD_(j.fecha);
      return f && f < targetFecha && Number(j.km_inicial || 0) > 0 && !(Number(j.km_final || 0) > 0);
    })
    .sort((a, b) => normalizarFechaYMD_(b.fecha).localeCompare(normalizarFechaYMD_(a.fecha)));

  const res = serializarParaCliente_({
    fecha: targetFecha,
    jornada_fecha: jFecha ? {
      registro_id: jFecha.registro_id,
      fecha: normalizarFechaYMD_(jFecha.fecha),
      km_inicial: Number(jFecha.km_inicial || 0),
      km_final: Number(jFecha.km_final || 0),
      km_recorridos: Number(jFecha.km_recorridos || 0),
      observaciones: jFecha.observaciones || ''
    } : null,
    odometro_previo: odometroPrevio,
    odometro_actual_vehiculo: Number(veh.kilometraje_actual || veh.kilometraje_inicial || 0),
    jornada_abierta_previa: abiertasPrev.length ? {
      registro_id: abiertasPrev[0].registro_id,
      fecha: normalizarFechaYMD_(abiertasPrev[0].fecha),
      km_inicial: Number(abiertasPrev[0].km_inicial || 0)
    } : null
  });
  cachePutJsonFlota_(cacheKey, res, 1800);
  return res;
}

function obtenerHistorialVehiculoFlota(vehiculoId) {
  permitir_(ROLES_FLOTA_);
  const vId = String(vehiculoId || '').trim();
  const ver = precargarMetaCacheFlota_();
  const cacheKey = 'flota_hist_' + ver + '_' + vId;
  const cached = leerCacheVistaYBundleFlota_(cacheKey, ver);
  if (cached.hit) return cached.hit;

  const bundle = obtenerBundleFlota_(ver, cached);
  const veh = bundle.vehiculos.find(v => String(v.vehiculo_id || '').trim() === vId);
  const res = compilarHistorialVehiculoDesdeDatos_(
    veh,
    vId,
    bundle.jornadas,
    bundle.tanqueadas
  );
  cachePutJsonFlota_(cacheKey, res, 1800);
  return res;
}

function obtenerResumenFlotaCombustible(fechaInicio, fechaFin) {
  permitir_(ROLES_FLOTA_);
  const hoy = ahoraColombia_('yyyy-MM-dd');
  const fIni = normalizarFechaYMD_(fechaInicio) || (hoy.substring(0, 8) + '01');
  const fFin = normalizarFechaYMD_(fechaFin) || hoy;
  if (fIni > fFin) throw new Error('La fecha inicial (' + fIni + ') no puede ser mayor a la fecha final (' + fFin + ').');

  const ver = precargarMetaCacheFlota_();
  const cacheKey = 'flota_res_' + ver + '_' + fIni + '_' + fFin;
  const cached = leerCacheVistaYBundleFlota_(cacheKey, ver);
  if (cached.hit) return cached.hit;

  const bundle = obtenerBundleFlota_(ver, cached);
  const vehiculos = bundle.vehiculos.filter(v => String(v.activo || '').toUpperCase() === 'SI');
  const jorPorVeh = {};
  bundle.jornadas.forEach(j => {
    const f = normalizarFechaYMD_(j.fecha);
    if (f >= fIni && f <= fFin) {
      const id = String(j.vehiculo_id || '').trim();
      if (!jorPorVeh[id]) jorPorVeh[id] = [];
      jorPorVeh[id].push(j);
    }
  });

  const tanqPorVeh = {};
  bundle.tanqueadas.forEach(t => {
    const f = normalizarFechaYMD_(t.fecha);
    if (f >= fIni && f <= fFin) {
      const id = String(t.vehiculo_id || '').trim();
      if (!tanqPorVeh[id]) tanqPorVeh[id] = [];
      tanqPorVeh[id].push(t);
    }
  });

  const porTipo = {
    MOTO: { km: 0, km_con_tanqueo: 0, galones: 0, gasto: 0, cantidad: 0 },
    CAMIONETA: { km: 0, km_con_tanqueo: 0, galones: 0, gasto: 0, cantidad: 0 }
  };

  let totalKm = 0;
  let totalKmConTanqueo = 0;
  let totalGalones = 0;
  let totalGasto = 0;

  const rankingVehiculos = vehiculos.map(v => {
    const vId = String(v.vehiculo_id || '').trim();
    const tipo = String(v.tipo || 'MOTO').toUpperCase();
    const jVeh = jorPorVeh[vId] || [];
    const tVeh = tanqPorVeh[vId] || [];

    const km = jVeh.reduce((acc, j) => acc + Math.max(0, Number(j.km_recorridos || 0)), 0);
    const gal = tVeh.reduce((acc, t) => acc + Math.max(0, Number(t.galones || 0)), 0);
    const gasto = tVeh.reduce((acc, t) => acc + Math.max(0, Number(t.valor_total || 0)), 0);
    const rend = (gal > 0 && km > 0) ? Number((km / gal).toFixed(1)) : 0;
    const cKm = (km > 0 && gasto > 0) ? Number((gasto / km).toFixed(1)) : 0;

    totalKm += km;
    totalGalones += gal;
    totalGasto += gasto;
    if (gal > 0 && km > 0) totalKmConTanqueo += km;

    if (porTipo[tipo]) {
      porTipo[tipo].cantidad += 1;
      porTipo[tipo].km += km;
      porTipo[tipo].galones += gal;
      porTipo[tipo].gasto += gasto;
      if (gal > 0 && km > 0) porTipo[tipo].km_con_tanqueo += km;
    }

    return {
      vehiculo_id: vId,
      nombre: v.nombre_identificador || v.placa,
      placa: v.placa,
      tipo: tipo,
      zona_base: v.zona_base || 'GENERAL',
      km: km,
      galones: Number(gal.toFixed(2)),
      gasto: gasto,
      rendimiento_km_galon: rend,
      costo_por_km: cKm,
      sin_tanqueo: km > 0 && gal === 0
    };
  }).filter(v => v.km > 0 || v.gasto > 0)
    .sort((a, b) => (b.km - a.km) || (b.gasto - a.gasto));

  const calcTipoMetricas = tObj => ({
    cantidad: tObj.cantidad,
    km: tObj.km,
    galones: Number(tObj.galones.toFixed(2)),
    gasto: tObj.gasto,
    rendimiento_km_galon: (tObj.galones > 0 && tObj.km_con_tanqueo > 0) ? Number((tObj.km_con_tanqueo / tObj.galones).toFixed(1)) : 0
  });

  const rendimientoGlobal = (totalGalones > 0 && totalKmConTanqueo > 0) ? Number((totalKmConTanqueo / totalGalones).toFixed(1)) : 0;
  const costoKmGlobal = (totalKm > 0 && totalGasto > 0) ? Number((totalGasto / totalKm).toFixed(1)) : 0;

  const res = serializarParaCliente_({
    periodo: { inicio: fIni, fin: fFin },
    total_km: totalKm,
    km_con_tanqueo: totalKmConTanqueo,
    km_sin_tanqueo: Math.max(0, totalKm - totalKmConTanqueo),
    total_galones: Number(totalGalones.toFixed(2)),
    total_gasto: totalGasto,
    rendimiento_km_galon: rendimientoGlobal,
    costo_por_km: costoKmGlobal,
    total_vehiculos_activos: vehiculos.length,
    resumen_por_tipo: {
      MOTO: calcTipoMetricas(porTipo.MOTO),
      CAMIONETA: calcTipoMetricas(porTipo.CAMIONETA)
    },
    ranking_vehiculos: rankingVehiculos
  });
  cachePutJsonFlota_(cacheKey, res, 1800);
  return res;
}

// ============================================================
// 2. REGISTRO OPERATIVO DE JORNADAS Y TANQUEADAS (CON LOCK)
// ============================================================

function cargarContextoMutacionFlota_() {
  limpiarMemRowsCache_('Vehiculos');
  limpiarMemRowsCache_('Control_Kilometraje');
  limpiarMemRowsCache_('Control_Combustible');
  return {
    vehiculosRows: (rows_('Vehiculos') || []).map(v => Object.assign({}, v)),
    jornadasRows: (rows_('Control_Kilometraje') || []).map(j => Object.assign({}, j)),
    tanqueadasRows: (rows_('Control_Combustible') || []).map(t => Object.assign({}, t))
  };
}

function registrarKmInicialFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  if (!datos) throw new Error('Datos incompletos.');

  const vId = String(datos.vehiculo_id || '').trim();
  const fecha = normalizarFechaYMD_(datos.fecha) || ahoraColombia_('yyyy-MM-dd');
  const kmIni = Number(datos.km_inicial);

  if (!vId) throw new Error('Vehículo no especificado.');
  if (!isFinite(kmIni) || kmIni <= 0) throw new Error('El kilometraje inicial debe ser mayor a cero.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_();
    const veh = ctx.vehiculosRows.find(v => String(v.vehiculo_id || '').trim() === vId);
    if (!veh) throw new Error('Vehículo no encontrado: ' + vId);

    const ahora = ahoraColombia_();
    const kmIniRound = Math.round(kmIni);
    const jExistente = ctx.jornadasRows.find(j => String(j.vehiculo_id || '').trim() === vId && normalizarFechaYMD_(j.fecha) === fecha);

    if (jExistente) {
      const kmFin = Number(jExistente.km_final || 0);
      if (kmFin > 0 && kmIniRound > kmFin) {
        throw new Error('El Km Inicial (' + kmIniRound + ') no puede ser mayor al Km Final registrado (' + kmFin + ').');
      }
      const patch = {
        km_inicial: kmIniRound,
        km_recorridos: kmFin > 0 ? (kmFin - kmIniRound) : 0,
        registrado_por: u.email,
        fecha_registro: ahora
      };
      if (datos.observaciones !== undefined) patch.observaciones = String(datos.observaciones || '').trim();
      update_('Control_Kilometraje', jExistente._row, patch);
      audit_(u, 'Control_Kilometraje', jExistente.registro_id, 'ACTUALIZAR_SALIDA', 'km_inicial', String(jExistente.km_inicial), String(kmIniRound), veh.placa + ' ' + fecha);
      Object.assign(jExistente, patch);
    } else {
      const regId = generarIdRegistroFlota_('KM-');
      const tec = resolverTecnicoFlota_(datos.tecnico_id || veh.tecnico_id, datos.tecnico_nombre || veh.tecnico_nombre);
      const nuevaJornada = {
        registro_id: regId,
        fecha: fecha,
        vehiculo_id: vId,
        placa: veh.placa,
        tipo_vehiculo: veh.tipo || 'MOTO',
        tecnico_id: tec.id,
        tecnico_nombre: tec.nombre,
        km_inicial: kmIniRound,
        km_final: 0,
        km_recorridos: 0,
        observaciones: String(datos.observaciones || '').trim(),
        registrado_por: u.email,
        fecha_registro: ahora
      };
      append_('Control_Kilometraje', nuevaJornada);
      audit_(u, 'Control_Kilometraje', regId, 'REGISTRAR_SALIDA', 'km_inicial', '', String(kmIniRound), veh.placa + ' ' + fecha);
      ctx.jornadasRows.push(Object.assign({ _row: ctx.jornadasRows.length + 2 }, nuevaJornada));
    }

    recalcularOdometroVehiculo_(vId, undefined, ctx);
    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, false);
    return {
      ok: true,
      mensaje: 'Km Inicial (' + kmIniRound + ' Km) registrado para ' + veh.placa + ' el ' + fecha,
      vehiculo_id: vId,
      vehiculos: pub.vehiculos
    };
  });
}

function registrarKmFinalFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  if (!datos) throw new Error('Datos incompletos.');

  const vId = String(datos.vehiculo_id || '').trim();
  const fecha = normalizarFechaYMD_(datos.fecha) || ahoraColombia_('yyyy-MM-dd');
  const kmFin = Number(datos.km_final);

  if (!vId) throw new Error('Vehículo no especificado.');
  if (!isFinite(kmFin) || kmFin <= 0) throw new Error('El kilometraje final debe ser mayor a cero.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_();
    const veh = ctx.vehiculosRows.find(v => String(v.vehiculo_id || '').trim() === vId);
    if (!veh) throw new Error('Vehículo no encontrado: ' + vId);

    const ahora = ahoraColombia_();
    const kmFinRound = Math.round(kmFin);
    const jornadasVeh = ctx.jornadasRows.filter(j => String(j.vehiculo_id || '').trim() === vId);
    const jExistente = jornadasVeh.find(j => normalizarFechaYMD_(j.fecha) === fecha);
    let kmRecorridos = 0;

    if (jExistente) {
      const kmIni = Number(jExistente.km_inicial || 0);
      if (kmFinRound < kmIni) {
        throw new Error('El Km Final (' + kmFinRound + ') no puede ser menor al Km Inicial (' + kmIni + ').');
      }
      kmRecorridos = kmFinRound - kmIni;
      const patch = {
        km_final: kmFinRound,
        km_recorridos: kmRecorridos,
        registrado_por: u.email,
        fecha_registro: ahora
      };
      if (datos.observaciones !== undefined) patch.observaciones = String(datos.observaciones || '').trim();
      update_('Control_Kilometraje', jExistente._row, patch);
      audit_(u, 'Control_Kilometraje', jExistente.registro_id, 'CERRAR_JORNADA', 'km_final', String(jExistente.km_final || 0), String(kmFinRound), veh.placa + ' ' + fecha);
      Object.assign(jExistente, patch);
    } else {
      const kmIni = obtenerOdometroPrevioCronologicoFlota_(veh, fecha, jornadasVeh);
      if (kmIni <= 0) {
        throw new Error('No hay Salida ni odómetro base configurado para el ' + fecha + '. Registra primero la Salida o edita el vehículo.');
      }
      if (kmFinRound < kmIni) {
        throw new Error('El Km Final (' + kmFinRound + ') no puede ser menor al odómetro previo (' + kmIni + ').');
      }
      kmRecorridos = kmFinRound - kmIni;
      const regId = generarIdRegistroFlota_('KM-');
      const tec = resolverTecnicoFlota_(datos.tecnico_id || veh.tecnico_id, datos.tecnico_nombre || veh.tecnico_nombre);
      const nuevaJornada = {
        registro_id: regId,
        fecha: fecha,
        vehiculo_id: vId,
        placa: veh.placa,
        tipo_vehiculo: veh.tipo || 'MOTO',
        tecnico_id: tec.id,
        tecnico_nombre: tec.nombre,
        km_inicial: kmIni,
        km_final: kmFinRound,
        km_recorridos: kmRecorridos,
        observaciones: String(datos.observaciones || '').trim(),
        registrado_por: u.email,
        fecha_registro: ahora
      };
      append_('Control_Kilometraje', nuevaJornada);
      audit_(u, 'Control_Kilometraje', regId, 'CERRAR_JORNADA_DIRECTA', 'km_final', String(kmIni), String(kmFinRound), veh.placa + ' ' + fecha);
      ctx.jornadasRows.push(Object.assign({ _row: ctx.jornadasRows.length + 2 }, nuevaJornada));
    }

    recalcularOdometroVehiculo_(vId, undefined, ctx);
    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, false);
    return {
      ok: true,
      mensaje: 'Jornada cerrada para ' + veh.placa + ': ' + kmRecorridos + ' Km recorridos.',
      km_recorridos: kmRecorridos,
      vehiculo_id: vId,
      vehiculos: pub.vehiculos
    };
  });
}

function registrarTanqueadaFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  if (!datos) throw new Error('Datos incompletos.');

  const vId = String(datos.vehiculo_id || '').trim();
  const fecha = normalizarFechaYMD_(datos.fecha) || ahoraColombia_('yyyy-MM-dd');
  const galRaw = datos.galones;
  const galones = (galRaw === '' || galRaw === null || galRaw === undefined) ? 0 : Number(galRaw);
  const valorTotal = Number(datos.valor_total);

  if (!vId) throw new Error('Vehículo no especificado.');
  if (!isFinite(galones) || galones < 0) throw new Error('La cantidad de galones no puede ser negativa.');
  if (!isFinite(valorTotal) || valorTotal <= 0) throw new Error('El valor pagado debe ser mayor a cero.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_();
    const veh = ctx.vehiculosRows.find(v => String(v.vehiculo_id || '').trim() === vId);
    if (!veh) throw new Error('Vehículo no encontrado: ' + vId);

    const galClean = galones > 0 ? Number(galones.toFixed(2)) : 0;
    const valClean = Math.round(valorTotal);
    const valorGalon = galClean > 0 ? Number((valClean / galClean).toFixed(2)) : 0;
    const regId = generarIdRegistroFlota_('GAS-');
    const ahora = ahoraColombia_();
    const tec = resolverTecnicoFlota_(datos.tecnico_id || veh.tecnico_id, datos.tecnico_nombre || veh.tecnico_nombre);

    const nuevaTanq = {
      tanqueada_id: regId,
      fecha: fecha,
      vehiculo_id: vId,
      placa: veh.placa,
      tipo_vehiculo: veh.tipo || 'MOTO',
      tecnico_id: tec.id,
      tecnico_nombre: tec.nombre,
      km_odometro: 0,
      galones: galClean,
      valor_total: valClean,
      valor_galon: valorGalon,
      estacion_servicio: '',
      observaciones: '',
      registrado_por: u.email,
      fecha_registro: ahora
    };

    append_('Control_Combustible', nuevaTanq);
    const detAudit = galClean > 0 ? ('$' + valClean + ' / ' + galClean + ' gal') : ('$' + valClean + ' (sin gal.)');
    audit_(u, 'Control_Combustible', regId, 'REGISTRAR_TANQUEO', 'valor_total/galones', '', detAudit, veh.placa + ' ' + fecha);
    ctx.tanqueadasRows.push(Object.assign({ _row: ctx.tanqueadasRows.length + 2 }, nuevaTanq));

    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, false);
    const detMsg = galClean > 0 ? ('$' + valClean + ' · ' + galClean + ' gal') : ('$' + valClean);
    return {
      ok: true,
      mensaje: 'Recibo registrado: ' + detMsg + ' para ' + veh.placa,
      vehiculo_id: vId,
      vehiculos: pub.vehiculos
    };
  });
}

// ============================================================
// 3. EDICIÓN Y ELIMINACIÓN AUDITADA DE BITÁCORAS (CON RECÁLCULO)
// ============================================================

function editarJornadaKmFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  const regId = String((datos && datos.registro_id) || '').trim();
  if (!regId) throw new Error('Registro de jornada no especificado.');

  const fecha = normalizarFechaYMD_(datos.fecha);
  if (!fecha) throw new Error('Fecha inválida.');
  const kmIni = Math.round(Number(datos.km_inicial));
  const kmFinRaw = datos.km_final;
  const kmFin = (kmFinRaw === '' || kmFinRaw === null || kmFinRaw === undefined) ? 0 : Math.round(Number(kmFinRaw));

  if (!isFinite(kmIni) || kmIni <= 0) throw new Error('El Km Inicial debe ser mayor a cero.');
  if (!isFinite(kmFin) || kmFin < 0) throw new Error('El Km Final no puede ser negativo.');
  if (kmFin > 0 && kmFin < kmIni) {
    throw new Error('El Km Final (' + kmFin + ') no puede ser menor al Km Inicial (' + kmIni + ').');
  }

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_();
    const row = ctx.jornadasRows.find(j => String(j.registro_id || '').trim() === regId);
    if (!row) throw new Error('Jornada no encontrada: ' + regId);

    const vId = String(row.vehiculo_id || '').trim();
    const duplicadaFecha = ctx.jornadasRows.find(j =>
      String(j.registro_id || '').trim() !== regId &&
      String(j.vehiculo_id || '').trim() === vId &&
      normalizarFechaYMD_(j.fecha) === fecha
    );
    if (duplicadaFecha) {
      throw new Error('Ya existe otra jornada registrada para el ' + fecha + ' (' + duplicadaFecha.registro_id + ').');
    }

    const kmRec = kmFin > 0 ? (kmFin - kmIni) : 0;
    const patch = {
      fecha: fecha,
      km_inicial: kmIni,
      km_final: kmFin,
      km_recorridos: kmRec,
      observaciones: String(datos.observaciones !== undefined ? datos.observaciones : (row.observaciones || '')).trim(),
      registrado_por: u.email,
      fecha_registro: ahoraColombia_()
    };
    if (datos.tecnico_id !== undefined) {
      const tec = resolverTecnicoFlota_(datos.tecnico_id, datos.tecnico_nombre);
      patch.tecnico_id = tec.id;
      patch.tecnico_nombre = tec.nombre;
    }

    update_('Control_Kilometraje', row._row, patch);
    audit_(u, 'Control_Kilometraje', regId, 'EDITAR_JORNADA', 'km_inicial/km_final', row.km_inicial + '->' + row.km_final, kmIni + '->' + kmFin, row.placa + ' ' + fecha);
    Object.assign(row, patch);

    const nuevoOdo = recalcularOdometroVehiculo_(vId, undefined, ctx);
    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, true);
    return {
      ok: true,
      mensaje: 'Jornada actualizada. Odómetro recalculado: ' + nuevoOdo + ' Km.',
      vehiculo_id: vId,
      vehiculos: pub.vehiculos,
      historial: pub.historial
    };
  });
}

function eliminarJornadaKmFlota(registroId) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  const regId = String(registroId || '').trim();
  if (!regId) throw new Error('Registro no especificado.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_();
    const row = ctx.jornadasRows.find(j => String(j.registro_id || '').trim() === regId);
    if (!row) throw new Error('Jornada no encontrada: ' + regId);

    const vId = String(row.vehiculo_id || '').trim();
    const deletedRow = row._row;
    sh_('Control_Kilometraje').deleteRow(deletedRow);
    limpiarMemRowsCache_('Control_Kilometraje');
    audit_(u, 'Control_Kilometraje', regId, 'ELIMINAR_JORNADA', 'registro', normalizarFechaYMD_(row.fecha) + ' ' + row.km_inicial + '->' + row.km_final, '', row.placa);

    ctx.jornadasRows = ctx.jornadasRows.filter(j => String(j.registro_id || '').trim() !== regId);
    ctx.jornadasRows.forEach(j => { if (Number(j._row || 0) > deletedRow) j._row -= 1; });

    const nuevoOdo = recalcularOdometroVehiculo_(vId, undefined, ctx);
    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, true);
    return {
      ok: true,
      mensaje: 'Jornada eliminada. Odómetro actualizado a ' + nuevoOdo + ' Km.',
      vehiculo_id: vId,
      vehiculos: pub.vehiculos,
      historial: pub.historial
    };
  });
}

function editarTanqueadaFlota(datos) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  const regId = String((datos && datos.tanqueada_id) || '').trim();
  if (!regId) throw new Error('Tanqueada no especificada.');

  const fecha = normalizarFechaYMD_(datos.fecha);
  if (!fecha) throw new Error('Fecha inválida.');
  const galRaw = datos.galones;
  const galones = (galRaw === '' || galRaw === null || galRaw === undefined) ? 0 : Number(galRaw);
  const valorTotal = Math.round(Number(datos.valor_total));

  if (!isFinite(galones) || galones < 0) throw new Error('La cantidad de galones no puede ser negativa.');
  if (!isFinite(valorTotal) || valorTotal <= 0) throw new Error('El valor total debe ser mayor a cero.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_();
    const row = ctx.tanqueadasRows.find(t => String(t.tanqueada_id || '').trim() === regId);
    if (!row) throw new Error('Recibo no encontrado: ' + regId);

    const vId = String(row.vehiculo_id || '').trim();
    const galClean = galones > 0 ? Number(galones.toFixed(2)) : 0;
    const valorGalon = galClean > 0 ? Number((valorTotal / galClean).toFixed(2)) : 0;
    const patch = {
      fecha: fecha,
      galones: galClean,
      valor_total: valorTotal,
      valor_galon: valorGalon,
      registrado_por: u.email,
      fecha_registro: ahoraColombia_()
    };
    if (datos.km_odometro !== undefined) {
      const kmOdo = (datos.km_odometro === '' || datos.km_odometro === null) ? 0 : Math.round(Number(datos.km_odometro));
      if (!isFinite(kmOdo) || kmOdo < 0) throw new Error('El odómetro no puede ser negativo.');
      patch.km_odometro = kmOdo;
    }
    if (datos.estacion_servicio !== undefined) {
      patch.estacion_servicio = String(datos.estacion_servicio || '').trim();
    }
    if (datos.observaciones !== undefined) {
      patch.observaciones = String(datos.observaciones || '').trim();
    }
    if (datos.tecnico_id !== undefined) {
      const tec = resolverTecnicoFlota_(datos.tecnico_id, datos.tecnico_nombre);
      patch.tecnico_id = tec.id;
      patch.tecnico_nombre = tec.nombre;
    }

    update_('Control_Combustible', row._row, patch);
    const antTxt = '$' + row.valor_total + (Number(row.galones || 0) > 0 ? ' / ' + row.galones + ' gal' : '');
    const nvoTxt = '$' + valorTotal + (galClean > 0 ? ' / ' + galClean + ' gal' : '');
    audit_(u, 'Control_Combustible', regId, 'EDITAR_TANQUEO', 'valor_total/galones', antTxt, nvoTxt, row.placa + ' ' + fecha);
    Object.assign(row, patch);

    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, true);
    const detMsg = galClean > 0 ? ('$' + valorTotal + ' · ' + galClean + ' gal') : ('$' + valorTotal);
    return {
      ok: true,
      mensaje: 'Recibo actualizado (' + detMsg + ').',
      vehiculo_id: vId,
      vehiculos: pub.vehiculos,
      historial: pub.historial
    };
  });
}

function eliminarTanqueadaFlota(tanqueadaId) {
  const u = permitir_(ROLES_FLOTA_);
  inicializarHojasCombustible_();
  const regId = String(tanqueadaId || '').trim();
  if (!regId) throw new Error('Recibo no especificado.');

  return conLock_(function() {
    const ctx = cargarContextoMutacionFlota_();
    const row = ctx.tanqueadasRows.find(t => String(t.tanqueada_id || '').trim() === regId);
    if (!row) throw new Error('Recibo no encontrado: ' + regId);

    const vId = String(row.vehiculo_id || '').trim();
    const deletedRow = row._row;
    sh_('Control_Combustible').deleteRow(deletedRow);
    limpiarMemRowsCache_('Control_Combustible');
    const auditVal = Number(row.galones || 0) > 0 ? (row.galones + 'gal/$' + row.valor_total) : ('$' + row.valor_total);
    audit_(u, 'Control_Combustible', regId, 'ELIMINAR_TANQUEO', 'registro', normalizarFechaYMD_(row.fecha) + ' ' + auditVal, '', row.placa);

    ctx.tanqueadasRows = ctx.tanqueadasRows.filter(t => String(t.tanqueada_id || '').trim() !== regId);
    ctx.tanqueadasRows.forEach(t => { if (Number(t._row || 0) > deletedRow) t._row -= 1; });

    const pub = publicarEstadoFlotaTrasMutacion_(vId, ctx.vehiculosRows, ctx.jornadasRows, ctx.tanqueadasRows, true);
    return {
      ok: true,
      mensaje: 'Recibo eliminado y métricas actualizadas.',
      vehiculo_id: vId,
      vehiculos: pub.vehiculos,
      historial: pub.historial
    };
  });
}
