# 🎧 Perfil de Rol: SOPORTE

**Última actualización:** 2026-10-29
**Rol (clave técnica):** `SOPORTE`

## 1. Propósito y Definición

El rol `SOPORTE` representa al equipo de primera línea y atención al cliente. Su función es la operación diaria: recibir solicitudes, crear tickets en el sistema, gestionar la información del cliente y documentar la atención.

> **Espejo:** El rol `NOC` es funcionalmente idéntico a `SOPORTE` (ver `rol_noc.md`), diferenciándose únicamente por su enfoque en Infraestructura.

## 2. Permisos y Facultades (Backend)

* **Creación y Edición:** ✅ Puede crear nuevos tickets y editar la información (datos del cliente, descripción del problema, evidencias) de los tickets abiertos.

* **Gestión del Workflow (Regla de Oro):** ✅ Marca los tickets como "Atendido", lo cual transita el estado hacia `Auditar` (para revisión de la jefatura) o hacia `Pendiente` / `En Espera` (de vuelta a Programación). ✅ Puede **posponer**, **confirmar visitas** y **registrar novedades**.

* **Cierre Definitivo (`cerrarTicket`):** ✅ **Actualizado (2026-10-30, decisión D2).** `SOPORTE` **conserva** la facultad de ejecutar el cierre definitivo (`Auditar → Cerrado`) que ya posee en código ([Tickets_Service.gs](file:///c:/Users/OCA/Documents/PROGRAMACION/SistemaGestionTickets/SistemaGestionTickets%20PRINCIPAL/Tickets_Service.gs)). Esto **supersede** la regla anterior que lo prohibía. Por paridad de espejo, `NOC` tendrá la misma facultad.

* **Cancelación:** ✅ Puede cancelar tickets y actividades programadas *(todos los roles operativos pueden, excepto `TECNICO`)*.

* **Agenda / Programación:** ❌ No agenda ni despacha (esa facultad es de `PROGRAMACION`, las jefaturas y `ADMIN`).

* **CRUDs / Bases de Datos:** Tienen permisos de escritura limitados a bases de datos operativas:

  * ✅ Clientes

  * ✅ Escuelas

  * ✅ Materiales

  * ❌ Tienen prohibido modificar: Infraestructura, Actividades, Técnicos, Usuarios.

* **Privacidad:** Tienen acceso de lectura completo a datos sensibles de los tickets (teléfonos, coordenadas GPS, direcciones) para poder realizar su labor de contacto.

## 3. Vistas y Módulos (Frontend)

El usuario de Soporte verá su menú de navegación adaptado:

* ✅ Mesa de Tickets (`consultar`) - **ACTIVO**

* ✅ SmartHub Cuadrillas (`smarthub`) - **ACTIVO**

* ✅ Catálogos & CRUDs (`admin`) - **ACTIVO PARCIAL** (Se ocultan las pestañas de Infraestructura, Actividades, Técnicos y Usuarios).

* ⬜ Reportes de Puntos (`reportes`) - **DESHABILITADO (Gris en Perfil)**

* ⬜ Programación & Agenda (`programar`) - **DESHABILITADO (Gris en Perfil)**

* ⬜ Auditoría & Cierres (`auditoria`) - **DESHABILITADO (Gris en Perfil)**

## 4. Identificación UI

* **Color:** Esmeralda

* **Ícono:** `support_agent`

## 5. Novedades / Changelog del Rol

| Fecha | Cambio |
| :--- | :--- |
| 2026-10-29 | Se aclara que `SOPORTE` **sí puede cancelar** (todos los roles operativos salvo `TECNICO`) y que **no cierra** definitivamente (eso es de jefaturas / `PROGRAMACION` / `ADMIN`). Se marca `NOC` como rol espejo. |
| 2026-10-30 | **D2:** se **revierte** la prohibición de cierre. `SOPORTE` **conserva** `cerrarTicket` (ya lo tenía en código, [Tickets_Service.gs](file:///c:/Users/OCA/Documents/PROGRAMACION/SistemaGestionTickets/SistemaGestionTickets%20PRINCIPAL/Tickets_Service.gs)). `NOC` por paridad. |