# 📦 Módulo Bodega (Inventario / Despachos) — Especificación de Implementación

> **Estado:** ✅ 100% Implementado, Desplegado y Verificado en Navegador (v8.9).
> **Alcance del documento:** Todo lo necesario para implementar el rol y módulo **BODEGA** en el Sistema de Gestión de Tickets (GAS + Google Sheets + HtmlService).
> **Última actualización:** 2026-11-03

---

## 1. Objetivo del módulo

Incorporar un nuevo rol **BODEGA** cuya función es gestionar el **inventario y los despachos** de material a los técnicos.

El módulo responde a dos preguntas operativas:

1. **¿Qué material necesitan las cuadrillas mañana?** (vista consolidada).
2. **¿De qué ticket proviene cada necesidad de material?** (trazabilidad / auditoría).

Y una acción operativa:

3. **Reportar ausencia de material** de un ticket agendado, solicitando su reprogramación.

**Principio rector:** máxima reutilización de infraestructura existente (Tarjeta Global, flujo de novedad, ORM de Sheets) y mínima superficie de riesgo (rol casi de solo lectura).

---

## 2. Requerimientos funcionales

| ID | Requerimiento | Descripción |
|---|---|---|
| RF-01 | Visualización de tickets con material | Ver qué materiales se pidieron en cada ticket (actividad). |
| RF-02 | Filtro principal "siguiente día" | Por defecto muestra los tickets agendados para **mañana**. |
| RF-03 | Historial | Consulta de tickets antiguos por **rango libre de fechas**. |
| RF-04 | Interfaz restringida | Bodega SOLO ve: **técnico asignado**, **material solicitado** y **propósito/motivo**. |
| RF-05 | Reutilización de componente | Usar obligatoriamente la **"Tarjeta Global"** (Tarjeta Universal). |
| RF-06 | Switch de agrupación | Alternar vista **Por Técnico** / **Por Ticket** (en UI y en correo). |
| RF-07 | Correos de material | **(a) Correo por ticket** al programarse la actividad (inmediato, a **Técnico + Bodega**) y **(b) digest global** con todo el material del día siguiente, enviado **un día antes**. |
| RF-08 | Toggle personal de correos | Interruptor ON/OFF por usuario Bodega. |
| RF-09 | Reportar ausencia de material | Acción manual que solicita reprogramación y notifica por correo. |
| RF-10 | Delegación de destinatarios | ADMIN define qué **roles** reciben el correo de ausencia de material. |

---

## 3. Decisiones de diseño (congeladas)

| # | Tema | Decisión |
|---|---|---|
| D-01 | Propósito/motivo | `actividad_nombre` + `descripcion` del ticket (sin campo nuevo). |
| D-02 | Momento del correo | **(a) Por ticket:** inmediato al programar la actividad (**Técnico + Bodega**). **(b) Digest global:** un día antes de la actividad. |
| D-03 | Formato del correo | **Un solo correo consolidado** (digest), doble vista técnico + ticket. |
| D-04 | Hora del digest | **6:00 PM** principal + **10:00 PM** rescate (solo si hay novedades). |
| D-05 | Toggle de preferencia | **Columna** en la hoja `Usuarios`. |
| D-06 | Alcance del rol | Solo lectura + **una** acción (reportar falta de material). |
| D-07 | Alcance de la vista | Solo tickets **agendados** (default mañana + historial por rango). |
| D-08 | Multi-bodega | **Una sola bodega central** (sin filtro por sede). |
| D-09 | Día sin material | **No se envía** correo. |
| D-10 | Adjuntos | **No** (solo cuerpo del correo). |
| D-11 | Destinatarios del digest global | **Todos los involucrados:** Técnicos, Bodega, jefaturas y Programación (con toggle `SI`). |
| D-12 | Efecto de falta de material | Ticket pasa a **`PENDIENTE_REPROGRAMACION`**. |
| D-13 | Estados válidos para reportar | Solo tickets en estado **`Programado`**. |
| D-14 | Motivo de falta de material | **Texto libre obligatorio**. |
| D-15 | Destinatarios de la alerta | **Por rol**: todos los usuarios activos de los roles habilitados. |
| D-16 | Menú del rol BODEGA | **Únicamente** su vista "Bodega · Despachos". |
| D-17 | Switch en la vista | **Sí**, incluir Por Técnico / Por Ticket. |
| D-18 | Historial | **Rango libre** con filtro de fechas. |

---

## 4. Arquitectura funcional

```text
┌──────────────────────────────────────────────┐
│  MENÚ (rol BODEGA)                            │
│  └─ 🏬 Bodega · Despachos   ← ÚNICA VISTA     │
│     (todas las demás vistas ocultas por rol)  │
└───────────────────┬───────────────────────────┘
                    ▼
   ┌────────────────────────────────────────────────────────┐
   │ VISTA BODEGA                                           │
   │  Filtro por fechas [ Hoy | MAÑANA (default) | rango ]  │
   │  Switch:  [ Por Técnico ]  [ Por Ticket ]              │
   │  ┌──────────────────────────────────────────────────┐  │
   │  │ Tarjeta Global (contexto 'bodega')               │  │
   │  │  #OR-0011  🎯 Instalación FTTH   👷 Juan Pérez   │  │
   │  │  📦 Cable UTP x2 · Conector RJ45 x20             │  │
   │  │  ⚠️ [Reportar falta de material]                 │  │
   │  └──────────────────────────────────────────────────┘  │
   └────────────────────────────────────────────────────────┘
```

**Seguridad:** el backend **proyecta los campos** (DTO cerrado). Aunque `ejecutarApi` permite invocar funciones por nombre, el endpoint de Bodega valida rol y jamás retorna teléfono, GPS, puntos ni evidencias.

---

## 5. Modelo de datos (impacto en Google Sheets)

```text
 Usuarios                      Tickets                     Asignaciones
 ┌──────────────────────────┐  ┌────────────────────────┐  ┌──────────────────────────┐
 │ email                    │  │ ticket_id              │  │ ticket_id                │
 │ nombre                   │  │ materiales  (JSON)     │  │ evento ← +FALTA_MATERIAL │
 │ rol  ← +'BODEGA'         │  │ descripcion            │  │ fecha_programada         │
 │ activo                   │  │ actividad_nombre       │  │ tecnico_nombre           │
 │ fecha_creacion           │  │ estado                 │  │ estado_visita            │
 │ +alerta_material_email   │  │ prioridad              │  │ observacion (motivo)     │
 └──────────────────────────┘  └────────────────────────┘  └──────────────────────────┘

 🆕 Config_Notificaciones (clave-valor)          🆕 Notificaciones_Log
 ┌──────────────────────────────┬────────────┐  ┌──────────────────────────┐
 │ notif_falta_material_roles   │ PROGRAM…   │  │ notif_id                 │
 │ notif_falta_material_activa  │ SI         │  │ tipo  DIGEST | AUSENCIA  │
 │ (fecha_actualizacion, actualizado_por)     │  │ clave (digest_YYYY-MM-DD)│
 └──────────────────────────────┴────────────┘  │ ticket_id, destinatario  │
                                                 │ estado, fecha_envio      │
                                                 │ detalle_error            │
                                                 └──────────────────────────┘
```

### 5.1 Cambios concretos

| Objeto | Cambio | Archivo / Nota |
|---|---|---|
| `ROLES` | Añadir `'BODEGA'` | [Core.gs L12](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L12) — **bloqueante** para autenticación. |
| `Usuarios` (`HEADERS`) | Añadir columna `alerta_material_email` (`SI`/`NO`) | [Core.gs HEADERS](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L49-L60). |
| `Config_Notificaciones` | Nueva hoja clave-valor | Se autocrea al registrarla en `HEADERS`. |
| `Notificaciones_Log` | Nueva hoja de idempotencia/auditoría de correos | Idem. |
| `Asignaciones` | Nuevo valor de evento `FALTA_MATERIAL` (sin cambio de estructura) | Respeta la regla append-only. |
| `Tickets` | **Sin columnas nuevas** | Reutiliza `estado`, `descripcion`, `materiales`. |

> La migración de esquema es automática: `actualizarBaseDeDatos()` en [Migraciones_Schema.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Migraciones_Schema.gs#L189-L256) crea hojas y columnas faltantes a partir de `HEADERS`.

### 5.2 Formato del campo `Tickets.materiales`

Array JSON con la forma:

```json
[ { "id": "MAT-0001", "nombre": "Cable UTP Cat6", "cantidad": 3 } ]
```

Se genera en [FormKit_TicketsWidgets.js.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/FormKit_TicketsWidgets.js.html#L460-L471) y se persiste en [Tickets_Operaciones.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_Operaciones.gs#L62). El join con el catálogo `Materiales` aporta `unidad`, `marca`, `referencia`.

---

## 6. Flujo de datos — Tarjeta Global restringida

```text
Bodega ──api('listarTicketsBodega', {rango})──► BACKEND
                                                 │ permitir_(['BODEGA','ADMIN'])
                                                 │ Asignaciones → última asignación por ticket
                                                 │ filtrar por fecha_programada ∈ rango (default hoy+1)
                                                 │ Tickets → JSON.parse(materiales) → join Materiales
                                                 │ PROYECTAR SOLO:
                                                 │   { ticket_id, tecnico_nombre, fecha/hora,
                                                 │     materiales:[{nombre,cantidad,unidad}],
                                                 │     proposito }
                                                 ▼ serializarParaCliente_ + paginar
                                FRONTEND ◄── DTO restringido
                                    │
                                    ├─ switch 'Por Técnico' → agrupa y SUMA cantidades por técnico
                                    └─ switch 'Por Ticket'  → lista por ticket (trazabilidad)
                                    ▼
                     renderizarTicketCardUniversal_(dto, { contexto: 'bodega' })
```

### 6.1 Ajuste requerido en la Tarjeta Global

Función: [renderizarTicketCardUniversal_()](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/UI_TicketCard.html#L594)

- `opts.contexto` gana el valor `'bodega'`.
- Render reducido: `#ticket` · badge estado · 👷 técnico + 📅 fecha/hora · 📦 materiales · 🎯 propósito.
- **Se omiten:** teléfono, GPS/Mini-Mapa, puntos, evidencias, acciones de otros flujos.
- **Se añade:** botón "⚠️ Reportar falta de material".

> ⚠️ **Riesgo de tamaño:** [UI_TicketCard.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/UI_TicketCard.html) está cerca de 794 líneas. Para respetar el límite de **< 800 líneas**, extraer la rama `bodega` a un archivo propio (p. ej. `UI_TicketCard_Bodega.html`) e incluirlo en `Index.html`.

---

## 7. Arquitectura de notificaciones

### 7.0 Dos tipos de correo

```text
 (a) CORREO POR TICKET  ──► se dispara AL PROGRAMAR una actividad
     Destinatarios: Técnico asignado + Bodega
     Contenido:     el material de ESE ticket (una sola orden)

 (b) DIGEST GLOBAL      ──► se dispara UN DÍA ANTES (6:00 PM + rescate 10:00 PM)
     Destinatarios: Técnicos + Bodega + jefaturas + Programación
     Contenido:     TODO el material del día siguiente (vista técnico + ticket)
```

**Relación entre ambos correos (no se excluyen):**
- El correo **(a) por ticket** es **inmediato e individual** (al programar esa orden).
- El digest **(b)** es un **recordatorio consolidado**: **re-incluye TODOS** los tickets del día siguiente, **aunque ya hayan sido avisados** por el correo por ticket. **No excluye** lo ya notificado.
- **Reprogramación:** si se **reprograma** una actividad que **ya había sido avisada** por correo por ticket, se **re-envía un nuevo correo por ticket actualizado** (nuevos fecha/hora/técnicos) a **Técnico + Bodega**, además del **aviso de reprogramación a todos los involucrados** ([P-03](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/docs/PENDIENTES.md)).

### 7.1 Digest diario global (material del día siguiente)

```text
  Hoy (D0)                        Mañana (D1)              D2 / D3
     │                                 │                      │
     ├── 6:00 PM ──► digest(D1) ─────► visitas D1  ◄── se notifican un día antes
     └── 10:00 PM ─► rescate(D1) ────► ÷ solo tickets NUEVOS para D1 sin notificar
                                        (si no hay novedades, no envía)

Regla de envío:
  fecha_programada == (hoy + 1)
  ∧ ticket tiene materiales.length > 0
  ∧ estado ∉ { Cancelado, Cerrado }
  ∧ usuario activo de un rol involucrado ∧ alerta_material_email == SI
  ∧ no existe digest_YYYY-MM-DD ya enviado
  ── NO se excluye lo ya avisado por correo-por-ticket: el digest es RECORDATORIO
     y re-incluye TODOS los tickets del día siguiente.
```

**Cuerpo del correo (doble vista):**

```text
Asunto: [Bodega] Despacho de materiales — <día> DD/MM/AAAA · N técnicos · M ítems

=== 📦 RESUMEN DE DESPACHO POR TÉCNICO ===
 👷 Juan Pérez          (2 actividades)
      • Cable UTP Cat6 ........... x5  rollo
      • Conector RJ45 ............ x40 und
 👷 María Gómez         (1 actividad)
      • Router GPON .............. x1  und

=== 🧾 DETALLE POR TICKET ===
 #OR-0011 · Juan Pérez · 📅 DD/MM HH:MM
    🎯 Propósito: <actividad_nombre> — <descripcion>
    📦 Cable UTP Cat6 x2 · Conector RJ45 x20
 #OR-0012 · María Gómez · 📅 DD/MM HH:MM
    ...
```

**Regla de consolidación (Proyección A):** el mismo material se **suma** solo dentro del **mismo técnico**. Entre técnicos distintos no se mezcla (el despacho es por cuadrilla).

### 7.2 Alerta de ausencia de material (acción de Bodega)

```text
Bodega → [⚠️ Reportar falta de material] → motivo (texto libre obligatorio)
   → BACKEND (conLock_):
        1. permitir_(['BODEGA','ADMIN'])
        2. validar ticket existe y estado === 'Programado'
        3. append_('Asignaciones', { evento:'FALTA_MATERIAL',
              estado_visita:'Falta Material', observacion:motivo,
              fecha_programada/tecnico preservados })
        4. update_('Tickets', → estado 'PENDIENTE_REPROGRAMACION')
        5. audit_(...)
        6. correo INMEDIATO a roles habilitados en Config_Notificaciones
        7. invalidarCacheProgramacion_()
```

- **Reutiliza** el patrón de [marcarNovedadVisitaTicket()](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Programacion.gs#L411-L457). **No crear flujo paralelo.**
- `Programado → PENDIENTE_REPROGRAMACION` ya es una transición válida en el [WORKFLOW](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L15-L27).
- Al mover el ticket, sale automáticamente del despacho del día siguiente.

### 7.3 Toggle personal

```text
[ Interruptor "Recibir correos de despacho" ]
   ──api('guardarPreferenciaBodega', {alerta:true|false})──►
   update_/append_ en Usuarios.alerta_material_email + audit_
   → el digest lo respeta en el siguiente ciclo
```

### 7.4 Configuración por Admin (delegación de destinatarios)

- Panel dentro de **Administración**: casillas por rol (`ADMIN`, `SOPORTE`, `PROGRAMACION`, `JEFE_SOPORTE`, `BODEGA`).
- Persistido en `Config_Notificaciones` (clave `notif_falta_material_roles`).
- Destinatarios finales = usuarios **activos** con esos roles.

---

## 8. Casos de uso

| ID | Caso de uso | Actor | Resultado esperado |
|---|---|---|---|
| UC-01 | Ver despachos de mañana | Bodega | Tarjetas restringidas con técnico + material + propósito |
| UC-02 | Alternar Por Técnico / Por Ticket | Bodega | Dos agrupaciones del mismo dataset |
| UC-03 | Consultar historial por rango | Bodega | Tickets agendados en fechas pasadas |
| UC-04 | Reportar falta de material | Bodega | Ticket → `PENDIENTE_REPROGRAMACION` + correo |
| UC-05 | Recibir digest del día siguiente | Bodega (correo) | Material consolidado con doble vista |
| UC-06 | Activar/desactivar correos | Bodega | Preferencia persistida en `Usuarios` |
| UC-07 | Configurar roles destinatarios | Admin | `Config_Notificaciones` actualizado |
| UC-08 | Reagendar tras la solicitud | Programación | Nuevo registro en `Asignaciones` |
| UC-09 | Consultar material de un ticket puntual | Bodega | (Opcional) detalle restringido |

---

## 9. Cuellos de botella y riesgos

| Riesgo | Descripción | Mitigación |
|---|---|---|
| Fuga de datos | `ejecutarApi` permite invocar cualquier función | Proyección DTO en backend + `permitir_(['BODEGA','ADMIN'])` |
| Digest duplicado | Reintentos del trigger | `Notificaciones_Log` con clave `digest_YYYY-MM-DD` |
| Programación tardía | Ticket agendado para mañana después de las 6 PM | Pasada de rescate 10 PM (solo si hay novedades) |
| Cuota de correo | `MailApp` ~100–1500/día | Riesgo bajo (1 correo/día/usuario + alertas puntuales) |
| Contención LockService | Enviar correo dentro del lock de creación | El digest corre en trigger propio, fuera del lock |
| `JSON.parse` de materiales | Celdas vacías o malformadas | Parseo defensivo (try/catch) + caché del catálogo |
| `Asignaciones` grande | Append-only con historial extenso | Lectura única indexada (patrón de `listarTicketsPaginado`) |
| Límite 800 líneas | `UI_TicketCard.html` casi al tope | Extraer rama `bodega` a archivo propio |
| Colisión namespace GAS | Todo comparte `window` | Prefijo `bodega*`; evitar `const`/`let` de raíz conflictivos |
| Zona horaria | Cálculo de "mañana" | `Utilities.formatDate(..., America/Bogota)` como en `Programacion.gs` |
| Estado tras falta de material | Transición de estado | `Programado → PENDIENTE_REPROGRAMACION` ya validada |

---

## 10. Plan de implementación por fases

### FASE 1 — Identidad y acceso
- [x] Añadir `'BODEGA'` a `ROLES` en `Core.gs`.
- [x] Actualizar `sesion()` y `verificarUsuarioEmail()` (permisos del rol).
- [x] Añadir `roleStyles` para `BODEGA` en `Views_Auth_Perfiles.html`.
- [x] Ocultar **todas** las vistas y la bottom-nav para rol `BODEGA` en `construirNavegacion()`.
- [x] Agregar `nav-item` "Bodega · Despachos" (`data-view="bodega"`) en `Index.html`.
- [x] Registrar ruta `bodega` en el mapa `rutas` de `navegar()` (`App.js.html`).

### FASE 2 — Modelo de datos
- [x] Añadir `alerta_material_email` a `HEADERS.Usuarios`.
- [x] Registrar `Config_Notificaciones` y `Notificaciones_Log` en `HEADERS`.
- [x] Ejecutar `inicializarSistema()` / `actualizarBaseDeDatos()` para migrar.
- [x] Crear el usuario BODEGA de prueba en la hoja `Usuarios`.

### FASE 3 — Vista restringida (núcleo de valor)
- [x] Backend: `listarDespachosBodega(f)` con DTO cerrado y filtro default `hoy+1`.
- [x] Frontend: `vistaBodega()` con filtro de fechas y switch Por Técnico / Por Ticket.
- [x] Rama `contexto:'bodega'` en la Tarjeta Global (`UI_TicketCard.html`).
- [x] Acción "⚠️ Reportar falta de material" (llamada al backend).

### FASE 4 — Notificaciones
- [x] `reportarFaltaMaterial(ticketId, motivo)` (evento + estado + correo).
- [x] Trigger diario 6:00 PM: `digestMaterialesBodega_()` (`enviarDigestGlobal_(false)`).
- [x] Trigger de rescate 10:00 PM (`rescateDigestMaterialesBodega_()`).
- [x] `obtenerPreferenciaBodega()` / `guardarPreferenciaBodega()` + toggle UI.
- [x] Panel Admin de roles destinatarios (`Config_Notificaciones`).
- [x] Registro de envíos en `Notificaciones_Log`.

### FASE 5 — Verificación obligatoria en navegador
- [x] `clasp push --force` tras cada cambio en `.gs`/`.html`.
- [x] Smoke test transversal: Mesa de Tickets, Programación, SmartHub, Auditoría y **Bodega**.
- [x] Consola sin errores (`SyntaxError`, `TypeError`, `ReferenceError`).
- [x] Capturas en `capturas/82_auditoria_visual_modulo_bodega_y_roles/` (subcarpeta temática numerada).
- [x] Verificar el correo digest y la alerta de ausencia de material (bajo candado de simulación `ENVIAR_CORREOS_REALES = false`).

---

## 11. Supuestos y fuera de alcance

- **Una sola bodega central** (sin filtro por sede/zona).
- Bodega **no gestiona stock** (no hay inventario ni descuento de existencias).
- La alerta de ausencia **no reprograma automáticamente**; solo solicita (Programación decide la nueva fecha).
- `ADMIN` tiene acceso a la vista Bodega (superusuario).
- No se adjuntan archivos (CSV/PDF) en los correos.

---

## 12. Registro de decisiones (bitácora)

| Fecha | Decisión | Origen |
|---|---|---|
| 2026-10-29 | Propósito = actividad + descripción del ticket | Usuario |
| 2026-10-29 | ~~Correo un día antes, digest único consolidado~~ → **Dos correos: (a) por ticket al programar (Técnico + Bodega) y (b) digest global un día antes** | Usuario |
| 2026-10-29 | **Digest global** se envía a **todos los involucrados** (Técnicos, Bodega, jefaturas, Programación) | Usuario |
| 2026-10-29 | Toggle como columna en `Usuarios` | Usuario |
| 2026-10-29 | Rol Bodega = solo lectura + reportar falta de material | Usuario |
| 2026-10-29 | 6:00 PM + rescate 10:00 PM | Usuario |
| 2026-10-29 | Un correo por cada usuario (con toggle `SI`) | Usuario |
| 2026-10-29 | Doble vista (técnico + ticket) en correo y en UI | Usuario |
| 2026-10-29 | Solo tickets agendados · una bodega central | Usuario |
| 2026-10-29 | Falta de material → `PENDIENTE_REPROGRAMACION` · solo estado `Programado` | Usuario |
| 2026-10-29 | Motivo = texto libre obligatorio | Usuario |
| 2026-10-29 | Destinatarios de la alerta = por rol (activos) | Usuario |
| 2026-10-29 | El **digest re-incluye TODO** (recordatorio); no excluye lo ya avisado por correo-por-ticket | Usuario |
| 2026-10-29 | Al **reprogramar** una actividad ya avisada → **nuevo correo-por-ticket actualizado** (Técnico + Bodega) | Usuario |
| 2026-10-29 | Bodega ve únicamente su vista | Usuario |
| 2026-10-29 | Historial = rango libre con filtro de fechas | Usuario |
