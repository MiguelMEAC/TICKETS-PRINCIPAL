# 🔧 Perfil de Rol: TECNICO (Cuadrilla de Campo)

**Última actualización:** 2026-10-29
**Rol (clave técnica):** `TECNICO`
**Familia:** Campo / Operación móvil (Solo lectura)

---

## 1. Propósito y Definición

El rol `TECNICO` es el **usuario de campo**. Su único punto de entrada al sistema es el **módulo de Cuadrilla (SmartHub)**, y dentro de él **solo ve las actividades que le fueron asignadas a él**. No gestiona tickets, no crea, no edita, no cierra: **consulta el detalle de su trabajo del día** para poder ejecutarlo.

> **Regla de oro:** `TECNICO` es **estrictamente de solo lectura** y con **visibilidad restringida a sus propias asignaciones**. No existe ninguna acción de escritura en su rol.

---

## 2. Permisos y Facultades (Backend)

* **Creación / Edición / Cancelación:** ❌ Ninguna. El rol no tiene acceso a ninguna función de escritura.
* **Workflow:** ❌ No cambia estados, no audita, no cierra, no pospone.
* **Novedades:** ❌ **No registra novedades.** Solo **visualiza** el historial de novedades del ticket (las registran Soporte/NOC/Jefaturas/Programación).
* **Confirmación de Visita:** ❌ **No confirma en el sistema.** Solo **ve y copia los números de contacto** del ticket para confirmar telefónicamente con el cliente.
* **Catálogos / CRUDs:** ❌ Sin acceso a ningún catálogo.
* **Privacidad / Datos visibles:** ✅ Puede leer del ticket **solo lo necesario para ejecutar su labor**: información del servicio, material requerido, ruta de llegada (Mini-Mapa), contactos telefónicos, estado y **historial de novedades**.

### 2.1 Filtro de Visibilidad (Crítico de Seguridad)
* Un `TECNICO` **solo** puede consultar tickets donde su **`tecnico_id`** figure como asignado en `Asignaciones` (o en `Tickets.tecnico_id`).
* El backend debe **proyectar un DTO cerrado**: la respuesta al frontend **no** debe exponer campos sensibles innecesarios ni tickets ajenos.
* El vínculo **Usuario (`Usuarios.email`) ↔ Técnico (`Tecnicos.email`)** es la clave de identidad para saber "quién es" este técnico. *Si el email no coincide con ningún registro en `Tecnicos`, el usuario no verá ninguna actividad.*

---

## 3. Vistas y Módulos (Frontend)

* ✅ **SmartHub Cuadrillas** (`smarthub`) — **ÚNICA VISTA ACTIVA** · *Formato: **agenda personal plana** (lista de sus actividades ordenada por fecha/hora: hoy / mañana).*
* ⬜ **Mesa de Tickets** (`consultar`) — **DESHABILITADO (Gris)**
* ⬜ **Programación & Agenda** (`programar`) — **DESHABILITADO (Gris)**
* ⬜ **Auditoría & Cierres** (`auditoria`) — **DESHABILITADO (Gris)**
* ⬜ **Reportes de Puntos** (`reportes`) — **DESHABILITADO (Gris)**
* ⬜ **Catálogos & CRUDs** (`admin`) — **DESHABILITADO (Gris)**

### 3.1 Contenido del Detalle del Ticket (lo único que puede ver)
Al abrir una de sus actividades, el TECNICO puede consultar:
1. **Información del servicio** (cliente/entidad, dirección, actividad).
2. **Material del ticket** (listado de materiales requeridos) — solo lectura.
3. **Ruta de llegada** (Mini-Mapa Leaflet con coordenadas `📍 lat, lng`).
4. **Números de contacto** con botón de **copiado rápido** (para confirmar la visita por teléfono).
5. **Estado del ticket** y **Historial de Novedades COMPLETO** (solo lectura — ve todas las novedades del ticket, incluidas las registradas por otros roles, para entender el contexto antes de ir).

> No ve botones de acción (crear, editar, cerrar, cancelar, agendar, confirmar, registrar novedad).

---

## 4. Correos Electrónicos (Notificaciones)

El `TECNICO` recibe notificaciones por correo, con un **toggle ON/OFF**. El control vive en la tabla `Usuarios` como **una columna general de preferencia de correo** (`Usuarios.alerta_material_email`), **compartida con `BODEGA`** (una sola columna controla el envío de correos para ambos roles).

1. **Correo "por ticket" al programarle una actividad:** en el momento en que se le agenda un ticket (`PROGRAMADO` / `REPROGRAMADO`), recibe un correo con el detalle de la actividad asignada. *(Este mismo correo por ticket también lo recibe `BODEGA`).* Si la actividad **ya avisada se reprograma**, se **re-envía un nuevo correo-por-ticket actualizado** con la nueva fecha/hora.
2. **Digest global diario (día siguiente):** recibe un **correo consolidado** con el total de actividades del día siguiente. **Este digest global se envía a todos los involucrados** (Técnicos, Bodega, jefaturas y Programación). Es un **recordatorio** que **re-incluye TODOS** los tickets del día siguiente, **aunque ya se hayan avisado** por correo-por-ticket. **Si no hay actividades para mañana, NO se envía el correo.**

> **Pendiente de infraestructura de correos:** al momento de implementar, definir si el digest de TÉCNICO y el de BODEGA comparten el mismo disparador horario (6:00 PM + rescate 10:00 PM, ver `MODULO_BODEGA.md`).

---

## 4.1 Alta de Acceso (Disparidad Usuario ↔ Técnico) — ✅ DECIDIDO

**Situación actual:** los técnicos se crean en el catálogo `Tecnicos` (por `ADMIN` o las jefaturas), pero **el usuario de acceso** en la tabla `Usuarios` **solo lo crea `ADMIN`**. Esto genera un proceso de dos pasos y una posible disparidad (un técnico existe en el catálogo pero no puede entrar al sistema).

**Decisión (2026-10-29): Auto-precarga de usuario inactivo.**
Al crear/editar un técnico **con email** en el catálogo, el sistema **autogenera (o precarga)** su registro en `Usuarios` con `rol = 'TECNICO'` y `activo = 'NO'`. El **`ADMIN` solo confirma y activa**. Así se elimina la doble captura manteniendo el control de acceso en manos del `ADMIN`, y se garantiza la coincidencia `Usuarios.email == Tecnicos.email`.

**Decisiones de diseño aún abiertas:**
- ¿Quién puede **reactivar/desactivar** el acceso de un técnico (¿solo `ADMIN` o también las jefaturas)?
- ¿Qué pasa si cambia el email del técnico en `Tecnicos`: se re-vincula el usuario existente o se exige crear uno nuevo?

---

## 5. Identificación UI

* **Color:** Verde Oliva
* **Ícono:** `engineering`

---

## 6. Novedades / Changelog del Rol

| Fecha | Cambio |
| :--- | :--- |
| 2026-10-29 | Creación del rol `TECNICO`. Solo lectura, vista única SmartHub filtrada por `tecnico_id` (solo sus actividades, nada de otros técnicos). Correos (al programar + digest diario con toggle compartido) omitiendo digest vacío. **Alta: auto-precarga de usuario inactivo.** |

---

## 7. Deuda Técnica / Pendientes Asociados

* **[P-02] Vínculo Usuario ↔ Técnico por email:** Hoy la restricción de acceso por correo "no se ha podido implementar bien". **Por ahora el TECNICO entra con el login actual (selector de perfil)**; la validación estricta por email queda pendiente. Necesario para el filtrado de visibilidad.
* **[P-03] Notificación al mover/posponer la agenda:** si a un técnico se le cambia o aplaza una actividad **después** de haber sido notificado (incluso el mismo día), debe recibir un aviso de **"actividad aplazada/reprogramada"**. Ver sección de pendientes en `contexto_global_de_roles.md`.
