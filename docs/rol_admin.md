# 👑 Perfil de Rol: ADMIN (Administrador)

**Última actualización:** 2026-10-29
**Rol (clave técnica):** `ADMIN`

## 1. Propósito y Definición
El rol `ADMIN` es el superusuario del Sistema de Gestión de Tickets. Tiene control total, irrestricto y absoluto sobre todas las funciones operativas, administrativas y de base de datos del sistema. 

## 2. Permisos y Facultades (Backend)
- **Privilegios de Escritura y Edición:** Todas las funciones del backend le están permitidas (`permitir_`).
- **Edición Histórica:** Tiene la capacidad de editar tickets que ya se encuentran en estado `Cerrado`. *(Nota: este permiso ahora se comparte con `JEFE_SOPORTE` y `JEFE_NOC`).*
- **Inmunidad de Workflow:** Es ignorado por la función `validarTransicion`. Puede forzar el cambio de un ticket desde cualquier estado hacia cualquier otro estado de forma manual (`cambiarEstadoTicketAdmin`).
- **Acciones Destructivas:** **Único rol** con capacidad de realizar eliminaciones físicas (Hard Delete) si el sistema lo requiere en los catálogos maestros.
- **Cancelaciones:** Puede cancelar tickets y actividades programadas. *(Nota: la cancelación se comparte con todos los roles operativos **excepto `TECNICO`**).*
- **Exclusivos de ADMIN:** Gestión de Usuarios, cambio masivo de prioridades (`actualizarPrioridadTicketsLote`), forzado arbitrario de estados.

## 3. Vistas y Módulos (Frontend)
El Administrador tiene acceso activo (a color y funcional) a absolutamente todos los módulos del sistema:
- ✅ Mesa de Tickets (`consultar`)
- ✅ Programación & Agenda (`programar`)
- ✅ SmartHub Cuadrillas (`smarthub`)
- ✅ Auditoría & Cierres (`auditoria`)
- ✅ Reportes de Puntos (`reportes`)
- ✅ Administración y Catálogos (`admin`)

*(Regla de UI general: Para los demás roles, los módulos a los que no tengan acceso aparecerán visibles en su perfil pero en color **gris/deshabilitados**, indicando que deben solicitar ayuda a un `ADMIN` u otro rol con permisos).*

## 4. Identificación UI
- **Color:** Violeta
- **Ícono:** `shield_person`

## 5. Novedades / Changelog del Rol

| Fecha | Cambio |
| :--- | :--- |
| 2026-10-29 | Se aclara que la **cancelación** se comparte con todos los roles operativos (excepto `TECNICO`) y la **edición de tickets cerrados** se comparte con `JEFE_SOPORTE` y `JEFE_NOC`. Se listan los privilegios exclusivos de `ADMIN`. |