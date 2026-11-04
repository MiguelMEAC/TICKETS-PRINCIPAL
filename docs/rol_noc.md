# 🛰️ Perfil de Rol: NOC (Soporte Nivel 2 — Infraestructura)

**Última actualización:** 2026-10-29
**Rol (clave técnica):** `NOC`
**Familia:** Operativo de primera línea (Segunda Línea especializada)

---

## 1. Propósito y Definición

El rol `NOC` es la **segunda línea de soporte**, especializada en **Infraestructura** (rebotes, torres y APs). Funcionalmente es **idéntico a `SOPORTE`** en permisos y vistas; su única particularidad es el **enfoque operativo**: su vista **prioriza y filtra por defecto** los tickets de tipo Infraestructura, sin dejar de poder consultar todos los demás.

> **Regla:** `NOC` = `SOPORTE` + prioridad de Infraestructura. **No** tiene funciones extra ni escalamiento formal desde `SOPORTE`.

---

## 2. Permisos y Facultades (Backend)

Idénticos a `SOPORTE`:

* **Creación:** ✅ Puede crear tickets (todos los roles operativos pueden). Al crear, el **tipo de entidad se precarga en `INFRAESTRUCTURA`** (editable si el caso es de cliente/escuela).
* **Edición:** ✅ Puede editar tickets abiertos (datos del cliente, descripción, evidencias).
* **Workflow:** ✅ Puede **poner en "Auditar"**, **posponer**, **confirmar visita** y **registrar novedades**.
* **Cierre Definitivo:** ✅ **Actualizado (2026-10-30, decisión D2).** Por paridad de espejo con `SOPORTE`, `NOC` **también** ejecuta el cierre definitivo (`Auditar → Cerrado`). Jefaturas, `PROGRAMACION` y `ADMIN` conservan la facultad.
* **Cancelación:** ✅ Puede cancelar tickets/actividades (todos los roles salvo `TECNICO`).
* **Agenda / Programación:** ❌ No agenda ni despacha (igual que `SOPORTE`).
* **CRUDs / Catálogos (parcial):**
  * ✅ Clientes, Escuelas, Materiales.
  * ✅ **Infraestructura** (rebotes/torres/APs) — *diferencial frente a `SOPORTE` por su especialización técnica de nivel 2.*
  * ❌ Actividades, Técnicos, Usuarios.
* **Privacidad:** ✅ Acceso de lectura completo a datos sensibles del ticket (teléfonos, GPS, direcciones) para su labor de contacto.

> ✅ **Confirmado (2026-10-29):** `NOC` **sí** tiene **CRUD sobre el catálogo de Infraestructura** (rebotes/torres/APs), a diferencia de `SOPORTE`.

---

## 3. Vistas y Módulos (Frontend)

* ✅ **Mesa de Tickets** (`consultar`) — **ACTIVO** · *Orden por defecto: Infraestructura arriba, resto visible (no oculta nada).*
* ✅ **SmartHub Cuadrillas** (`smarthub`) — **ACTIVO**
* 🟨 **Catálogos & CRUDs** (`admin`) — **ACTIVO PARCIAL** (Clientes, Escuelas, Materiales, **Infraestructura**).
* ⬜ **Programación & Agenda** (`programar`) — **DESHABILITADO (Gris)**
* ⬜ **Auditoría & Cierres** (`auditoria`) — **DESHABILITADO (Gris)**
* ⬜ **Reportes de Puntos** (`reportes`) — **DESHABILITADO (Gris)**

---

## 4. Identificación UI

* **Color:** Teal (verde azulado)
* **Ícono:** `cell_tower`

---

## 5. Diferencias respecto a SOPORTE

| Aspecto | SOPORTE | NOC |
|---|---|---|
| Permisos backend | (base) | Idénticos |
| Vistas | (base) | Idénticas |
| Filtro por defecto | General | **Infraestructura primero** |
| Catálogo Infraestructura | ❌ Solo lectura | ✅ **CRUD** |
| Funciones extra | — | Ninguna |

---

## 6. Novedades / Changelog del Rol

| Fecha | Cambio |
| :--- | :--- |
| 2026-10-29 | Creación del rol `NOC`. Definido como espejo de `SOPORTE` con enfoque Infraestructura (orden "infra arriba", tipo de entidad precargado) y **CRUD sobre el catálogo de Infraestructura** como diferencial. |
| 2026-10-30 | **D2:** `NOC` adquiere el **Cierre Definitivo** (`cerrarTicket`) por paridad de espejo con `SOPORTE`. |
