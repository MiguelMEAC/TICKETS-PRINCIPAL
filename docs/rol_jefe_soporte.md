# 👥 Definición de Rol: JEFE_SOPORTE

**Última actualización:** 2026-10-29
**Rol (clave técnica):** `JEFE_SOPORTE`

> **Propósito:** Supervisión de calidad, auditoría estricta de las evidencias operativas y aseguramiento del cierre formal de los tickets. Actúa como el filtro final del ciclo de vida del ticket, pero mantiene un control operativo casi total para la resolución de excepciones.

> **Espejo:** El rol `JEFE_NOC` es funcionalmente idéntico a `JEFE_SOPORTE` (ver `rol_jefe_noc.md`), diferenciándose únicamente por su enfoque en Infraestructura.

## 1. Capacidades Principales (Backend / Reglas de Negocio)
- **Creación y Cancelación:** ✅ Puede crear nuevos tickets en el sistema y cancelar definitivamente tickets existentes. *(La cancelación se comparte con todos los roles operativos, excepto `TECNICO`).*
- **Auditoría y Cierre:** ✅ Facultad de aprobar tickets en estado `Auditar` y pasarlos al estado definitivo `Cerrado`. *(Compartida con `ADMIN`, `JEFE_NOC` y `PROGRAMACION`).*
- **Control de Calidad (Rechazos):** ✅ Puede rechazar tickets con evidencias incorrectas, devolviéndolos al estado `Pendiente` (hacia `SOPORTE`) para su corrección manual/presencial.
- **Edición Histórica:** ✅ Tiene el privilegio de **editar tickets que ya se encuentran en estado Cerrado** para corregir inconsistencias post-cierre. *(Compartido con `ADMIN` y `JEFE_NOC`).*
- **Gestión de Bases de Datos:** ✅ Capacidad de Crear/Leer/Actualizar/Borrar en los catálogos operativos, compartiendo responsabilidad con `PROGRAMACION` y `JEFE_NOC`.
- **Restricciones Estrictas:** 
  - ❌ **NO** puede auditar en lote ni cambiar prioridades masivamente (función eliminada por riesgo de colisión).
  - ❌ **NO** gestiona Usuarios.
  - ❌ **NO** tiene Hard Delete sobre catálogos (solo `ADMIN`).

## 2. Acceso a Vistas y Navegación (Frontend)
- ✅ **Mesa de Tickets:** Acceso total (lectura e interacción).
- ✅ **Programación & Agenda:** Acceso total.
- ✅ **SmartHub Cuadrillas:** Acceso total.
- ✅ **Auditoría & Cierres:** **Vista principal de su rol.** Acceso total. *(Cola compartida con `JEFE_NOC`: ambas jefaturas ven todos los tickets en estado `Auditar`. Sin aviso por correo — consulta manual).*
- ✅ **Reportes de Puntos:** Acceso total para métricas operativas.
- 🟨 **Catálogos & CRUDs:** Acceso Parcial.
  - **Permitido:** Clientes, Escuelas, Infraestructura, Actividades, Materiales, Zonas, Técnicos.
  - **Bloqueado (Gris):** Usuarios (Gestión de acceso al sistema reservada para ADMIN).

## 3. Matriz de Permisos (UI Drawer "Mis Facultades")
- `Crear`: ✅ ACTIVO
- `Editar`: ✅ ACTIVO (Incluso en estado Cerrado)
- `Programar`: ✅ ACTIVO
- `Auditar`: ✅ ACTIVO
- `Cancelar`: ✅ ACTIVO
- `Admin (Usuarios)`: ❌ INACTIVO (Visible en UI pero deshabilitado en gris)

## 4. Deuda Técnica y Pendientes Asignados
- **[H-07] Actualización en Cascada:** Queda pendiente definir la lógica (Triggers o desnormalización) para que las ediciones que el Jefe de Soporte haga en los CRUDs (ej. cambiar nombre a un Técnico) se reflejen consistentemente en el historial de tickets cerrados sin romper la integridad de los datos.

## 5. Novedades / Changelog del Rol

| Fecha | Cambio |
| :--- | :--- |
| 2026-10-29 | Se aclara que la Auditoría/Cierre y la Edición Histórica **ya no son exclusivas** (se comparten con `ADMIN`, `JEFE_NOC` y `PROGRAMACION` en el caso del cierre). Se marca `JEFE_NOC` como rol espejo. |