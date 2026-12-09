# PLAN DE EJECUCIÓN — SistemaGestionTickets (Consolidado Integral · Fases 1, 2 y 3)

> **Cobertura auditada:** 100% del runtime actual (**9 `.gs` + 18 `.html`**).
> **Total de tareas:** 16 tareas (17 ítems con división 11A/11B).

---

## Reglas Obligatorias de Ejecución (`AGENTS.md` + `GEMINI.md`)
- Leer **únicamente** los archivos permitidos en la tarea en curso.
- Prohibido crear scripts `.cjs`, ejecutar arqueología de Git (`git log` / `git show`) o tomar capturas de pantalla.
- Prohibido lanzar subagentes internos en paralelo.
- Mantener cero colisiones globales de `const`/`let` en los archivos `.html`.
- Validar sintaxis JS/GAS antes de reportar `git diff`.
- Ejecutar **una sola tarea por turno** en Antigravity delegando la edición a `opencode.cmd run --agent worker` con `< nul`, revisar con `reviewer` y reportar máximo 5 líneas.

---

## Orden Recomendado de Ejecución (Por Impacto)

| Orden | Ítem | Archivo(s) | Prioridad |
|---:|---|---|---|
| 1 | **Tarea 1** | `Catalogos_Admin.gs` | Crítica |
| 2 | **Tarea 5** | `Tickets_Service.gs` | Crítica |
| 3 | **Tarea 6** | `Tickets_Service.gs` | Crítica |
| 4 | **Tarea 2** | `Core.gs` | Alta |
| 5 | **Tarea 3** | `Core.gs` | Alta |
| 6 | **Tarea 7** | `Modulo_Frecuencias.gs` | Alta |
| 7 | **Tarea 10** | `FormKit_Core.js.html` | Alta |
| 8 | **Tarea 11A** | `Seguridad_Sesion.gs`, `Tickets_Service.gs`, `Notificaciones.gs` | Alta (RBAC) |
| 9 | **Tarea 11B** | `UI_TicketCard.html`, `Views_Auditoria.html`, `Views_SmartHub.html` | Alta (RBAC) |
| 10 | **Tarea 12** | `Views_Dashboard.html` | Alta |
| 11 | **Tarea 13** | `Views_Frecuencias.html` | Alta |
| 12 | **Tarea 15** | `Views_SmartHub.html` | Alta |
| 13 | **Tarea 4** | `App_Core.js.html` | Media |
| 14 | **Tarea 8** | `Tickets_Service.gs` | Media |
| 15 | **Tarea 9** | `Seguridad_Sesion.gs` | Media |
| 16 | **Tarea 14** | `Views_Programacion.html` | Media |
| 17 | **Tarea 16** | `Views_SmartHub.html` | Media |

---

## FASE 1 · Integridad de Datos, Caché y Core

### [ ] Tarea 1: Corregir `ReferenceError` silencioso al sincronizar `Liquidacion_Puntos` tras editar entidad
- **Archivo permitido:** `Catalogos_Admin.gs`
- **Función afectada:** `propagarCambiosEntidadATickets_`
- **Problema actual:** Al final del bloque `if (sincronizados > 0)`, el `try` itera `for (let i = 0; i < candidatos.length; i++)`, pero la variable `candidatos` no existe (el arreglo cargado es `tickets`). El error queda tragado por `catch (_) {}` y el ledger `Liquidacion_Puntos` nunca refleja cambios de nombre en tickets cerrados.
- **Cambio exacto:**
  1. Antes del bucle principal `for (let i = 0; i < tickets.length; i++)`, declarar `const cerradosAfec = [];`.
  2. Dentro del bloque `if (Object.keys(updates).length > 0)`, si `estTkU === 'CERRADO'`, agregar `cerradosAfec.push(String(t.ticket_id).trim());`.
  3. Dentro del bloque `if (sincronizados > 0)`, eliminar el bucle roto sobre `candidatos` y conservar únicamente la sincronización condicional usando `cerradosAfec` (`> 20` reconstruye con `reconstruirLedgerBonificaciones_(false)`; de lo contrario invoca `sincronizarLedgerBonificacionTicket_` por cada ID).
- **Criterio de éxito:** Cero referencias a `candidatos` en `Catalogos_Admin.gs` y sintaxis válida.

---

### [ ] Tarea 2: Purgar caché distribuido de bonificaciones en `forzarSincronizacionBD`
- **Archivo permitido:** `Core.gs`
- **Función afectada:** `forzarSincronizacionBD`
- **Problema actual:** Limpia `_memReportePuntosCache` e invoca `invalidarPuntajesTecnicos_()`, pero no llama a `invalidarVersionBonificaciones_(false)`, dejando vigentes las entradas en `CacheService` (TTL 6h) de `reportePuntosTecnicos` y `detalleLiquidacionTecnico`.
- **Cambio exacto:** Justo después del bloque `if (typeof invalidarPuntajesTecnicos_ === 'function')`, agregar:
  ```js
  if (typeof invalidarVersionBonificaciones_ === 'function') {
    try { invalidarVersionBonificaciones_(false); } catch (_) {}
  }
  ```
- **Criterio de éxito:** `forzarSincronizacionBD` invalida la versión global de bonificaciones y la caché en memoria/servidor sin alterar el resto de la función.

---

### [ ] Tarea 3: Prevenir error de rango fuera de límites al añadir columnas en `actualizarBaseDeDatosInterno_`
- **Archivo permitido:** `Core.gs`
- **Función afectada:** `actualizarBaseDeDatosInterno_`
- **Problema actual:** Cuando `faltantes.length > 0`, ejecuta `sh.getRange(1, lastCol + 1, 1, faltantes.length).setValues([faltantes])` sin verificar si `sh.getMaxColumns()` tiene espacio suficiente, lo que arroja error si la hoja está ajustada al número exacto de columnas.
- **Cambio exacto:** Dentro de `if (faltantes.length)`, antes de `sh.getRange(...)`, agregar:
  ```js
  const totalNecesario = lastCol + faltantes.length;
  if (sh.getMaxColumns() < totalNecesario) {
    sh.insertColumnsAfter(sh.getMaxColumns(), totalNecesario - sh.getMaxColumns());
  }
  ```
- **Criterio de éxito:** Inserción segura de columnas faltantes sin alterar encabezados existentes ni firmas.

---

### [ ] Tarea 4: Completar mapa de invalidación de caché cliente en `MUTATING_FUNCTIONS`
- **Archivo permitido:** `App_Core.js.html`
- **Bloque afectado:** `const MUTATING_FUNCTIONS = { ... }`
- **Problema actual:**
  1. Faltan entradas para `registrarNuevoCliente`, `altaRapidaCliente` y `archivarTicketsHistoricos`.
  2. Mutaciones de tickets (`crearTicket`, `editarTicket`, `editarTicketAdmin`, `programarTicket`, `cancelarTicketAdmin`, `cambiarEstadoTicketAdmin`) no invalidan `listarDespachosBodega` ni `obtenerNotificacionesInApp`.
  3. `guardarEntidadAdmin` y `desactivarEntidadAdmin` no invalidan `listarTicketsPaginado`, `reportePuntosTecnicos` ni `detalleLiquidacionTecnico`.
- **Cambio exacto:**
  1. Agregar a `MUTATING_FUNCTIONS`:
     - `registrarNuevoCliente: ['listarEntidadAdminPaginado', 'obtenerIndiceEntidadAdmin', 'obtenerCatalogo', 'obtenerOpcionesSelect'],`
     - `altaRapidaCliente: ['listarEntidadAdminPaginado', 'obtenerIndiceEntidadAdmin', 'obtenerCatalogo', 'obtenerOpcionesSelect'],`
     - `archivarTicketsHistoricos: ['listarTicketsPaginado', 'listarProgramacion', 'obtenerVersionEstado'],`
  2. Añadir `'listarDespachosBodega'` y `'obtenerNotificacionesInApp'` a los arreglos de `crearTicket`, `editarTicket`, `editarTicketAdmin`, `programarTicket`, `cancelarTicketAdmin` y `cambiarEstadoTicketAdmin`.
  3. Añadir `'listarTicketsPaginado'`, `'reportePuntosTecnicos'` y `'detalleLiquidacionTecnico'` a `guardarEntidadAdmin` y `desactivarEntidadAdmin`.
- **Criterio de éxito:** Sintaxis JS íntegra en todos los bloques `<script>` de `App_Core.js.html` y ninguna clave duplicada en `MUTATING_FUNCTIONS`.

---

## FASE 2 · Correcciones Críticas y de Estabilidad en Backend

### [ ] Tarea 5: Corregir método `DriveApp.File.setTrashed` en rollback de evidencias
- **Archivo permitido:** `Tickets_Service.gs`
- **Función afectada:** `eliminarEvidenciasDrive_`
- **Problema actual:** Ejecuta `DriveApp.getFileById(id).setTrash(true);`, que no existe en `DriveApp.File` y falla silenciosamente dentro del `catch`, dejando archivos huérfanos en Drive tras errores en mutaciones.
- **Cambio exacto:** Reemplazar `DriveApp.getFileById(id).setTrash(true);` por `DriveApp.getFileById(id).setTrashed(true);`.
- **Criterio de éxito:** Cero ocurrencias de `.setTrash(` en `Tickets_Service.gs` y sintaxis válida.

---

### [ ] Tarea 6: Corregir `TypeError` en recálculo de puntos sobre lote de cierre
- **Archivo permitido:** `Tickets_Service.gs`
- **Función afectada:** `recalcularPuntosEdicionTicket_`
- **Problema actual:** Usa `(typeof obtenerIndiceFilasO1_ === 'function') ? (obtenerIndiceFilasO1_('Asignaciones', 'ticket_id').get(...) || []) : ...`, lo cual lanza `TypeError` siempre porque `obtenerIndiceFilasO1_` devuelve un objeto plano `{ [id]: rowNumber }` y no un `Map` de filas.
- **Cambio exacto:** Reemplazar la obtención de `asigsRec` dentro de `if (String(ticket.estado || '').trim().toUpperCase() === 'CERRADO')` por lectura directa del arreglo de asignaciones del ticket:
  ```js
  const asigsRec = (rows_('Asignaciones') || []).filter(a => a && String(a.ticket_id || '').trim() === String(ticket.ticket_id || '').trim());
  ```
- **Criterio de éxito:** Sin llamadas `.get(` sobre `obtenerIndiceFilasO1_` en `Tickets_Service.gs` y sintaxis válida.

---

### [ ] Tarea 7: Evitar fallo out-of-bounds al agregar columna `ip_antena` en `Frecuencias_Nodos`
- **Archivo permitido:** `Modulo_Frecuencias.gs`
- **Funciones afectadas:** `asegurarHojaFrecuencias_` y `guardarFrecuenciaNodo`
- **Problema actual:** Ambas escriben `'ip_antena'` en `nuevaCol` / `cols.length + 1` sin validar si `sh.getMaxColumns()` dispone de esa columna.
- **Cambio exacto:** Antes de `sh.getRange(1, nuevaCol).setValue('ip_antena')` en `asegurarHojaFrecuencias_` y de `sh.getRange(1, cols.length + 1).setValue('ip_antena')` en `guardarFrecuenciaNodo`, agregar:
  ```js
  if (sh.getMaxColumns() < nuevaCol) sh.insertColumnsAfter(sh.getMaxColumns(), nuevaCol - sh.getMaxColumns());
  ```
  (usando `cols.length + 1` en `guardarFrecuenciaNodo`).
- **Criterio de éxito:** Expansión segura de columnas en ambos puntos sin cambiar encabezados ni firmas.

---

### [ ] Tarea 8: Proteger resolución de `tipo_entidad` en tickets legacy durante `editarTicket`
- **Archivo permitido:** `Tickets_Service.gs`
- **Función afectada:** `editarTicket`
- **Problema actual:** `nuevoTipoEntidad` usa `String(payload.tipoEntidad || t.tipo_entidad || 'CLIENTE')` y compara contra `String(t.tipo_entidad || '')`. Si un ticket legacy de Escuela o Infraestructura tiene `t.tipo_entidad` vacío y `PROGRAMACION` edita `personalRequerido`, intenta buscar su ID en `Clientes` y falla.
- **Cambio exacto:**
  1. Calcular `const tipoEntActual = String(t.tipo_entidad || tipoTicketInferido_(t) || 'CLIENTE').trim().toUpperCase();`.
  2. Definir `const nuevoTipoEntidad = esInternoTarget ? 'INTERNO' : String(payload.tipoEntidad || tipoEntActual).trim().toUpperCase();`.
  3. Evaluar `cambioEntEdit` comparando `nuevoTipoEntidad !== tipoEntActual` (o cambio real en `entidad_id`).
- **Criterio de éxito:** Editar `personalRequerido` como `PROGRAMACION` en tickets legacy no dispara búsqueda errónea de entidad ni rompe compatibilidad.

---

### [ ] Tarea 9: Evitar purga innecesaria de caché O(1) y borrado cruzado de sesión activa
- **Archivo permitido:** `Seguridad_Sesion.gs`
- **Funciones afectadas:** `obtenerUsuariosActivosSesion_` e `invalidarCacheUsuario_`
- **Problema actual:**
  1. `obtenerUsuariosActivosSesion_(forzarLive)` limpia `Usuarios` y `Tecnicos` incluso cuando `forzarLive` es `false`, descartando `CacheService` en arranques fríos, y lee `rows_('Tecnicos')` dos veces.
  2. `invalidarCacheUsuario_(email)` siempre asigna `_memUsuarioActivo_ = null`, incluso si el `email` modificado no corresponde al usuario en sesión.
- **Cambio exacto:**
  1. En `obtenerUsuariosActivosSesion_`, envolver `limpiarMemRowsCache_('Usuarios'); limpiarMemRowsCache_('Tecnicos');` dentro de `if (forzarLive) { ... }`, leer con `const fuenteUsr = forzarLive ? (rows_('Usuarios') || []) : (tableCachedO1_('Usuarios', 300) || []);` y `const fuenteTec = forzarLive ? (rows_('Tecnicos') || []) : (tableCachedO1_('Tecnicos', 300) || []);`, y reutilizar `fuenteTec` en ambos bucles de técnicos.
  2. En `invalidarCacheUsuario_(email)`, limpiar `_memUsuarioActivo_ = null` solo si `!email` o si `_memUsuarioActivo_ && String(_memUsuarioActivo_.email || '').trim().toLowerCase() === String(email).trim().toLowerCase()`.
- **Criterio de éxito:** Menor lectura redundante de `Tecnicos` y sesión activa preservada al editar terceros.

---

## FASE 3 · Frontend, RBAC Auditoría (`PROGRAMACION`) y UX Operativa

### [ ] Tarea 10: Corregir condición de dominio `ESCUELA` en cálculo de baremo del modal Stitch
- **Archivo permitido:** `FormKit_Core.js.html`
- **Función afectada:** `calcularPuntosMostrar` (dentro de `abrirModalNuevaOrdenStitch_`)
- **Problema actual:** Usa `if (st.tipo !== 'escuela')`, pero `st.tipo` solo vale `'entidad'` o `'interno'`, haciendo que las escuelas con tecnología Fibra/FTTH/GPON muestren `0.0 pt` en mantenimientos.
- **Cambio exacto:** Reemplazar `if (st.tipo !== 'escuela')` por `if (st.dominio !== 'ESCUELA')`.
- **Criterio de éxito:** Escuelas muestran 100% del baremo en el badge y payload optimista; clientes con Fibra mantienen la Regla #7 (0 pts en mantenimiento, valor completo en instalación).

---

### [ ] Tarea 11A: Habilitar permisos de Auditoría (Aprobar/Rechazar y Notificaciones) para `PROGRAMACION` en Backend
- **Archivos permitidos:** `Seguridad_Sesion.gs`, `Tickets_Service.gs`, `Notificaciones.gs`
- **Funciones afectadas:** `permisosDeRol_` (`Seguridad_Sesion.gs`), `aprobarTicketJefe` y `rechazarTicketJefe` (`Tickets_Service.gs`), `obtenerNotificacionesInApp` (`Notificaciones.gs`)
- **Cambio exacto:**
  1. En `Seguridad_Sesion.gs` (`permisosDeRol_`), cambiar `auditar: esAdm || jefatura,` por `auditar: esAdm || jefatura || logistica,`.
  2. En `Tickets_Service.gs` (`aprobarTicketJefe`), cambiar `permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC'])` por `permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION'])`.
  3. En `Tickets_Service.gs` (`rechazarTicketJefe`), cambiar `permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC'])` por `permitir_(['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION'])`.
  4. En `Notificaciones.gs` (`obtenerNotificacionesInApp`), agregar `'PROGRAMACION'` en las dos validaciones de rol para alertas de estado `AUDITAR` (bloque `C) ENVIADO A AUDITORÍA` y escaneo de tickets vivos `if (estU === 'AUDITAR' ...)`).
- **Criterio de éxito:** `PROGRAMACION` queda autorizado en backend para aprobar, rechazar y recibir alertas In-App de órdenes en estado `Auditar`, manteniendo intacto el candado de `editarTicket` y el tope de baremo (`u.rol !== 'ADMIN'`).

---

### [ ] Tarea 11B: Habilitar controles completos de Auditoría (Rechazar, Lote y SmartHub) para `PROGRAMACION` en Frontend
- **Archivos permitidos:** `UI_TicketCard.html`, `Views_Auditoria.html`, `Views_SmartHub.html`
- **Funciones afectadas:** `renderizarTicketCardUniversal_` (`UI_TicketCard.html`), `vistaAuditoria` y `aprobarYCerrarUI` (`Views_Auditoria.html`), `renderizarSmartHubModalHtml_` (`Views_SmartHub.html`)
- **Cambio exacto:**
  1. En `UI_TicketCard.html` (`renderizarTicketCardUniversal_`):
     - En `contexto === 'auditoria'`, incluir `'PROGRAMACION'` en la condición del botón `Rechazar`: `['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION'].includes(rolCard_)`.
     - En la condición del checkbox de selección masiva (`isAud`), incluir `'PROGRAMACION'`: `(isAud && ['JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION'].includes(rolCard_))`.
  2. En `Views_Auditoria.html`:
     - En `vistaAuditoria`, cambiar `const puedeAprobarLoteAud_ = ['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rolAud_);` por `['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION']`.
     - En `aprobarYCerrarUI`, cambiar `const puedeRechazarDesdeAprob = ['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rolAudModal);` por `['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION']`.
  3. En `Views_SmartHub.html` (`renderizarSmartHubModalHtml_`), dentro de `else if (t.estado === 'Auditar')`, cambiar `if (['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC'].includes(rol))` por `if (['ADMIN', 'JEFE_SOPORTE', 'JEFE_NOC', 'PROGRAMACION'].includes(rol))`.
- **Criterio de éxito:** Con rol `PROGRAMACION`, las tarjetas de Auditoría, el botón `Aprobar Lote`, el modal de aprobación (`Rechazar con Nota`) y el panel SmartHub muestran y ejecutan aprobar y rechazar sin errores de permisos.

---

### [ ] Tarea 12: Retirar botón temporal huérfano `"Reiniciar a 0"` en Mesa de Tickets
- **Archivo permitido:** `Views_Dashboard.html`
- **Funciones afectadas:** `renderizarDashboardShellHtml_` y `confirmarReinicioTicketsCeroAdmin_`
- **Problema actual:** El encabezado de Mesa de Tickets renderiza `#btnReiniciarTicketsCeroTemp` para `ADMIN` apuntando a `reiniciarHistorialTicketsCeroApi`, función inexistente en runtime y fuera de `API_PUBLICA_`.
- **Cambio exacto:**
  1. Eliminar el bloque condicional del botón `#btnReiniciarTicketsCeroTemp` en `renderizarDashboardShellHtml_`.
  2. Eliminar la función `confirmarReinicioTicketsCeroAdmin_` y su exportación `window.confirmarReinicioTicketsCeroAdmin_ = ...`.
- **Criterio de éxito:** Cero referencias a `reiniciarHistorialTicketsCeroApi` o `btnReiniciarTicketsCeroTemp` en `Views_Dashboard.html` y sintaxis JS válida.

---

### [ ] Tarea 13: Corregir sincronización real (`Sync`) y persistencia SWR en Frecuencias RF
- **Archivo permitido:** `Views_Frecuencias.html`
- **Funciones afectadas:** `cargarResumenNodosRF_`, `recargarFrecuenciasDesdeHoja_`, `guardarFrecuenciaNodoUI` y `programarPrecargaRF_`
- **Problema actual:** `recargarFrecuenciasDesdeHoja_` lee de `window.apiCache` sin invalidar caché; `frecuencias_nodos` nunca se guarda en `TeleOpsStore`; tras guardar un enlace no se invalida `frecuencias_nodos`.
- **Cambio exacto:**
  1. En `cargarResumenNodosRF_`, justo tras validar `if (!res || !res.ok)`, persistir en SWR:
     ```js
     if (typeof TeleOpsStore !== 'undefined' && typeof TeleOpsStore.setDomain === 'function') {
       TeleOpsStore.setDomain('frecuencias_nodos', res, false);
     }
     ```
  2. En `programarPrecargaRF_`, encadenar `.then(res => { if (res && res.ok && typeof TeleOpsStore !== 'undefined' && typeof TeleOpsStore.setDomain === 'function') TeleOpsStore.setDomain('frecuencias_nodos', res, false); })`.
  3. En `recargarFrecuenciasDesdeHoja_`, antes de llamar a `cargarResumenNodosRF_`, invalidar `window.apiCache` (`obtenerResumenNodosFrecuencias` y `obtenerFrecuenciasPorNodo`) y `TeleOpsStore.invalidateDomain('frecuencias')`.
  4. En `guardarFrecuenciaNodoUI`, tras guardar con éxito, llamar `TeleOpsStore.invalidateDomain('frecuencias_nodos')`.
- **Criterio de éxito:** El botón Sync trae datos frescos de Google Sheets y el SWR del resumen de torres se hidrata correctamente en aperturas posteriores.

---

### [ ] Tarea 14: Alinear badges de eventos reales en Traza y Bitácora Global de Programación
- **Archivo permitido:** `Views_Programacion.html`
- **Funciones afectadas:** `verTrazaDespachoTicket` y `alternarBitacoraDespacho_`
- **Problema actual:** `badgeEvento` solo reconoce nombres legados (`CONFIRMACION_VISITA`, `NOVEDAD_VISITA`) y omite los eventos reales que persiste el backend (`VISITA_CONFIRMADA`, `VISITA_NOVEDAD`, `REPROGRAMADO`, `RECHAZO_DOCUMENTAL`, `RECHAZO_ACTIVIDAD_INCOMPLETA`, `FALTA_MATERIAL`, `CIERRE_JORNADA_7PM`, `AUDITORIA_SOLICITADA`).
- **Cambio exacto:** Actualizar `badgeEvento` en ambas funciones para mapear:
  - **Despacho/Agenda:** `PROGRAMADO`, `REPROGRAMADO`, `ASIGNACION`, `PROGRAMACION`
  - **Confirmada:** `VISITA_CONFIRMADA`, `CONFIRMACION_VISITA`, `CONFIRMADA`, `CONFIRMACION`
  - **Novedad/Pospuesta:** `VISITA_NOVEDAD`, `NOVEDAD_VISITA`, `NOVEDAD`, `POR CONFIRMAR`, `VISITA_PARCIAL_PENDIENTE`, `POSPOSICION_PREVENTIVA`, `CIERRE_JORNADA_7PM`
  - **Rechazo/Alerta:** `RECHAZO_AUDITORIA`, `RECHAZO`, `RECHAZO_REPROGRAMAR`, `RECHAZO_DOCUMENTAL`, `RECHAZO_EVIDENCIAS`, `RECHAZO_ACTIVIDAD_INCOMPLETA`, `FALTA_MATERIAL`, `FALTA_MATERIAL_BODEGA`
  - **Auditoría/Cierre:** `AUDITORIA_SOLICITADA`, `SUBSANACION_EVIDENCIAS`, `SUBSANACION`, `CIERRE`, `CIERRE_AUDITADO`, `AUDITORIA_APROBADA`, `APROBADO`
- **Criterio de éxito:** Todos los eventos emitidos por `Programacion.gs`, `Tickets_Service.gs` y `Modulo_Bodega.gs` muestran su badge semántico correcto.

---

### [ ] Tarea 15: Corregir dotación requerida y stepper de estados extendidos en SmartHub
- **Archivo permitido:** `Views_SmartHub.html`
- **Funciones afectadas:** `renderizarSmartHubModalHtml_` y `renderizarStepperCicloVida_`
- **Problema actual:**
  1. `const tecReq = t.tecnicos_requeridos || 1;` ignora `t.personal_requerido` y muestra siempre `1 Requerido`.
  2. `renderizarStepperCicloVida_` colapsa estados extendidos (`PENDIENTE_REPROGRAMACION`, `REVISOR_SOPORTE`, `DEBUILT_PENDIENTE`, `EN_ESPERA`, `POSPONER`) al paso `0` (`Creado`).
- **Cambio exacto:**
  1. En `renderizarSmartHubModalHtml_`, reemplazar `const tecReq = t.tecnicos_requeridos || 1;` por `const tecReq = Math.max(1, Number(t.personal_requerido || t.tecnicos_requeridos || 1));`.
  2. En `renderizarStepperCicloVida_`, mapear los estados extendidos antes del fallback a `0`:
     - `PENDIENTE_REPROGRAMACION`, `EN_ESPERA`, `POSPONER` → índice `2` (`Pendiente`).
     - `REVISOR_SOPORTE`, `DEBUILT_PENDIENTE` → índice `3` (`Auditar`).
     - Mostrar la etiqueta legible del estado real junto al indicador móvil cuando el estado sea extendido.
- **Criterio de éxito:** SmartHub refleja el `personal_requerido` real y posiciona correctamente el stepper en todos los estados de `WORKFLOW`.

---

### [ ] Tarea 16: Eliminar spinner infinito offline/rehidratado y filtrar ID ficticio `TEC_LOCAL` en SmartHub
- **Archivo permitido:** `Views_SmartHub.html`
- **Funciones afectadas:** `renderizarSmartHubModalHtml_`, `abrirSmartHub` y `abrirModalCerrar`
- **Problema actual:**
  1. En modo offline, `#smarthub-timeline-full-container` queda en spinner infinito y `#btnEventosBadgeSmartHub` en `"... eventos"`. Si `t.historial` ya está presente en memoria, igualmente renderiza spinner.
  2. `resolverTecLocalPorNombre_` asigna `id: 'TEC_LOCAL'` cuando no halla coincidencia en catálogo, lo que hace fallar `cerrarTicket` para `ADMIN`.
- **Cambio exacto:**
  1. En `renderizarSmartHubModalHtml_`, si `Array.isArray(t.historial) && t.historial.length`, inyectar directamente `renderizarTimelineHistorialHtml_(t.historial, t)` dentro de `#smarthub-timeline-full-container`.
  2. En `abrirSmartHub`, dentro de `if (typeof estaOffline_ === 'function' && estaOffline_())`, renderizar en `#smarthub-timeline-full-container` el historial disponible (`t.historial || []`) o un aviso claro de modo offline y actualizar `#btnEventosBadgeSmartHub` antes de hacer `return`.
  3. En `abrirModalCerrar`, filtrar cualquier ID `'TEC_LOCAL'` antes de enviar `tecnicoIds` en `payload` (enviando solo IDs reales o `undefined` para que el backend resuelva por `Asignaciones` en O(1)).
- **Criterio de éxito:** Cero spinners colgados offline en SmartHub y cierre administrativo sin rechazos por `'TEC_LOCAL'`.

---

## Plantilla de Disparo para Antigravity IDE → OpenCode (`cost=0`)

Copia y pega este prompt cambiando únicamente el número de tarea (`X`):

```text
Sigue estrictamente GEMINI.md. Ejecuta SOLO la Tarea X de PLAN.md delegando la edición a opencode.cmd run --agent worker con < nul, revisa sintaxis con reviewer y valida únicamente git diff. Entrega un reporte de máximo 5 líneas.
```

## Cierre y Despliegue (al completar bloques)

```powershell
# 1. Revisar cambios finales
git status -s
git diff --stat

# 2. Subir a Google Apps Script
npx.cmd @google/clasp push --force

# 3. Verificar en navegador (0 errores de consola + probar rol PROGRAMACION en Auditoría)
```


---

## Iteración 1 · Pulido Integral y Cero Fallos (Completada · v192)

- [x] **Tarea 1 — Blindaje de rollback optimista:**
  - `App_Core.js.html`: `patchDomainItem` y `optimisticMutate` guardan `prevItemRef`/`prevItemSnap` para restaurar en sitio referencias compartidas al fallar `api()`.
  - `Views_Programacion.html`: `abrirModalProgramar` / `revertirProgUI_` restaura el ticket vivo en `programacionState_.dataCache.tickets` y re-vincula `dataCache` con `TeleOpsStore.getDomain('programacion')`.
  - `Views_Combustible.html`: `enviarKmInicialFlota_` y `enviarKmFinalFlota_` restauran el vehículo en `flotaState.vehiculos` en `onRollback` (incluyendo limpieza de `_optimisticKm`) y re-renderizan KPIs y tarjetas.
- [x] **Tarea 2 — Estados extendidos legibles y auditoría de escapado HTML:**
  - `App_Core.js.html`: añadido helper global `formatearEstadoLegible_` (`window.formatearEstadoLegible_`).
  - `Views_SmartHub.html`, `Views_Programacion.html`, `Views_Auditoria.html`, `Views_Dashboard.html`: sustituidas etiquetas crudas con guiones bajos (`PENDIENTE_REPROGRAMACION`, `REVISOR_SOPORTE`, `DEBUILT_PENDIENTE`, `EN_ESPERA`, `POSPONER`) por texto legible escapado; 0 atributos `onclick`/`title`/`data-*` sin escape.
- [x] **Tarea 3 — Documentación, limpieza y despliegue:**
  - `git status -s` limpio de archivos temporales; suites `ronda1_front.mjs` (7/7), `ronda1_back.mjs` (16/16) y `ronda_auditoria_v190.mjs` (6/6) aprobadas con 0 fallos.


---

## Iteración 2: Modales Secundarios, Notificaciones y Paridad Visual (`@193`) — Completada
- **[x] Tarea 1 (`Views_Programacion.html`):** Normalización NFD + case-insensitive de prioridad (`Crítica`, `Alta`, `Media`, `Baja`) en `renderizarModalProgramarHtml` con badges y colores alineados a SmartHub/Dashboard (sin clases CSS nuevas ni colisiones globales).
- **[x] Tarea 2 (`UI_CentroNotificaciones.html`, `Views_Bodega.html`, `UI_TicketCard.html`):** `formatearEstadoLegible_` aplicado en estado de notificaciones, modal/toast de falta de material en Bodega y fallback de `UI_TicketCard.html` (`Views_Reportes.html` auditado sin estados crudos de ticket).
- **[x] Tarea 3 (`UI_CentroNotificaciones.html`, `UI_MiniMapa.html`):**
  - Notificaciones: guardia offline (`navigator.onLine` / `estaOffline_`), bloqueo in-flight (`_notifCargando_`), cooldown de 3s en `toggle`, recuperación en `finally` para evitar placeholder colgado, no-op en marcar leídas vacías/duplicadas y guard global `window.__teleopsNotifPollInterval_`.
  - Mini-Mapa: validación estricta de coordenadas (`Number.isFinite`, rangos `[-90,90]`/`[-180,180]`, rechazo `0,0` y `NaN` sin romper `0` válido), limpieza previa de `_miniMapInstance` y `_leaflet_id`, cancelación de timers de `invalidateSize`/`openPopup` con identidad `mapRef`, y guardia post-`await fetch` en `trazarRutaSugeridaMiniMapa_` con `clearTimeout` en `finally`.
- **Validación:** `ronda1_front.mjs` (7/7, `missingCssCount: 0`, `dupConstLet: []`), `ronda1_back.mjs` (16/16), `ronda_auditoria_v190.mjs` (6/6).


---

## Iteración 3: Optimización de Carga (Auditoría, Gasolina y Puntos) (`@194`) — Completada
- **[x] Tarea 1 (`Views_Auditoria.html`):** Eliminado `api('listarProgramacion')` de `vistaAuditoria` (1 solo RPC `listarTicketsPaginado`); `auditoriaAsignacionesCache_` se construye desde campos enriquecidos del ticket con fallback a `TeleOpsStore.getDomain('programacion')`, y los tickets se persisten con `TeleOpsStore.upsertTickets` + `TeleOpsStore.setDomain('auditoria', ..., true)`.
- **[x] Tarea 2 (`Modulo_Combustible.gs`, `App_Core.js.html`):** Caché consolidada en `CacheService` para `obtenerDatosInicialesFlota` (`flota_init_<ver>_<hoy>_<flag>`, TTL 180s, invalidación automática vía `flota_ver_v1` en `publicarEstadoFlotaTrasMutacion_`/`invalidarCacheFlota_`), y `FUNCIONES_CACHEABLES.obtenerDatosInicialesFlota` elevado de `20s` a `120s`.
- **[x] Tarea 3 (`Catalogos_Admin.gs`):** Fast-path O(1) para fechas ISO (`^\d{4}-\d{2}-\d{2}`) sin instanciar `Date`/`Utilities.formatDate` y pre-filtro O(1) por `row.mes === mesObjetivo` en `calcularAcumuladoPuntosReporte_` y `detalleLiquidacionTecnico`.
- **[x] Tarea 4 (`App_Core.js.html`):** Precarga silenciosa (`programarPrecargaSilenciosaPorRol_`, 3.5s post-boot, solo online) en `TeleOpsStore` por rol para Auditoría, Flota y Puntos del mes actual.
- **Validación:** `ronda1_front.mjs` (7/7, `missingCssCount: 0`, `dupConstLet: []`), `ronda1_back.mjs` (16/16), `ronda_auditoria_v190.mjs` (6/6), `bench_stress_despues.mjs` (0 regresiones: Auditoría `0.86ms`, ReportePuntos warm `0.86ms`).


---

## Iteración 2: Modales Secundarios, Notificaciones y Paridad Visual (`@193`) — Completada
- **[x] Tarea 1 (`Views_Programacion.html`):** Normalización NFD + case-insensitive de prioridad (`Crítica`, `Alta`, `Media`, `Baja`) en `renderizarModalProgramarHtml` con badges y colores alineados a SmartHub/Dashboard (sin clases CSS nuevas ni colisiones globales).
- **[x] Tarea 2 (`UI_CentroNotificaciones.html`, `Views_Bodega.html`, `UI_TicketCard.html`):** `formatearEstadoLegible_` aplicado en estado de notificaciones, modal/toast de falta de material en Bodega y fallback de `UI_TicketCard.html` (`Views_Reportes.html` auditado sin estados crudos de ticket).
- **[x] Tarea 3 (`UI_CentroNotificaciones.html`, `UI_MiniMapa.html`):**
  - Notificaciones: guardia offline (`navigator.onLine` / `estaOffline_`), bloqueo in-flight (`_notifCargando_`), cooldown de 3s en `toggle`, recuperación en `finally` para evitar placeholder colgado, no-op en marcar leídas vacías/duplicadas y guard global `window.__teleopsNotifPollInterval_`.
  - Mini-Mapa: validación estricta de coordenadas (`Number.isFinite`, rangos `[-90,90]`/`[-180,180]`, rechazo `0,0` y `NaN` sin romper `0` válido), limpieza previa de `_miniMapInstance` y `_leaflet_id`, cancelación de timers de `invalidateSize`/`openPopup` con identidad `mapRef`, y guardia post-`await fetch` en `trazarRutaSugeridaMiniMapa_` con `clearTimeout` en `finally`.
- **Validación:** `ronda1_front.mjs` (7/7, `missingCssCount: 0`, `dupConstLet: []`), `ronda1_back.mjs` (16/16), `ronda_auditoria_v190.mjs` (6/6).


---

## Iteración 3: Optimización de Carga (Auditoría, Gasolina y Puntos) (`@194`) — Completada
- **[x] Tarea 1 (`Views_Auditoria.html`):** Eliminado `api('listarProgramacion')` de `vistaAuditoria` (1 solo RPC `listarTicketsPaginado`); `auditoriaAsignacionesCache_` se construye desde campos enriquecidos del ticket con fallback a `TeleOpsStore.getDomain('programacion')`, y los tickets se persisten con `TeleOpsStore.upsertTickets` + `TeleOpsStore.setDomain('auditoria', ..., true)`.
- **[x] Tarea 2 (`Modulo_Combustible.gs`, `App_Core.js.html`):** Caché consolidada en `CacheService` para `obtenerDatosInicialesFlota` (`flota_init_<ver>_<hoy>_<flag>`, TTL 180s, invalidación automática vía `flota_ver_v1` en `publicarEstadoFlotaTrasMutacion_`/`invalidarCacheFlota_`), y `FUNCIONES_CACHEABLES.obtenerDatosInicialesFlota` elevado de `20s` a `120s`.
- **[x] Tarea 3 (`Catalogos_Admin.gs`):** Fast-path O(1) para fechas ISO (`^\d{4}-\d{2}-\d{2}`) sin instanciar `Date`/`Utilities.formatDate` y pre-filtro O(1) por `row.mes === mesObjetivo` en `calcularAcumuladoPuntosReporte_` y `detalleLiquidacionTecnico`.
- **[x] Tarea 4 (`App_Core.js.html`):** Precarga silenciosa (`programarPrecargaSilenciosaPorRol_`, 3.5s post-boot, solo online) en `TeleOpsStore` por rol para Auditoría, Flota y Puntos del mes actual.
- **Validación:** `ronda1_front.mjs` (7/7, `missingCssCount: 0`, `dupConstLet: []`), `ronda1_back.mjs` (16/16), `ronda_auditoria_v190.mjs` (6/6), `bench_stress_despues.mjs` (0 regresiones: Auditoría `0.86ms`, ReportePuntos warm `0.86ms`).


---

## Iteración 4: Blindaje SWR Final, CRUDs y Cierre Documental (`@195`) — Completada
- **[x] Tarea 1 (`App_Core.js.html`):** Invalidación automática del dominio SWR `'auditoria'` en `TeleOpsStore` siempre que `invalidarLista` incluya `'listarTicketsPaginado'` o `'listarProgramacion'`.
- **[x] Tarea 2 (`FormKit_Core.js.html`, `Views_Admin.html`):** Limpieza inmediata de mensajes de validación SweetAlert (`Swal.resetValidationMessage()`) en `alCambiar`, y bloqueo in-flight por registro (`window.__adminMutandoIds_`) en `bajaAdmin`, `activarAdmin` y `mutarEstadoEntidadAdminO1_` para evitar mutaciones duplicadas por doble clic.
- **[x] Tarea 3 (`README.md`, `docs/PENDIENTES.md`, `PLAN.md`):** Documentación operativa sincronizada con `@195`, Wave 19 marcada como completada, permisos completos de `PROGRAMACION` en Auditoría y optimizaciones `@191`–`@195` registradas.
- **Validación:** `ronda1_front.mjs` (7/7, `missingCssCount: 0`, `dupConstLet: []`), `ronda1_back.mjs` (16/16), `ronda_auditoria_v190.mjs` (6/6).


---

## Iteración 6: Optimización de BD y Retención de Logs (`@196`) — Completada
- **[x] Tarea 1 (`Tickets_Service.gs`):** `ejecutarArchivadoTrimestral_interno_` archiva además logs de Flota (`Control_Kilometraje`, `Control_Combustible`) mayores a `diasLimite` (90d) hacia `Registro_Cambios_Historico` y purga filas de `Notificaciones_Log` mayores a 60 días por bloques contiguos.
- **[x] Tarea 2 (`Core.gs`):** Añadidas utilidades `diagnosticarSaludBD_()` (dimensiones, filtros nativos, fórmulas y columnas faltantes vs `HEADERS`) y `compactarHojasBD_()` (bajo `conLock_`, margen +50 filas después de `lastRow` y remoción de filtros en hojas transaccionales), ambas protegidas por `permitir_(['ADMIN'])`.
- **[x] Tarea 3 (`Core.gs`):** Blindado `rows_(n)` recortando columnas fantasma con encabezados vacíos al final de la fila 1 antes de leer el rango de datos (`sh.getRange(2, 1, lr - 1, lcReal)`), manteniendo 0 llamadas `getDataRange(`.
- **Validación:** `ronda1_back.mjs` (16/16), `ronda_auditoria_v190.mjs` (6/6), `test_estados_back.mjs` (8/8).
