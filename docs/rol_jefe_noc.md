# 🗼 Perfil de Rol: JEFE_NOC (Jefatura de Infraestructura)

**Última actualización:** 2026-10-29
**Rol (clave técnica):** `JEFE_NOC`
**Familia:** Jefatura / Supervisión (Auditoría y Cierre)

---

## 1. Propósito y Definición

El rol `JEFE_NOC` es la **jefatura de la segunda línea (Infraestructura)**. Es funcionalmente **idéntico a `JEFE_SOPORTE`** en permisos y vistas; su enfoque operativo es la supervisión del trabajo de infraestructura (rebotes, torres y APs).

> **Regla:** `JEFE_NOC` = `JEFE_SOPORTE` + enfoque/prioridad de Infraestructura. No tiene facultades destructivas (Hard Delete) ni gestión de Usuarios.

---

## 2. Permisos y Facultades (Backend)

Idénticos a `JEFE_SOPORTE`:

* **Creación:** ✅ Puede crear tickets. Al crear, el **tipo de entidad se precarga en `INFRAESTRUCTURA`** (editable).
* **Cancelación:** ✅ Puede cancelar tickets y actividades programadas.
* **Auditoría y Cierre Exclusivo:** ✅ Puede aprobar tickets en estado `Auditar` y pasarlos a `Cerrado` (es su facultad vital).
* **Control de Calidad (Rechazos):** ✅ Puede rechazar tickets con evidencias incorrectas, devolviéndolos al flujo.
* **Edición Histórica:** ✅ Puede **editar tickets en estado `Cerrado`** para corregir inconsistencias post-cierre.
* **Agenda / Programación:** ✅ Puede agendar, posponer, confirmar visitas y registrar novedades.
* **Edición de Datos del Ticket:** ✅ Puede editar los datos del ticket.
* **Inmunidad parcial de Workflow:** No puede forzar estados arbitrarios (eso es solo `ADMIN`), pero cubre todas las transiciones operativas legítimas.
* **Restricciones Estrictas:**
  * ❌ **NO** puede auditar en lote ni cambiar prioridades masivamente.
  * ❌ **NO** tiene Hard Delete sobre catálogos.
  * ❌ **NO** gestiona Usuarios.

### 2.1 CRUDs / Catálogos (parcial)
* ✅ Clientes, Escuelas, **Infraestructura**, Actividades, Materiales, Zonas, Técnicos.
* ❌ **Bloqueado:** Usuarios (reservado a `ADMIN`).

---

## 3. Vistas y Módulos (Frontend)

* ✅ **Mesa de Tickets** (`consultar`) — **ACTIVO** · *Orden por defecto: Infraestructura arriba, resto visible (idéntico a `NOC`).*
* ✅ **Programación & Agenda** (`programar`) — **ACTIVO**
* ✅ **SmartHub Cuadrillas** (`smarthub`) — **ACTIVO**
* ✅ **Auditoría & Cierres** (`auditoria`) — **ACTIVO** · *Vista principal de su rol. Cola compartida con `JEFE_SOPORTE` (ven todos los tickets en `Auditar`; sin aviso por correo, consulta manual).*
* ✅ **Reportes de Puntos** (`reportes`) — **ACTIVO**
* 🟨 **Catálogos & CRUDs** (`admin`) — **ACTIVO PARCIAL** (todo excepto Usuarios).

---

## 4. Identificación UI

* **Color:** Petróleo (Cian oscuro)
* **Ícono:** `settings_input_antenna`

---

## 5. Panel de Frecuencias de APs — ⏳ PENDIENTE (Fase Futura)

> Solicitado por la jefatura del NOC. **No hace parte del alcance de implementación inicial de roles.**
> Se deja documentado aquí para retomarlo y plantearlo bien antes de codificar.

### 5.1 Problema de Negocio
El NOC administra hoy un **Excel de frecuencias** donde se registra **qué frecuencia usa cada AP**, con el fin de **evitar colisiones (que dos APs se pisen la frecuencia)**. Esta información vive fuera del sistema y no se puede consultar en línea durante la operación.

### 5.2 Objetivo (a definir en detalle)
Brindar al `JEFE_NOC` (y probablemente al `NOC`):
1. Un **panel por Rebote/Torre** que liste los **APs de esa torre/rebote** con su información de frecuencia.
2. Un **Dashboard** con la ocupación/uso de frecuencias a nivel global (para detectar colisiones potenciales).

### 5.3 Preguntas abiertas a resolver antes de implementar
* ¿El catálogo de Infraestructura actual (`rebotes/torres/APs`) ya tiene estructura padre-hijo, o hay que crearla?
* ¿Qué campos necesita el AP? (SSID, IP, frecuencia 2.4/5 GHz, canal, ancho de banda, azimut, potencia, modelo, MAC).
* ¿La detección de colisión es manual (visual) o el sistema debe alertar automáticamente?
* ¿Migración del Excel actual? ¿Importación única o sincronización recurrente?
* ¿Quién puede escribir en este panel? (¿solo `JEFE_NOC` + `ADMIN`?).
* ¿El `NOC` (no jefe) tiene acceso de lectura al panel?

### 5.4 Modelo tentativo (sin compromiso)
* Extender la hoja `Infraestructura` con jerarquía `tipo` (REBOTE | TORRE | AP) y `padre_id`.
* Nueva hoja `APs_Frecuencias` (ap_id, frecuencia, canal, ancho_banda, notas, fecha_actualizacion).
* Vista "Frecuencias" accesible por `JEFE_NOC` + `ADMIN`.

---

## 6. Novedades / Changelog del Rol

| Fecha | Cambio |
| :--- | :--- |
| 2026-10-29 | Creación del rol `JEFE_NOC`. Definido como espejo de `JEFE_SOPORTE` con enfoque Infraestructura (orden "infra arriba", tipo de entidad precargado) y **auditoría en cola compartida** con `JEFE_SOPORTE`. Se registra el **Panel de Frecuencias de APs** como pendiente de fase futura. |

---

## 7. Deuda Técnica Asociada

* **[H-07] Actualización en Cascada:** Misma consideración que `JEFE_SOPORTE` — sus ediciones en catálogos (ej. renombrar un técnico) no deben corromper el historial visual de tickets cerrados.
* **[P-01] Panel de Frecuencias de APs:** Ver sección 5 (pendiente de diseño).
