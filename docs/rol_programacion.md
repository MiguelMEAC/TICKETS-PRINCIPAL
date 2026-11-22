# 📅 Perfil de Rol: PROGRAMACION

**Última actualización:** 2026-11-22 (v89)
**Rol (clave técnica):** `PROGRAMACION`

## 1. Propósito y Definición

El rol `PROGRAMACION` es el corazón logístico del sistema. Se encarga de la agenda, despacho de cuadrillas de técnicos y el control de los tiempos. Además, gestiona la creación de tickets de índole interno (ej. citas médicas, permisos, mantenimiento vehicular) y participa activamente en los procesos de liquidación.

## 2. Permisos y Facultades (Backend)

* **Creación:** ✅ Tienen permiso para crear nuevos tickets (indispensable para agendar actividades internas).

* **Edición Limitada (Logística):** No modifican la esencia del ticket reportada por el cliente (falla, causa, procedimiento, solución, datos de contacto). Su edición se concentra en **la programación del ticket**: fecha/hora, técnicos asignados, zona/vehículo y notas de despacho, además de poder **posponerlo**. *(En la práctica equivalente a reprogramar o posponer la actividad, no a editar el contenido del ticket).*

* **Gestión del Workflow:**

  * ✅ Pueden agendar, posponer, confirmar visitas y registrar novedades.

  * ✅ **Auditoría y Cierre Definitivo:** Facultad completa para aprobar y dar **Cierre Definitivo** (`aprobarTicketJefe`, `cerrarTicket`) o **Rechazar** (`rechazarTicketJefe`, retorno documental o reprogramación) en la vista de Auditoría & Cierres.

  * ✅ **Flota & Combustible y Despachos:** Acceso completo a `Modulo_Combustible.gs` / `Views_Combustible.html` (`ROLES_FLOTA_`) y visibilidad/reporte de falta de material en Bodega.

* **Cancelación:** ✅ Pueden cancelar tickets y actividades programadas.

* **CRUDs / Bases de Datos:** Tienen permisos amplios de lectura y escritura para poder organizar el trabajo:

  * ✅ Clientes, Escuelas, Infraestructura, Actividades, Materiales, Técnicos.

  * ❌ **Prohibido:** CRUD de Usuarios.

## 3. Vistas y Módulos (Frontend)

El usuario de Programación verá la siguiente distribución en su sistema, teniendo acceso a casi toda la plataforma:

* ✅ Mesa de Tickets (`consultar`) - **ACTIVO**

* ✅ Programación & Agenda (`programar`) - **ACTIVO**

* ✅ SmartHub Cuadrillas (`smarthub`) - **ACTIVO**

* ✅ Auditoría & Cierres (`auditoria`) - **ACTIVO**

* ✅ Reportes de Puntos (`reportes`) - **ACTIVO**

* ✅ Flota & Combustible (`combustible`) - **ACTIVO**

* ✅ Catálogos & CRUDs (`admin`) - **ACTIVO PARCIAL** (Tienen acceso a todos, excepto a la pestaña de Usuarios).

## 4. Identificación UI

* **Color:** Ámbar

* **Ícono:** `calendar_month`

## 5. Novedades / Changelog del Rol

| Fecha | Cambio |
| :--- | :--- |
| 2026-10-29 | Se confirma que `PROGRAMACION` **audita y cierra** tickets (Cierre Definitivo) y **cancela** tickets/actividades. Se aclara que **no rechaza evidencias**. |
| 2026-10-30 | **D1:** se confirma el alcance de su edición. Desde el **panel de tickets** (`editarTicket`) solo modifica la **logística** (`personalRequerido`); la **programación** (fecha/hora/técnicos/zona/vehículo/notas) se edita desde el **panel de programación** (`programarTicket`). **D4:** puede **registrar nuevos clientes**. |