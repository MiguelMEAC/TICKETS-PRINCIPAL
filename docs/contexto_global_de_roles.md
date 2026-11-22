# 👥 Contexto Global de Roles y Permisos — Sistema de Gestión de Tickets

> **Propósito:** Documento maestro consolidado que define la arquitectura de permisos, responsabilidades y acceso a la interfaz de usuario para **todos** los roles del sistema.
> **Última actualización:** 2026-11-22 (Sincronizado con RBAC productivo de **8 roles** en `Core.gs` y `Tickets_Service.gs`: incluye `BODEGA`, rechazo en Auditoría y acceso Flota & Combustible habilitados para `PROGRAMACION`).
> **Fuente de verdad:** Este documento y los `rol_*.md` complementan al contrato activo de **8 roles** (`ADMIN`, `JEFE_SOPORTE`, `JEFE_NOC`, `PROGRAMACION`, `SOPORTE`, `NOC`, `TECNICO`, `BODEGA`).

---

## 1. Resumen de Perfiles

El sistema opera bajo **8 roles** agrupados en 5 familias funcionales:

1. **`ADMIN` (Violeta):** El superusuario. Control absoluto, irrestricto y destructivo (si se requiere) sobre todo el sistema y sus bases de datos.
2. **Jefaturas — `JEFE_SOPORTE` (Cielo) y `JEFE_NOC` (Petróleo):** El filtro de calidad. Poder operativo casi total (crear, cancelar, programar) y función vital de **auditar y ejecutar el Cierre Definitivo**. `JEFE_NOC` es el espejo de `JEFE_SOPORTE` con enfoque en Infraestructura.
3. **`PROGRAMACION` (Ámbar):** El motor logístico. Encargado de agendar a los técnicos, despachar, crear tickets internos, aprobar **y rechazar** evidencias en Auditoría & Cierres, y operar el módulo de Flota & Combustible.
4. **Primera/Segunda línea — `SOPORTE` (Esmeralda) y `NOC` (Teal):** La atención y el diagnóstico. `SOPORTE` es la primera línea (clientes, con acceso a Flota & Combustible); `NOC` es la **segunda línea especializada en Infraestructura** (rebotes/torres/APs/espectro RF).
5. **`TECNICO` (Verde Oliva):** El personal de campo. **Solo lectura**, con vista única SmartHub filtrada a sus propias actividades asignadas (DTO restringido).
6. **`BODEGA` (Naranja / Logística):** Alistamiento e inventario de despachos por técnico/ticket y reporte de faltantes (`MODULO_BODEGA.md`), con DTO cerrado (sin teléfonos, GPS ni direcciones de domicilio privadas).

---

## 2. Matriz de Acceso a Vistas (Frontend UI)

Se aplica la **Regla de Interfaz Restringida**: los módulos a los que un rol no tiene acceso no desaparecen por completo, sino que se muestran en color **gris (deshabilitados)** en su panel de "Mis Facultades", indicando que requieren asistencia de un rol superior.

| Módulo / Vista | ADMIN | JEFE_SOPORTE | JEFE_NOC | PROGRAMACION | SOPORTE | NOC | TECNICO |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Mesa de Tickets** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ *(+orden infra arriba)* | ⬜ |
| **Programación & Agenda** | ✅ | ✅ | ✅ | ✅ | ⬜ | ⬜ | ⬜ |
| **SmartHub Cuadrillas** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ *(+filtrado)* |
| **Auditoría & Cierres** | ✅ | ✅ | ✅ | ✅ | ⬜ | ⬜ | ⬜ |
| **Reportes de Puntos** | ✅ | ✅ | ✅ | ✅ | ⬜ | ⬜ | ⬜ |
| **Catálogos & CRUDs** | ✅ Todo | 🟨 Parcial | 🟨 Parcial | 🟨 Parcial | 🟨 Parcial | 🟨 Parcial | ⬜ |

> **NOC / JEFE_NOC — "Infraestructura primero"** es un **ORDEN**, no un filtro: los tickets de Infraestructura aparecen arriba, pero **todos los demás siguen visibles**.

> El `TECNICO` **solo** ve el SmartHub, y dentro de él **únicamente sus actividades** (filtro por `tecnico_id`, vinculado por email).

### 2.1 Desglose de Accesos a Catálogos (Bases de Datos)
- **ADMIN:** Acceso a Todo.
- **JEFE_SOPORTE / JEFE_NOC / PROGRAMACION:** Clientes, Escuelas, Infraestructura, Actividades, Materiales, Zonas, Técnicos. **Bloqueado (Gris):** Usuarios.
- **SOPORTE:** Clientes, Escuelas, Materiales. **Bloqueado (Gris):** Infraestructura, Actividades, Técnicos, Usuarios.
- **NOC:** Clientes, Escuelas, Materiales **+ Infraestructura** (diferencial). **Bloqueado (Gris):** Actividades, Técnicos, Usuarios.
- **TECNICO:** Ninguno.

---

## 3. Matriz de Facultades Operativas (Backend)

| Acción en el Sistema | ADMIN | JEFE_SOPORTE | JEFE_NOC | PROGRAMACION | SOPORTE | NOC | TECNICO |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Crear Tickets** (cliente e internos) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Editar Datos del Ticket** | ✅ | ✅ | ✅ | 🟨 Solo Logística | ✅ | ✅ | ❌ |
| **Agendar / Despachar** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Posponer / Confirmar Visita / Registrar Novedad** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Rechazar Evidencias (Devolver)** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Enviar a Auditar** (marcar atendido) | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ |
| **Cierre Definitivo** (`cerrarTicket`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Editar Tickets CERRADOS** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Cancelar Tickets / Actividades** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Eliminar Datos Maestros (Hard Delete)** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Gestión de Usuarios** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Cambio Masivo de Prioridad / Forzar Estado** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

**Reglas de oro:**
- **Cierre Definitivo** (`Auditar → Cerrado`): `ADMIN`, jefaturas (`JEFE_SOPORTE`, `JEFE_NOC`), `PROGRAMACION`, **y `SOPORTE` / `NOC`** *(decisión D2, 2026-10-30: SOPORTE conserva el cierre; NOC por paridad de espejo)*.
- **`SOPORTE` y `NOC` NO agendan** (esa facultad es de `PROGRAMACION`, jefaturas y `ADMIN`). Si **envían a `Auditar`** y **cierran**.
- **Cancelar** = todos los roles operativos **menos `TECNICO`**.
- **Registrar Novedades** = `SOPORTE`, `NOC`, `PROGRAMACION` y ambas jefaturas (+`ADMIN`). El `TECNICO` **solo las lee**.
- **NOC / JEFE_NOC:** al crear un ticket, el tipo de entidad se **precarga en `INFRAESTRUCTURA`** (editable).
- **`TECNICO` es estrictamente de solo lectura** y **solo ve sus propias actividades** (nada de otros técnicos).

---

## 4. Identificación Visual de Roles (UI)

| Rol | Color | Ícono |
| :--- | :--- | :--- |
| `ADMIN` | Violeta | `shield_person` |
| `JEFE_SOPORTE` | Cielo | `verified_user` |
| `JEFE_NOC` | Petróleo (Cian oscuro) | `settings_input_antenna` |
| `PROGRAMACION` | Ámbar | `calendar_month` |
| `SOPORTE` | Esmeralda | `support_agent` |
| `NOC` | Teal | `cell_tower` |
| `TECNICO` | Verde Oliva | `engineering` |

> ⚠️ **Alcance de estos colores (aclaración del usuario, 2026-10-29):** el color/ícono de cada rol se usa **únicamente como identificación dentro del selector/panel de perfil** (`roleStyles`). **Toda la interfaz gráfica del sistema usa los mismos colores corporativos generales** para todos los roles por igual (no se "pinta" la app con el color del rol).

> Archivo de `roleStyles` a actualizar en el frontend: `Views_Auth_Perfiles.html`.

---

## 5. Flujos Críticos y Reglas de Negocio

1. **Workflow de Cierre:** `SOPORTE`/`NOC` **nunca** finalizan un ticket. Su gestión termina al cambiar el estado a `Auditar`. Aprueba y cierra `JEFE_SOPORTE`, `JEFE_NOC`, `PROGRAMACION` o `ADMIN`.
2. **Rechazos en Auditoría:** Si una jefatura detecta anomalías en las evidencias, "rechaza" el ticket, devolviéndolo al flujo de `SOPORTE`/`NOC` para corrección manual/presencial.
3. **Tickets Internos:** `PROGRAMACION` (y demás roles con "Crear") puede inyectar tareas logísticas internas directo a la agenda.
4. **Restricción de Usuarios:** Únicamente el `ADMIN` puede ver o modificar la tabla de Usuarios.
5. **Visibilidad del TECNICO (seguridad):** el backend debe entregar al `TECNICO` un **DTO cerrado** con solo sus tickets asignados y solo los campos necesarios (servicio, material, ruta, contactos, estado, historial de novedades). Nunca tickets ajenos ni datos sensibles extra.
6. **Auditoría compartida:** `JEFE_SOPORTE` y `JEFE_NOC` entran a la **misma cola de Auditoría** y ven **todos** los tickets en estado `Auditar` (sin distinción de dominio). Cualquiera de las dos jefaturas (o `ADMIN`/`PROGRAMACION`) puede aprobar y cerrar.
7. **Digests de correo:** los digest diarios de `TECNICO` y `BODEGA` **se omiten si no hay actividades** para el día siguiente (no se envía correo vacío).

---

## 6. Correspondencia Rol ↔ Documento

| Rol | Documento |
| :--- | :--- |
| `ADMIN` | `rol_admin.md` |
| `SOPORTE` | `rol_soporte.md` |
| `NOC` | `rol_noc.md` |
| `PROGRAMACION` | `rol_programacion.md` |
| `JEFE_SOPORTE` | `rol_jefe_soporte.md` |
| `JEFE_NOC` | `rol_jefe_noc.md` |
| `TECNICO` | `rol_tecnico.md` |
| `BODEGA` (propuesta) | `MODULO_BODEGA.md` |

---

## 7. Brecha Documentos ↔ Código (Deuda por Refactorizar)

> **Decisión del usuario (2026-10-29):** *"Mandan los documentos (ajustar código)"* → los `.md` son la fuente de verdad y el **código debe refactorizarse** para coincidir.

| Punto | Código actual | Debe pasar a |
| :--- | :--- | :--- |
| `ROLES` (`Core.gs`) | `['ADMIN','SOPORTE','PROGRAMACION','JEFE_SOPORTE']` | Añadir `NOC`, `JEFE_NOC`, `TECNICO` (+ `BODEGA` cuando se implemente). |
| `crearTicket` | `['ADMIN','SOPORTE']` | `['ADMIN','SOPORTE','NOC','PROGRAMACION','JEFE_SOPORTE','JEFE_NOC']` |
| `editarTicket` | `['ADMIN','SOPORTE','JEFE_SOPORTE']` | Añadir `NOC`, `JEFE_NOC` (y `PROGRAMACION` con edición sólo logística). |
| `programarTicket` | `['ADMIN','PROGRAMACION','JEFE_SOPORTE']` | Añadir `JEFE_NOC`. `SOPORTE`/`NOC` siguen fuera. |
| `cerrarTicket` | `['ADMIN','SOPORTE','JEFE_SOPORTE']` | **Conservar `SOPORTE`** (decisión D2, 2026-10-30); añadir `NOC`, `JEFE_NOC` y `PROGRAMACION`. |
| `aprobarTicketJefe` | `['ADMIN','JEFE_SOPORTE']` | Añadir `JEFE_NOC`. |
| `registrarNuevoCliente` | `['ADMIN','SOPORTE']` | `['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']` (decisión D4). |
| `actualizarPrioridadTicketsLote` | `['ADMIN','SOPORTE','JEFE_SOPORTE']` | **Solo `ADMIN`** (decisión D3, 2026-10-30). |
| `rechazarTicketJefe` | jefaturas + ADMIN | Añadir `JEFE_NOC`. |
| `cancelarTicketAdmin` / `cancelarActividadAdmin` | `['ADMIN']` | Todos los roles operativos **menos `TECNICO`**. |
| `Catalogos_Admin.gs` (CRUDs) | `permitir_(['ADMIN'])` para todo | CRUD parcial por entidad según §2.1 (Clientes/Escuelas/Materiales/Infraestructura/Actividades/Técnicos/Zonas). |
| Navegación UI | 8 roles completos en `App_Core.js.html` | Vistas habilitadas para `ADMIN`, `JEFE_SOPORTE`, `JEFE_NOC`, `PROGRAMACION` (incluye Rechazar Auditoría y Flota), `SOPORTE`, `NOC`, `TECNICO`, `BODEGA`. |
| SmartHub (`Views_SmartHub.html`) | `['ADMIN','SOPORTE','JEFE_SOPORTE','PROGRAMACION']` | Añadir `NOC`, `JEFE_NOC`; `TECNICO` y `BODEGA` solo lectura filtrada con DTOs sanitizados (`sanitizarTicketPorRol_`). |

---

## 8. Pendientes y Deuda Técnica (Backlog de Roles)

### 📧 Política de Notificaciones por Correo (decidida)
- ❌ **Al CREAR un ticket:** no se envía correo.
- ❌ **Al entrar a `Auditar`:** no se avisa a las jefaturas (consulta manual en la vista de Auditoría).
- ✅ **Al PROGRAMAR una actividad → correo "por ticket"** (inmediato) al `TECNICO` asignado **y a `BODEGA`** (`PROGRAMADO`/`REPROGRAMADO`).
- ✅ **Digest global diario** (6:00 PM + rescate 10:00 PM; se **omite si está vacío**) a **todos los involucrados**: `TECNICOS`, `BODEGA`, jefaturas y `PROGRAMACION`. Es un **recordatorio** que **re-incluye TODOS** los tickets del día siguiente, **aunque ya se hayan avisado** por correo-por-ticket (no excluye lo ya notificado).
- ✅ **Al CANCELAR/REPROGRAMAR una actividad ya programada:** aviso a todos los involucrados (ver [P-03]). Si además **ya había sido avisada** por correo-por-ticket, al **reprogramar** se **re-envía un nuevo correo-por-ticket actualizado** (`Técnico + Bodega`).
- 🔘 **Toggle por usuario:** una columna general en `Usuarios` (`alerta_material_email`) controla el envío.

### [P-01] Panel de Frecuencias de APs — `JEFE_NOC` ⏳
Panel por Rebote/Torre que liste los APs de esa infraestructura con su frecuencia, más un Dashboard global para **evitar colisión de frecuencias** (reemplaza el Excel actual del NOC). **Estado:** pendiente de diseño detallado (ver `rol_jefe_noc.md` §5).

### [P-02] Vínculo Usuario ↔ Técnico por email ⏳
La identidad del `TECNICO` se resuelve por la coincidencia `Usuarios.email == Tecnicos.email`. Hoy la restricción de acceso por correo "no se ha podido implementar bien". Necesario para el filtrado de visibilidad.

### [P-03] Notificación de cambios de agenda (cancelación / reprogramación / desplazamiento) ⏳
**Comportamiento definido por el usuario (2026-10-29):**
- Cuando una actividad **ya programada** se **cancela** o se **reprograma/mueve** (incluso el **mismo día**), se **notifica por correo a TODOS los involucrados**: `PROGRAMACION`, Jefaturas, `BODEGA` y `TECNICOS`.
- La actividad **CANCELADA** aparece **en ROJO ("alarmada")** al `TECNICO` y a `BODEGA` (y a todos) **durante el día en que se canceló**, y el ticket pasa a estado **`Cerrado`** pero visualmente marcado como **cancelado**.
- Si se **reprograma**, se avisa a todos los involucrados con la nueva fecha/agenda.
- **Estado:** comportamiento claro; **diseño técnico pendiente** (triggers, plantillas de correo, marcado visual "alarmado"/rojo). No implementar aún.

### [P-04] Infraestructura de correos (MailApp + Triggers) ⏳
El proyecto aún **no usa** correo. Se requiere definir: `MailApp`/`GmailApp`, cuota diaria, triggers por tiempo (6:00 PM + rescate 10:00 PM para digests) y preferencias por usuario (`Usuarios.alerta_material_email`). Base para notificaciones de `TECNICO` y `BODEGA`. **Remitente decidido:** la **cuenta del despliegue** (`USER_DEPLOYING`, comportamiento por defecto de `MailApp`), sin cuenta dedicada.

### [H-07] Actualización en Cascada (Gobernanza de Datos) ⏳
Dado que las jefaturas y `PROGRAMACION` pueden modificar registros maestros (ej. renombrar un Técnico, editar un Cliente), se necesita lógica robusta (triggers o desnormalización) para que estos cambios no corrompan el historial visual de tickets ya cerrados.

### [P-05] Disparidad de alta Usuario ↔ Técnico ⏳
Los técnicos se crean en el catálogo `Tecnicos` (por `ADMIN` o jefaturas), pero el **usuario de acceso** en `Usuarios` solo lo crea `ADMIN` → doble paso y posible disparidad. Propuesta: al crear/editar un técnico con email, **precargar** su usuario `TECNICO` (inactivo hasta confirmación del `ADMIN`). Detalle en `rol_tecnico.md` §4.1.

---

### [H-03] Autenticación sin contraseña ⏳
`appsscript.json` declara `access=ANYONE_ANONYMOUS` + selector de perfiles: cualquiera con la URL puede identificarse como cualquier usuario activo. Riesgo de suplantación de rol. Mitigación vigente: auditoría en `Registro_Cambios` y Switcher de impersonación restringido a `ADMIN`.

### [H-05] Columna fantasma `sede` ⏳
`listarUsuariosActivosLogin` expone `sede` aunque no está en `HEADERS.Usuarios`. Columna fantasma: documentar o formalizar en el esquema.

### [H-06] `TECNICO` aún no es un rol logueable ⏳
Hoy `Tecnicos` es un catálogo, no un rol en `ROLES`. El acceso de técnicos está pendiente ([P-02]). Requiere añadir `TECNICO` a `ROLES` + vínculo por email `Usuarios.email == Tecnicos.email`.

---

## 9. Arquitectura Técnica del Portero de Permisos

```text
 AUTENTICACIÓN (sin contraseña)
 ┌────────────────────────────────────────────────────────────────┐
 │ Web App: executeAs=USER_DEPLOYING · access=ANYONE_ANONYMOUS     │  <- appsscript.json
 │ Selector de perfiles: lista usuarios ACTIVOS de la hoja Usuarios│
 │   -> el usuario se identifica eligiendo su tarjeta (no hay PIN) │
 └───────────────────────────┬────────────────────────────────────┘
                             ▼
        establecerUsuarioSesion_(id) -> valida activo=SI y rol en ROLES
                             ▼
   _memUsuarioActivo_ (memoria) + CacheService 'usr_act_<email>' (900 s)
                             ▼
 ┌────────────────────────────────────────────────────────────────┐
 │ usuario_()  -> identidad del ejecutor                           │
 │ permitir_(roles)  -> guardián de TODA función de escritura      │
 │ sesion()/verificarUsuarioEmail() -> permisos declarativos (4)   │
 └───────────────────────────┬────────────────────────────────────┘
                             ▼
   FRONTEND: construirNavegacion() oculta vistas por permiso
             (admin / programar / rol JEFE_SOPORTE / JEFE_NOC)
```

### 9.1 Reglas de oro
1. **Toda escritura usa `permitir_([...])`** — declarar siempre la lista blanca de roles.
2. **`ROLES` es el portero de autenticación** — añadir un rol aquí es obligatorio.
3. **`ADMIN` exenta el workflow** — puede cualquier transición de estado.
4. **El frontend solo oculta; no autoriza.** El filtrado real es backend.

## 10. Checklist Operativo para Adición de un Rol Nuevo

```text
[ ] 1. Core.gs -> agregar el rol a ROLES (portero de autenticación)
[ ] 2. Core.gs -> sesion() y verificarUsuarioEmail(): definir los permisos declarativos
[ ] 3. Core.gs -> incluir el rol en los permitir_([...]) de las funciones que le correspondan
[ ] 4. Views_Auth_Perfiles.html -> añadir entrada en roleStyles (color + ícono)
[ ] 5. Index.html -> añadir nav-item y bottom-nav-item de su vista (si aplica)
[ ] 6. App_Core.js.html -> registrar la ruta en navegar() y la lógica en construirNavegacion()
[ ] 7. Tickets_Service.gs / Core.gs -> aplicar DTO restringido en sanitizarTicketPorRol_()
[ ] 8. Actualizar este documento (contexto_global_de_roles.md) y PLAN_IMPLEMENTACION_ROLES_v8.md
[ ] 9. Probar en navegador (regla #1 de AGENTS.md) con la cuenta del rol nuevo
```

## 11. Glosario Técnico y Aclaraciones de Alcance

- **`TECNICO`** es rol de login en el objetivo (to-be); hoy solo existe como valor del catálogo `Tecnicos`.
- **No son roles de login:** `OPERATIVO`, `PERSONAL`. Aparecen solo como etiquetas de UI o valores de catálogo. El fallback del drawer es `'OPERATIVO'` cuando no hay rol.
- **`permitir_(roles)`** -> único guardián de escritura; lanza `'No tiene permisos para esta acción.'`
- **`ROLES`** -> único portero de autenticación.
- **`roleStyles`** -> presentación visual del rol en el selector de perfiles.
- **`esSoporte`** (frontend) -> agrupa `ADMIN + SOPORTE + JEFE_SOPORTE` para habilitar acciones en el modal SmartHub.

## 12. Trazabilidad del Inventario Técnico

El inventario `ROLES_SISTEMA.md` fue absorbido en este documento el 2026-10-30 para eliminar la dispersión documental, sin pérdida de información: sus matrices *as-is* viven en `PLAN_IMPLEMENTACION_ROLES_v8.md` PARTE 0; sus hallazgos exclusivos (H-03, H-05, H-06) en §8; su arquitectura de permisos, checklist y glosario en §9, §10 y §11.