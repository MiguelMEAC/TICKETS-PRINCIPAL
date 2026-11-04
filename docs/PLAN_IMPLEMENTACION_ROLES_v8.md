# 🚀 PLAN MAESTRO DE IMPLEMENTACIÓN — Roles v8.0
## Sistema de Gestión de Tickets · Google Apps Script + Sheets + HtmlService

> **Objetivo:** Llevar el código **desde 4 roles** (`ADMIN`, `SOPORTE`, `PROGRAMACION`, `JEFE_SOPORTE`) **hasta los 7 roles núcleo + `BODEGA`**, con lectura restringida por rol (DTO), nuevas vistas y arquitectura de correos.
> **Regla rectora:** *Mandan los documentos* (`contexto_global_de_roles.md`, `rol_*.md`, `MODULO_BODEGA.md`). El código se refactoriza para coincidir con ellos.
> **Última actualización:** 2026-10-29
> **Fuente de verdad funcional:** [contexto_global_de_roles.md](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/docs/contexto_global_de_roles.md)
> **Reglas del proyecto:** [AGENTS.md](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/AGENTS.md) (<800 líneas/archivo · `LockService` · pruebas en navegador obligatorias).

---

# 📑 ÍNDICE

- **Parte 0** — Estado actual (as-is) verificado
- **Parte 1** — Matriz objetivo (to-be)
- **Parte 2** — Fases del plan (F0 … F8)
- **Parte 3** — Tabla consolidada de cambios (archivo · línea · antes → después)
- **Parte 4** — Riesgos y reglas de ejecución
- **Parte 5** — Plan de pruebas en navegador (AGENTS.md)
- **Parte 6** — Orden de ejecución recomendado (checklist)

---

# PARTE 0 — ESTADO ACTUAL (AS-IS) VERIFICADO

## 0.1 Roles existentes en código

| Ubicación | Contenido actual |
|---|---|
| [Core.gs L12](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L12) | `const ROLES = ['ADMIN','SOPORTE','PROGRAMACION','JEFE_SOPORTE'];` |
| [Views_Auth_Perfiles.html L150-155](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Views_Auth_Perfiles.html#L150-L155) | `roleStyles` con 4 roles |
| [FormEsquemas_Tickets.js.html L197](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/FormEsquemas_Tickets.js.html#L197) | `c.opciones = ['ADMIN','SOPORTE','PROGRAMACION','JEFE_SOPORTE'];` |

> **❌ NO existe ninguna referencia** a `NOC`, `JEFE_NOC`, `TECNICO` (como rol) ni `BODEGA` en el código. **❌ NO existe** integración de correo (`MailApp`/`GmailApp`). **❌ NO existe** columna de preferencia de correo.

## 0.2 Funciones de escritura (permitir_ actual)

| Función | Archivo | Línea (permitir_) | Roles actuales |
|---|---|---|---|
| `crearTicket` | [Tickets_Operaciones.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_Operaciones.gs#L6-L8) | L8 | ADMIN, SOPORTE |
| `editarTicketAdmin` | [Tickets_Operaciones.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_Operaciones.gs#L87-L89) | L89 | ADMIN |
| `editarTicket` | [Tickets_Operaciones.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_Operaciones.gs#L243-L256) | L256 | ADMIN, SOPORTE, JEFE_SOPORTE |
| `registrarNuevoCliente` | [Tickets_Operaciones.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_Operaciones.gs#L448-L450) | L450 | ADMIN, SOPORTE |
| `cerrarTicket` | [Tickets_CicloVida.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_CicloVida.gs#L6-L8) | L8 | ADMIN, SOPORTE, JEFE_SOPORTE |
| `marcarComoAuditar` | [Tickets_CicloVida.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_CicloVida.gs#L120-L122) | L122 | ADMIN, SOPORTE, JEFE_SOPORTE |
| `aprobarTicketJefe` | [Tickets_CicloVida.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_CicloVida.gs#L185-L187) | L187 | ADMIN, JEFE_SOPORTE |
| `rechazarTicketJefe` | [Tickets_CicloVida.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_CicloVida.gs#L271-L273) | L273 | ADMIN, JEFE_SOPORTE |
| `subsanarEvidenciasTicket` | [Tickets_CicloVida.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_CicloVida.gs#L333-L335) | L335 | ADMIN, SOPORTE, JEFE_SOPORTE |
| `cambiarEstadoTicketAdmin` | [Tickets_CicloVida.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_CicloVida.gs#L398-L400) | L400 | ADMIN |
| `actualizarPrioridadTicketsLote` | [Tickets_CicloVida.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_CicloVida.gs#L440-L442) | L442 | ADMIN, SOPORTE, JEFE_SOPORTE |
| `programarTicket` | [Programacion.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Programacion.gs#L189-L191) | L191 | ADMIN, PROGRAMACION, JEFE_SOPORTE |
| `posponerTicket` | [Programacion.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Programacion.gs#L262-L264) | L264 | ADMIN, PROGRAMACION, SOPORTE, JEFE_SOPORTE |
| `confirmarVisitaTicket` | [Programacion.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Programacion.gs#L357-L359) | L359 | ADMIN, PROGRAMACION, SOPORTE, JEFE_SOPORTE |
| `marcarNovedadVisitaTicket` | [Programacion.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Programacion.gs#L411-L413) | L413 | ADMIN, PROGRAMACION, SOPORTE, JEFE_SOPORTE |
| `cancelarActividadAdmin` | [Programacion.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Programacion.gs#L459-L461) | L461 | ADMIN |
| `cancelarTicketAdmin` | [Tickets_CicloVida.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_CicloVida.gs#L103-L105) | L105 | ADMIN |
| `auditoria` | [Core.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L239-L240) | L240 | ADMIN |
| CRUD catálogos | [Admin.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Admin.gs#L271) (L271/310/328/416) | varios | ADMIN |

## 0.3 Lecturas SIN control de rol (riesgo H-02) — devuelven teléfono/GPS

| Función | Archivo | Línea | Devuelve campos sensibles |
|---|---|---|---|
| `detalleTicket` | [Consultas_Tickets.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Consultas_Tickets.gs#L141) | L141 | `telefono_entidad`, `telefono_respaldo`, `latitud`, `longitud`… |
| `listarTicketsPaginado` | [Consultas_Tickets.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Consultas_Tickets.gs#L285) | L285 | idem por cada ticket |
| `obtenerArranque` | [Consultas_Tickets.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Consultas_Tickets.gs#L38) | L38 | resumen global |
| `obtenerCatalogo` | [Consultas_Catalogos.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Consultas_Catalogos.gs#L298) | L298 | teléfono/GPS de clientes/escuelas/infra |

## 0.4 Frontend — puntos de gating y navegación

| Elemento | Archivo | Línea |
|---|---|---|
| `construirNavegacion()` | [App.js.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/App.js.html#L366-L389) | 366-389 |
| `navegar()` (rutas) | [App.js.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/App.js.html#L398-L445) | 423-439 |
| `abrirDrawerFacultades_()` | [App.js.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/App.js.html#L294-L364) | 294-364 |
| Sidebar nav-items | [Index.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Index.html#L187-L236) | 187-236 |
| Bottom-nav móvil | [Index.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Index.html#L344-L366) | 344-366 |
| `roleStyles` | [Views_Auth_Perfiles.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Views_Auth_Perfiles.html#L150-L156) | 150-156 |
| Gating SmartHub (4 listas) | [Views_SmartHub_ModalMarkup.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Views_SmartHub_ModalMarkup.html#L209-L253) | 209, 214, 231, 252 |
| Tarjeta Universal | [UI_TicketCard.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/UI_TicketCard.html#L594-L791) | 594-791 (**794 líneas → cerca del límite**) |

## 0.5 Esquema de datos

- `HEADERS.Usuarios` = `['email','nombre','rol','activo','fecha_creacion']` → [Core.gs L50](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L50). **Falta columna de correo.**
- **✅ `actualizarBaseDeDatos()` SÍ añade columnas faltantes** automáticamente → [Migraciones_Schema.gs L165 y L237-256](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Migraciones_Schema.gs#L165). No hace falta migración manual de columnas: basta con editar `HEADERS` y ejecutar `actualizarBaseDeDatos()`.

---

# PARTE 1 — MATRIZ OBJETIVO (TO-BE)

## 1.1 Roles y su definición

| Rol | Familia | Vistas | Lectura restringida |
|---|---|---|---|
| `ADMIN` | Superusuario | Todas | No |
| `JEFE_SOPORTE` | Jefatura | Todas − Admin | No |
| `JEFE_NOC` | Jefatura | Todas − Admin | No |
| `PROGRAMACION` | Logística | Mesa, Programación, SmartHub, Auditoría | No |
| `SOPORTE` | 1ª línea | Mesa, SmartHub | No |
| `NOC` | 2ª línea (Infra) | Mesa, SmartHub | No |
| `TECNICO` | Campo | **Solo SmartHub** | **Sí (solo sus tickets)** |
| `BODEGA` | Inventario | **Solo Bodega · Despachos** | **Sí (DTO mínimo)** |

## 1.2 Facultades objetivo (por función backend)

| Función | ADMIN | JEFE_SOP | JEFE_NOC | PROGRAM | SOPORTE | NOC | TECNICO | BODEGA |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| Crear ticket | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Editar ticket | ✅ | ✅ | ✅ | 🟨 logística | ✅ | ✅ | ❌ | ❌ |
| Agendar/despachar | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Posponer/confirmar/novedad | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Rechazar evidencias | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Enviar a Auditar (marcar atendido) | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Cierre definitivo (`cerrarTicket`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Editar tickets cerrados | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Cancelar (menos técnicos) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Cambio masivo de prioridad (lote) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Registrar nuevo cliente | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Reportar falta de material | — | — | — | — | — | — | — | ✅ |
| Hard Delete / Usuarios / Masivo | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

## 1.3 Identificación visual (solo selector/perfil)

| Rol | Color | Ícono (`roleStyles`) |
|---|---|---|
| `ADMIN` | Violeta | `shield_person` |
| `JEFE_SOPORTE` | Cielo | `verified_user` |
| `JEFE_NOC` | Petróleo | `settings_input_antenna` |
| `PROGRAMACION` | Ámbar | `calendar_month` |
| `SOPORTE` | Esmeralda | `support_agent` |
| `NOC` | Teal | `cell_tower` |
| `TECNICO` | Verde Oliva | `engineering` |
| `BODEGA` | *(pendiente, se define al crear su vista)* | *(pendiente)* |

> ⚠️ Los colores del rol son **solo para el selector/panel de perfil**. La UI general mantiene los colores corporativos para todos.

---

# PARTE 2 — FASES DEL PLAN

---

## 🟦 FASE 0 — PRERREQUISITOS Y ESQUEMA DE DATOS

> **Meta:** habilitar la "infraestructura de datos" mínima antes de tocar lógica.
> **Archivos:** `Core.gs`, ejecución de `actualizarBaseDeDatos()`.

### Paso F0.1 — Añadir los 4 roles al portero de autenticación

**Archivo:** [Core.gs L12](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L12)

```javascript
// ANTES
const ROLES = ['ADMIN','SOPORTE','PROGRAMACION','JEFE_SOPORTE'];

// DESPUÉS
const ROLES = ['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','SOPORTE','NOC','TECNICO','BODEGA'];
```

> Sin este paso, `establecerUsuarioSesion_` (L133) y `usuario_` (L195) **rechazan** cualquier usuario nuevo.

### Paso F0.2 — Añadir la columna de preferencia de correo

**Archivo:** [Core.gs L50](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L50)

```javascript
// ANTES
Usuarios:['email','nombre','rol','activo','fecha_creacion'],

// DESPUÉS
Usuarios:['email','nombre','rol','activo','fecha_creacion','alerta_material_email'],
```

> Esta **única columna** controla el envío de correos para `TECNICO` **y** `BODEGA` (decisión del usuario). Valores: `SI` / `NO` / vacío (=`NO`).

### Paso F0.3 — Materializar el esquema

- Ejecutar `inicializarSistema()` → `actualizarBaseDeDatos()` → [Migraciones_Schema.gs L165](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Migraciones_Schema.gs#L165).
- Verifica que la columna `alerta_material_email` aparezca al final de la hoja `Usuarios` (el motor la inserta automáticamente, L237-256).

✅ **Verificación F0:** en el Sheet, la hoja `Usuarios` tiene 6 columnas; los usuarios nuevos con rol `NOC`/`JEFE_NOC`/`TECNICO`/`BODEGA` + `activo=SI` **ya pueden loguearse** (selector de perfiles).

---

## 🟦 FASE 1 — BACKEND: SESIÓN Y PERMISOS DECLARATIVOS

> **Meta:** que `sesion()` y `verificarUsuarioEmail()` devuelvan la matriz correcta para los 7 roles y **arreglar el drift H-01** del drawer.

### Paso F1.1 — Reescribir `sesion()`

**Archivo:** [Core.gs L110-121](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L110-L121)

```javascript
// ANTES
function sesion() {
  const u = usuario_();
  return {
    usuario: u,
    permisos: {
      crear: ['ADMIN','SOPORTE'].includes(u.rol),
      programar: ['ADMIN','PROGRAMACION','JEFE_SOPORTE'].includes(u.rol),
      cerrar: ['ADMIN','SOPORTE','JEFE_SOPORTE'].includes(u.rol),
      admin: u.rol === 'ADMIN'
    }
  };
}

// DESPUÉS
function sesion() {
  const u = usuario_();
  return { usuario: u, permisos: permisosDeRol_(u.rol) };
}

// NUEVO helper (fuente única de verdad de permisos declarativos)
function permisosDeRol_(rol) {
  const esAdm = rol === 'ADMIN';
  const jefatura = ['JEFE_SOPORTE','JEFE_NOC'].includes(rol);
  const operativo = ['SOPORTE','NOC'].includes(rol);      // 1ª y 2ª línea
  const logistica = rol === 'PROGRAMACION';
  const campo = rol === 'TECNICO';
  const bodega = rol === 'BODEGA';
  return {
    crear:     esAdm || jefatura || operativo || logistica,
    editar:    esAdm || jefatura || operativo || logistica,   // logística: solo programación (validado en backend)
    programar: esAdm || jefatura || logistica,
    reasignar: esAdm || jefatura || logistica,
    cancelar:  esAdm || jefatura || operativo || logistica,   // todos menos TECNICO/BODEGA
    auditar:   esAdm || jefatura || logistica,
    cerrar:    esAdm || jefatura || logistica,
    admin:     esAdm,
    bodega:    bodega,
    campo:     campo
  };
}
```

### Paso F1.2 — Reescribir `verificarUsuarioEmail()`

**Archivo:** [Core.gs L144-157](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Core.gs#L144-L157) → mismo cambio: reemplazar el objeto `permisos` por `permisosDeRol_(u.rol)`.

### Paso F1.3 — Exponer la preferencia de correo en la sesión (opcional pero útil)

En `establecerUsuarioSesion_` (L136-140) y `usuario_()` (L197-201) añadir `alerta_material_email` al objeto `_memUsuarioActivo_` para que el frontend sepa el estado del toggle.

✅ **Verificación F1:** iniciar sesión con cada rol y abrir "Mis Facultades" (drawer) → los 7 badges deben reflejar la matriz de §1.2 sin drift.

---

## 🟦 FASE 2 — BACKEND: `permitir_` POR FUNCIÓN

> **Meta:** alinear las listas blancas de escritura con la matriz objetivo.
> **Regla:** toda lista se recalcula según §1.2.

### Paso F2.1 — Tabla exacta de nuevas listas `permitir_`

| # | Función | Archivo | Línea | Lista NUEVA |
|---|---|---|---|---|
| 1 | `crearTicket` | Tickets_Operaciones.gs | L8 | `['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']` |
| 2 | `editarTicket` | Tickets_Operaciones.gs | L256 | `['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']` + candado logístico (D1) |
| 3 | `editarTicketAdmin` | Tickets_Operaciones.gs | L89 | `['ADMIN']`  *(sin cambio)* |
| 4 | `registrarNuevoCliente` | Tickets_Operaciones.gs | L458 | `['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']` (D4) |
| 5 | `cerrarTicket` | Tickets_CicloVida.gs | L8 | `['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION']` (D2) |
| 6 | `marcarComoAuditar` | Tickets_CicloVida.gs | L122 | `['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']` |
| 7 | `aprobarTicketJefe` | Tickets_CicloVida.gs | L187 | `['ADMIN','JEFE_SOPORTE','JEFE_NOC']` |
| 8 | `rechazarTicketJefe` | Tickets_CicloVida.gs | L273 | `['ADMIN','JEFE_SOPORTE','JEFE_NOC']` |
| 9 | `subsanarEvidenciasTicket` | Tickets_CicloVida.gs | L335 | `['ADMIN','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']` |
| 10 | `cambiarEstadoTicketAdmin` | Tickets_CicloVida.gs | L400 | `['ADMIN']` *(sin cambio)* |
| 11 | `actualizarPrioridadTicketsLote` | Tickets_CicloVida.gs | L442 | `['ADMIN']` *(confirmado D3: masivo solo ADMIN)* |
| 12 | `programarTicket` | Programacion.gs | L191 | `['ADMIN','PROGRAMACION','JEFE_SOPORTE','JEFE_NOC']` |
| 13 | `posponerTicket` | Programacion.gs | L264 | `['ADMIN','PROGRAMACION','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']` |
| 14 | `confirmarVisitaTicket` | Programacion.gs | L359 | `['ADMIN','PROGRAMACION','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']` |
| 15 | `marcarNovedadVisitaTicket` | Programacion.gs | L413 | `['ADMIN','PROGRAMACION','SOPORTE','NOC','JEFE_SOPORTE','JEFE_NOC']` |
| 16 | `cancelarActividadAdmin` | Programacion.gs | L461 | `['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','SOPORTE','NOC']` |
| 17 | `cancelarTicketAdmin` | Tickets_CicloVida.gs | L105 | `['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','SOPORTE','NOC']` |
| 18 | `auditoria` | Core.gs | L252 | `['ADMIN']` *(sin cambio: log de cambios = solo ADMIN)* |

> ⚠️ **Corrección de F1 derivada de D2:** `permisosDeRol_(rol)` declara hoy `cerrar` = `esAdm||jefatura||logistica` (SOPORTE/NOC en `false`). Al conservar `SOPORTE` en `cerrarTicket`, la clave `cerrar` debe pasar a `esAdm||jefatura||operativo||logistica` para eliminar el drift declarativo (C3).

### Registro de decisiones (2026-10-30) — auditoría F0/F1/F2

| ID | Decisión | Impacto |
|---|---|---|
| **D1** | `PROGRAMACION` edita el ticket desde el panel de tickets **solo en logística** (fecha/hora/técnico/zona/vehículo/notas/personalRequerido); la programación se edita desde el panel de programación (`programarTicket`). | Se **conserva** el candado F2.2; se elimina la condición de código muerto al incluir `PROGRAMACION` en el `permitir_` de `editarTicket`. |
| **D2** | `SOPORTE` **conserva** `cerrarTicket` (y `NOC` por paridad de espejo). Supersede la prohibición de [rol_soporte.md](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/docs/rol_soporte.md). | `cerrarTicket` = ADMIN, SOPORTE, NOC, JEFE_SOPORTE, JEFE_NOC, PROGRAMACION. Ajustar `permisosDeRol_` (`cerrar`). |
| **D3** | `actualizarPrioridadTicketsLote` = **solo ADMIN**. | SOPORTE/JEFE_SOPORTE pierden el cambio masivo de prioridad. |
| **D4** | `registrarNuevoCliente` = ADMIN, SOPORTE, NOC, JEFE_SOPORTE, JEFE_NOC, **PROGRAMACION**. | Se amplía respecto al plan original (`ADMIN/SOPORTE/NOC`). |
| **D5** | `marcarComoAuditar` (enviar a Auditar) = **sin `PROGRAMACION`** (ADMIN, SOPORTE, NOC, JEFE_SOPORTE, JEFE_NOC). | Confirmado: la fila 6 de F2.1 no cambia. `PROGRAMACION` **sí** cierra (F2.1 fila 5) pero **no** envía a Auditar. |
| **D6** | `TECNICO` y `BODEGA` quedan **ocultos en el login/selector** hasta que sus vistas existan (F5 para TECNICO, F7 para BODEGA). | Aunque ya estén en `ROLES`, no se muestran como opción de acceso hasta completar sus fases. |

### Paso F2.2 — Blindar la edición de `PROGRAMACION` (solo logística) — ✅ CONFIRMADO (D1)

> **Decisión D1 (2026-10-30):** se **conserva** este candado. Una vez que `editarTicket` incluya `PROGRAMACION` en L256, el candado deja de ser código muerto. La edición de la **programación** (reagendar) no pasa por aquí: va por `programarTicket` desde el panel de programación.

En `editarTicket` (tras L256) el candado debe filtrar solo las claves logísticas del payload. **Ojo:** el nombre real de la clave del payload es `personalRequerido` (ver [Tickets_Operaciones.gs L269](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Tickets_Operaciones.gs#L264-L271)), no `personal_requerido`:

```javascript
if (u.rol === 'PROGRAMACION') {
  const permitidos = ['ticketId', 'motivo', 'personalRequerido'];
  const intenta = Object.keys(payload || {}).filter(k => !permitidos.includes(k));
  if (intenta.length) throw new Error('PROGRAMACION solo puede editar la logística del ticket.');
  payload = { ticketId: ticketId, motivo: payload.motivo, personalRequerido: payload.personalRequerido };
}
```

✅ **Verificación F2:** con cada rol, intentar una acción no permitida por `ejecutarApi` → debe lanzar `'No tiene permisos para esta acción.'`.

---

## 🟦 FASE 3 — BACKEND: LECTURA RESTRINGIDA (DTO POR ROL) — *crítico H-02*

> **Meta:** que `TECNICO` solo reciba SUS tickets y campos mínimos; que `BODEGA` reciba solo técnico/material/propósito. Hoy **cualquiera lee todo**.

### Paso F3.1 — Guardia de rol en lecturas

**Archivo:** [Consultas_Tickets.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Consultas_Tickets.gs)

En `detalleTicket` (L141), `listarTicketsPaginado` (L285) y `obtenerArranque` (L38):

```javascript
function listarTicketsPaginado(filtros) {
  const u = usuario_();                       // ya existe llamada a usuario_()
  // ... lógica existente ...
  // ANTES de devolver, proyectar según rol:
  return proyectarTicketsPorRol_(tickets, u);
}
```

### Paso F3.2 — Proyector central de DTO (nuevo helper en `Core.gs`)

```javascript
function proyectarTicketsPorRol_(tickets, u) {
  const TECNICO = 'TECNICO', BODEGA = 'BODEGA';
  if (u.rol === TECNICO) {
    const email = String(u.email || '').toLowerCase();
    const miTecnicoId = tecnicoIdPorEmail_(email);          // ver F5
    return tickets
      .filter(t => String(t.tecnico_id || '') === String(miTecnicoId))
      .map(t => ({
        ticket_id: t.ticket_id, estado: t.estado,
        entidad_nombre: t.entidad_nombre, actividad_nombre: t.actividad_nombre,
        direccion_servicio: t.direccion_servicio, descripcion: t.descripcion,
        materiales: t.materiales,
        telefono_entidad: t.telefono_entidad, telefono_respaldo: t.telefono_respaldo,
        contacto_respaldo_nombre: t.contacto_respaldo_nombre, contacto_respaldo_cargo: t.contacto_respaldo_cargo,
        latitud: t.latitud, longitud: t.longitud,
        fecha_programada: t.fecha_programada, hora_programada: t.hora_programada,
        estado_visita: t.estado_visita, puntos_otorgados: t.puntos_otorgados
        // se OMITEN: evidencias_url, creado_por, actualizado_por, etc.
      }));
  }
  if (u.rol === BODEGA) {
    return tickets
      .filter(t => (t.materiales || '').toString().trim() !== '')   // solo con material
      .map(t => ({
        ticket_id: t.ticket_id, tecnico_asignado: t.tecnico_asignado,
        fecha_programada: t.fecha_programada, actividad_nombre: t.actividad_nombre,
        materiales: t.materiales, descripcion: t.descripcion
        // se OMITEN: teléfono, GPS, evidencias, cliente
      }));
  }
  return tickets; // ADMIN/Jefaturas/Programación/Soporte/NOC: sin restricción
}
```

> ⚠️ `detalleTicket` para `TECNICO` debe **rechazar** cualquier `ticket_id` que no le pertenezca (no filtrar en silencio).
> ⚠️ `obtenerCatalogo` ([Consultas_Catalogos.gs L298](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Consultas_Catalogos.gs#L298)) debe devolver `[]` para `TECNICO` y `BODEGA`.

✅ **Verificación F3:** con cuenta `TECNICO`, `listarTicketsPaginado` devuelve solo sus tickets; `ejecutarApi('detalleTicket',[ajeno])` lanza error.

---

## 🟦 FASE 4 — BACKEND: NOC / JEFE_NOC (Infraestructura + cola auditoría)

### Paso F4.1 — "Infraestructura primero" = orden (no filtro)

**Archivo:** [Consultas_Tickets.gs L285 (`listarTicketsPaginado`)](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Consultas_Tickets.gs#L285)

```javascript
// NOC y JEFE_NOC: los tickets con tipo_entidad === 'INFRAESTRUCTURA' van arriba
if (['NOC','JEFE_NOC'].includes(u.rol)) {
  tickets.sort((a,b) => {
    const ai = String(a.tipo_entidad||'').toUpperCase() === 'INFRAESTRUCTURA' ? 0 : 1;
    const bi = String(b.tipo_entidad||'').toUpperCase() === 'INFRAESTRUCTURA' ? 0 : 1;
    return ai - bi;
  });
}
```

### Paso F4.2 — `NOC` puede gestionar el CRUD de Infraestructura

**Archivo:** [Admin.gs](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Admin.gs) — funciones `guardarEntidadAdmin` (L271), `desactivarEntidadAdmin` (L310), `listarEntidadAdminPaginado` (L328), `obtenerIndiceEntidadAdmin` (L95).

```javascript
// ANTES (en cada una)
permitir_(['ADMIN']);

// DESPUÉS (solo para la entidad Infraestructura)
const u = permitir_(['ADMIN','NOC']);
const entidad = String((datos && datos.entidad) || '').trim();
if (u.rol === 'NOC' && entidad !== 'Infraestructura') {
  throw new Error('NOC solo puede gestionar el catálogo Infraestructura.');
}
```

> `JEFE_NOC` también entra aquí (CRUD Infraestructura, igual que jefaturas sobre el resto): usar `['ADMIN','NOC','JEFE_NOC']` y la misma validación.

### Paso F4.3 — `NOC`/`JEFE_NOC`: precargar `INFRAESTRUCTURA` al crear ticket

**Archivo:** [FormEsquemas_Tickets.js.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/FormEsquemas_Tickets.js.html) — en el esquema de creación, cuando `estado.sesion.usuario.rol ∈ ['NOC','JEFE_NOC']`, preseleccionar `tipo_entidad = 'INFRAESTRUCTURA'` (editable).

✅ **Verificación F4:** NOC ve infra arriba, gestiona el catálogo Infra, y el formulario de creación precarga INFRAESTRUCTURA.

---

## 🟦 FASE 5 — TECNICO (agenda personal + vínculo por email)

### Paso F5.1 — Helper de identidad Usuario ↔ Técnico

**Archivo:** `Core.gs` (nuevo helper)

```javascript
function tecnicoIdPorEmail_(email) {
  const e = String(email || '').toLowerCase().trim();
  const t = rows_('Tecnicos').find(x => String(x.email || '').toLowerCase().trim() === e);
  return t ? t.tecnico_id : null;
}
```

> Si el email del usuario no coincide con ningún `Tecnicos.email`, el TECNICO **no verá nada** (decisión del usuario). Ver [P-05].

### Paso F5.2 — Vista por defecto `smarthub` para TECNICO

**Archivo:** [App.js.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/App.js.html)

- En la carga inicial (tras L245, cuando `estado.sesion` se setea): si `rol === 'TECNICO'`, forzar `navegar('smarthub')`.
- En `navegar()` (L423-439): TECNICO no debe poder navegar a otras rutas → el gating de F6 lo oculta.

### Paso F5.3 — Agenda personal plana (SmartHub TECNICO)

**Archivo:** [Views_SmartHub_ModalControlador.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Views_SmartHub_ModalControlador.html) — `vistaSmartHub()` L272.

- Si `rol === 'TECNICO'`: renderizar **lista plana** (hoy/mañana) usando la Tarjeta Universal en modo lectura (`opts.soloLectura = true`).
- El modal de detalle: **ocultar** botones de creación/edición/confirmar/novedad/cerrar. Solo lectura + copiar teléfono + Mini-Mapa + historial completo de novedades.

✅ **Verificación F5:** TECNICO entra y ve solo su agenda; intentar confirmar/novedad → sin botones en UI y bloqueado en backend.

---

## 🟦 FASE 6 — FRONTEND: NAVEGACIÓN, ESTILOS Y DRAWER

### Paso F6.1 — `roleStyles`: añadir los 4 roles

**Archivo:** [Views_Auth_Perfiles.html L150-155](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Views_Auth_Perfiles.html#L150-L155)

```javascript
const roleStyles = {
  'ADMIN':         { bg:'bg-violet-50',  text:'text-violet-700',  border:'border-violet-200',  ring:'hover:ring-violet-400',  badgeBg:'bg-violet-100',  badgeText:'text-violet-800',  icon:'shield_person' },
  'PROGRAMACION':  { bg:'bg-amber-50',   text:'text-amber-700',   border:'border-amber-200',   ring:'hover:ring-amber-400',   badgeBg:'bg-amber-100',   badgeText:'text-amber-800',   icon:'calendar_month' },
  'JEFE_SOPORTE':  { bg:'bg-sky-50',     text:'text-sky-700',     border:'border-sky-200',     ring:'hover:ring-sky-400',     badgeBg:'bg-sky-100',     badgeText:'text-sky-800',     icon:'verified_user' },
  'JEFE_NOC':      { bg:'bg-cyan-50',    text:'text-cyan-800',    border:'border-cyan-200',    ring:'hover:ring-cyan-400',    badgeBg:'bg-cyan-100',    badgeText:'text-cyan-900',    icon:'settings_input_antenna' },
  'SOPORTE':       { bg:'bg-emerald-50', text:'text-emerald-700', border:'border-emerald-200', ring:'hover:ring-emerald-400', badgeBg:'bg-emerald-100', badgeText:'text-emerald-800', icon:'support_agent' },
  'NOC':           { bg:'bg-teal-50',    text:'text-teal-700',    border:'border-teal-200',    ring:'hover:ring-teal-400',    badgeBg:'bg-teal-100',    badgeText:'text-teal-800',    icon:'cell_tower' },
  'TECNICO':       { bg:'bg-lime-50',    text:'text-lime-700',    border:'border-lime-200',    ring:'hover:ring-lime-400',    badgeBg:'bg-lime-100',    badgeText:'text-lime-800',    icon:'engineering' },
  'BODEGA':        { bg:'bg-orange-50',  text:'text-orange-700',  border:'border-orange-200',  ring:'hover:ring-orange-400',  badgeBg:'bg-orange-100',  badgeText:'text-orange-800',  icon:'inventory_2' }
};
```

### Paso F6.2 — `construirNavegacion()`: gating de los nuevos roles

**Archivo:** [App.js.html L366-389](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/App.js.html#L366-L389)

```javascript
function construirNavegacion() {
  const p = (estado.sesion && estado.sesion.permisos) || {};
  const rol = (estado.sesion && estado.sesion.usuario && estado.sesion.usuario.rol) || '';
  const ok = (sel, cond) => { const el = document.querySelector(sel); if (el && !cond) el.classList.add('hidden'); };

  if (!p.admin) { $('#seccionAdminHeader')?.classList.add('hidden'); $('#navAdmin')?.classList.add('hidden'); }
  ok('a[data-view="auditoria"]', rol === 'JEFE_SOPORTE' || rol === 'JEFE_NOC' || p.admin || rol === 'PROGRAMACION');
  ok('a[data-view="programar"]', !!p.programar);
  ok('a[data-view="consultar"]', rol !== 'TECNICO' && rol !== 'BODEGA');
  ok('a[data-view="smarthub"]', rol !== 'BODEGA');

  // Vista exclusiva Bodega
  const linkBodega = document.querySelector('a[data-view="bodega"]');
  if (linkBodega) linkBodega.classList.toggle('hidden', rol !== 'BODEGA');
  const linkReportes = document.querySelector('a[data-view="reportes"]');
  if (linkReportes) linkReportes.classList.toggle('hidden', !p.admin);

  // TECNICO: solo SmartHub
  if (rol === 'TECNICO') document.querySelectorAll('.nav-item:not([data-view="smarthub"])').forEach(e => e.classList.add('hidden'));
}
```

> ⚠️ Corrige además H-01 (Auditoría hoy solo `JEFE_SOPORTE`).

### Paso F6.3 — `navegar()`: ruta `bodega`

**Archivo:** [App.js.html L423-439](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/App.js.html#L423-L439) → añadir:

```javascript
bodega: () => (typeof vistaBodega === 'function' ? vistaBodega() : Promise.reject(new Error('La vista Bodega no está disponible.'))),
```

### Paso F6.4 — `Index.html`: nav-item y bottom-nav de Bodega

**Archivo:** [Index.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Index.html) — insertar tras L215 (cierre de `auditoria`) un nuevo `<a data-view="bodega">` (ícono `inventory_2`, texto "Bodega · Despachos"), y en el bottom-nav (L346-361) un botón equivalente (oculto por defecto; `construirNavegacion` lo muestra solo a BODEGA).

### Paso F6.5 — `FormEsquemas_Tickets.js.html`: lista de roles

**Archivo:** [FormEsquemas_Tickets.js.html L197](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/FormEsquemas_Tickets.js.html#L197)

```javascript
// ANTES
c.opciones = ['ADMIN', 'SOPORTE', 'PROGRAMACION', 'JEFE_SOPORTE'];
// DESPUÉS
c.opciones = ['ADMIN','JEFE_SOPORTE','JEFE_NOC','PROGRAMACION','SOPORTE','NOC','TECNICO','BODEGA'];
```

### Paso F6.6 — Drawer "Mis Facultades": alinear etiquetas

**Archivo:** [App.js.html L300-308](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/App.js.html#L300-L308) — los `key` (`crear, editar, programar, reasignar, cancelar, auditar, admin`) ya coinciden con el nuevo `permisosDeRol_()`. Añadir `bodega` y `campo` si se desea mostrarlos. Así se cierra H-01.

✅ **Verificación F6:** cada rol ve solo su menú; BODEGA solo su vista; TECNICO solo SmartHub; el drawer muestra activos correctos.

---

## 🟦 FASE 7 — VISTA BODEGA (módulo nuevo)

> **Meta:** implementar el módulo descrito en [MODULO_BODEGA.md](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/docs/MODULO_BODEGA.md). Reutiliza la Tarjeta Universal.

### Paso F7.1 — Backend nuevo `Consultas_Bodega.gs` (nuevo archivo)

Funciones:
- `listarDespachosBodega_(filtro)` → usa `proyectarTicketsPorRol_` (F3, rama BODEGA). Default: mañana; historial por rango.
- `reportarFaltaMaterial(ticketId, motivo)` → `permitir_(['BODEGA'])` + `conLock_()` + `validarTransicion('Programado','PENDIENTE_REPROGRAMACION','BODEGA')` + `audit_` + disparo de correo (F8). Registra evento `FALTA_MATERIAL` en `Asignaciones` (append-only).

### Paso F7.2 — Frontend `Views_Bodega_Vista.html` (nuevo archivo)

- `vistaBodega()` con switch **Por Técnico / Por Ticket**.
- Render con `renderizarTicketCardUniversal_(t, { contexto:'bodega', soloLectura:true })`.
- Botón único de acción: **Reportar falta de material** (modal con motivo obligatorio).

> ⚠️ **Presupuesto de líneas:** `UI_TicketCard.html` ya tiene **794 L**. Si la tarjeta debe cambiar para el contexto `bodega`, extraer el render a un fragmento `< 800 L`. Si `Views_Bodega_Vista.html` se acerca a 780 L, modularizar (SRP).

✅ **Verificación F7:** BODEGA ve despachos de mañana, cambia la agrupación, reporta falta de material → ticket pasa a `PENDIENTE_REPROGRAMACION`.

---

## 🟦 FASE 8 — ARQUITECTURA DE CORREOS (nuevo)

> **Meta:** implementar los **dos tipos de correo** (por ticket + digest global). Hoy **no existe** integración de correo.

### Paso F8.1 — Nuevo archivo `Notificaciones.gs`

- `enviarCorreoTicket_(ticket, asignacion)` → **por ticket** al programar: destinatarios `TECNICO` (email de `Tecnicos` del `tecnico_id`) **+** `BODEGA`. Contenido: actividad, entidad, fecha/hora, técnicos, materiales.
- `enviarDigestGlobal_()` → **digest diario** (día siguiente). Destinatarios: todos los involucrados con `alerta_material_email = 'SI'` (Técnicos, Bodega, jefaturas, Programación). Re-incluye **TODO** (recordatorio).
- Usa `MailApp.sendEmail({...})` con remitente = **cuenta del despliegue**.
- Se **omite** si no hay tickets para mañana.

### Paso F8.2 — Enganchar el correo por ticket en `programarTicket`

**Archivo:** [Programacion.gs L206/L244](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/Programacion.gs#L189-L244)

```javascript
const evento = esReprog ? 'REPROGRAMADO' : 'PROGRAMADO';
// ... tras crear la asignación ...
try { enviarCorreoTicket_(ticket, asignacion); } catch(e) { /* no romper la transacción */ }
```

> ⚠️ **Reprogramación:** si ya había sido avisada, este mismo `enviarCorreoTicket_` **re-envía** el correo actualizado (decisión del usuario).

### Paso F8.3 — Triggers de tiempo (6:00 PM + 10:00 PM)

Crear con `ScriptApp.newTrigger('enviarDigestGlobal_').timeBased().atHour(18)...` (y 22h rescate). **Se documenta el comando; la creación del trigger se hace 1 vez** desde el editor GAS o `inicializarSistema()`.

### Paso F8.4 — Toggle por usuario

- Columna `Usuarios.alerta_material_email` (F0.2).
- En la vista de usuario (perfil) exponer un switch que llame a `guardarEntidadAdmin`/`update_` sobre `Usuarios`.

✅ **Verificación F8:** programar un ticket → llega correo por ticket a técnico + bodega; ejecutar `enviarDigestGlobal_()` manualmente → digest a todos con toggle SI; sin tickets → no envía.

---

## 🟦 FASE 9 — PENDIENTES DOCUMENTADOS (no bloqueantes)

| ID | Tema | Alcance | Notas |
|---|---|---|---|
| **P-01** | Panel de Frecuencias de APs (`JEFE_NOC`) | Vista/consulta nueva agregada por AP/frecuencia | 100% pendiente; requiere catálogo de APs. |
| **P-02** | Login/vínculo por email del técnico | Sustituir selector por identificación por email | Por ahora se mantiene el login actual (F5). |
| **P-03** | Notificación de cambios de agenda | Cancelar/reprogramar → aviso a todos | Se apoya en F8. Actividad en **ROJO el día del evento**. |
| **P-04** | Infraestructura de correos | `MailApp` + triggers | Cubierto por F8; se lista como dependencia. |
| **P-05** | Disparidad Usuario ↔ Técnico | Auto-precarga de usuario inactivo | Al crear `Tecnicos`, precargar `Usuarios` con `activo='NO'`; ADMIN confirma. |
| **H-07** | Actualización en cascada | Renombrar maestros corrompe historial | Diseño de gobernanza de datos pendiente. |

---

# PARTE 3 — TABLA CONSOLIDADA DE CAMBIOS

## 3.1 Archivos EXISTENTES a modificar

| # | Archivo | Línea(s) | Cambio | Fase |
|---|---|---|---|---|
| 1 | Core.gs | L12 | `ROLES` += NOC, JEFE_NOC, TECNICO, BODEGA | F0 |
| 2 | Core.gs | L50 | `HEADERS.Usuarios` += `alerta_material_email` | F0 |
| 3 | Core.gs | L110-121 | `sesion()` → `permisosDeRol_()` | F1 |
| 4 | Core.gs | L144-157 | `verificarUsuarioEmail()` → `permisosDeRol_()` | F1 |
| 5 | Core.gs | L136-140 / L197-201 | exponer `alerta_material_email` en sesión | F1 |
| 6 | Core.gs | (nuevo) | helpers `permisosDeRol_`, `proyectarTicketsPorRol_`, `tecnicoIdPorEmail_` | F1/F3/F5 |
| 7 | Tickets_Operaciones.gs | L8 | `crearTicket` permitir_ | F2 |
| 8 | Tickets_Operaciones.gs | L256 (+ 258) | `editarTicket` permitir_ + candado PROGRAMACION | F2 |
| 9 | Tickets_Operaciones.gs | L458 | `registrarNuevoCliente` permitir_ | F2 |
| 10 | Tickets_CicloVida.gs | L8 | `cerrarTicket` permitir_ | F2 |
| 11 | Tickets_CicloVida.gs | L122 | `marcarComoAuditar` permitir_ | F2 |
| 12 | Tickets_CicloVida.gs | L187 | `aprobarTicketJefe` permitir_ | F2 |
| 13 | Tickets_CicloVida.gs | L273 | `rechazarTicketJefe` permitir_ | F2 |
| 14 | Tickets_CicloVida.gs | L335 | `subsanarEvidenciasTicket` permitir_ | F2 |
| 15 | Tickets_CicloVida.gs | L442 | `actualizarPrioridadTicketsLote` permitir_ | F2 |
| 16 | Tickets_CicloVida.gs | L105 | `cancelarTicketAdmin` permitir_ | F2 |
| 17 | Programacion.gs | L191 | `programarTicket` permitir_ | F2 |
| 18 | Programacion.gs | L264 | `posponerTicket` permitir_ | F2 |
| 19 | Programacion.gs | L359 | `confirmarVisitaTicket` permitir_ | F2 |
| 20 | Programacion.gs | L413 | `marcarNovedadVisitaTicket` permitir_ | F2 |
| 21 | Programacion.gs | L461 | `cancelarActividadAdmin` permitir_ | F2 |
| 22 | Programacion.gs | L206/L244 | enganchar `enviarCorreoTicket_()` | F8 |
| 23 | Consultas_Tickets.gs | L38 / L141 / L285 | proyectar según rol + orden infra NOC | F3/F4 |
| 24 | Consultas_Catalogos.gs | L298 | `obtenerCatalogo` → `[]` para TECNICO/BODEGA | F3 |
| 25 | Admin.gs | L95/271/310/328 | permitir NOC/JEFE_NOC en Infraestructura | F4 |
| 26 | Views_Auth_Perfiles.html | L150-155 | `roleStyles` += 4 roles | F6 |
| 27 | App.js.html | L366-389 | `construirNavegacion()` gating | F6 |
| 28 | App.js.html | L423-439 | ruta `bodega` | F6/F7 |
| 29 | App.js.html | L245+ | default view TECNICO = smarthub | F5 |
| 30 | App.js.html | L300-308 | drawer alineado | F6 |
| 31 | Index.html | L215-216 / L346-361 | nav-item + bottom-nav Bodega | F6 |
| 32 | FormEsquemas_Tickets.js.html | L197 | lista de roles | F6 |
| 33 | FormEsquemas_Tickets.js.html | (esquema creación) | precarga INFRAESTRUCTURA para NOC/JEFE_NOC | F4 |
| 34 | Views_SmartHub_ModalControlador.html | L272+ | agenda plana TECNICO | F5 |
| 35 | Views_SmartHub_ModalMarkup.html | L209/214/231/252 | gating (opcional, revisar) | F6 |

## 3.2 Archivos NUEVOS a crear

| # | Archivo | Propósito | Fase |
|---|---|---|---|
| N1 | `Notificaciones.gs` | Correo por ticket + digest global | F8 |
| N2 | `Consultas_Bodega.gs` | Endpoints Bodega (DTO + reportar falta) | F7 |
| N3 | `Views_Bodega_Vista.html` | Vista "Bodega · Despachos" | F7 |

> **Restricción de arquitectura:** ningún archivo debe superar **800 líneas**. Si un archivo se acerca a 780, modularizar (SRP).

---

# PARTE 4 — RIESGOS Y REGLAS DE EJECUCIÓN

| # | Riesgo | Mitigación |
|---|---|---|
| R-01 | **Colisión de identificadores globales** en GAS (todos los scripts comparten `window`). | No declarar `const/let` en raíz con nombres de funciones globales (`sanearFechaProgUI_`, `sanearHoraProgUI_`…). Consumir de [UI_Formatters.js.html](file:///d:/Documents/MIGUEL%20ARDILA/SistemaGestionTickets/SistemaGestionTickets/UI_Formatters.js.html). |
| R-02 | **`UI_TicketCard.html` en 794 L** (límite 800). | Cualquier cambio en la tarjeta debe acompañarse de extracción si supera el límite. |
| R-03 | **Lecturas abiertas (H-02)** exponen teléfono/GPS vía `ejecutarApi`. | F3 es **prioritaria** antes de habilitar TECNICO/BODEGA en producción. |
| R-04 | **Regresión de roles existentes** al cambiar `permitir_`. | Probar los 4 roles actuales tras cada fase (Parte 5). |
| R-05 | **Escritura sin lock.** | Toda nueva escritura (F7 `reportarFaltaMaterial`) usa `conLock_()`. |
| R-06 | **Duplicación de listas de roles (H-04).** | Preferir `permisosDeRol_()` (backend) y `roleStyles` (frontend) como únicas fuentes; evitar nuevas listas hardcodeadas. |
| R-07 | **`asignaciones` es append-only.** | No actualizar filas de `Asignaciones`; siempre `append_`. |
| R-08 | **deploy:** siempre `npx @google/clasp push --force` tras editar `.gs`/`.html`. | Protocolo AGENTS.md. |

---

# PARTE 5 — PLAN DE PRUEBAS EN NAVEGADOR (AGENTS.md)

> **OBLIGATORIO tras cada cambio.** URL dev:
> `https://script.google.com/macros/s/AKfycbyBY1nud0r6oTbKxFbMqVs4EboXmFZf5nkysQT1o07m/dev`

## 5.1 Smoke Test Transversal (las 4 vistas, cada corrida)

1. **Mesa de Tickets** → carga de tarjetas por defecto.
2. **Programación & Agenda** → vistas Bento/Tarjetas y Kanban.
3. **SmartHub Cuadrillas** → estado y cuadrillas.
4. **Auditoría & Cierres** → tickets atendidos.

Simular flujo real (clics, modales, Mini-Mapa, copiado de teléfono). **Consola: CERO errores** (`SyntaxError`/`TypeError`/`ReferenceError`).

## 5.2 Matriz de pruebas por rol (nuevo)

| Rol | Prueba clave |
|---|---|
| `ADMIN` | Todo sigue funcionando (regresión). |
| `JEFE_SOPORTE` | Cola de Auditoría compartida. |
| `JEFE_NOC` | Igual que JEFE_SOPORTE + infra arriba + CRUD Infra. |
| `PROGRAMACION` | Audita/cierra/cancela; edita **solo logística**. |
| `SOPORTE` | Crea/edita/cierra/cancela; **no** agenda. |
| `NOC` | Espejo de SOPORTE + CRUD Infra + precarga INFRAESTRUCTURA. |
| `TECNICO` | Solo SmartHub, agenda plana, solo sus tickets, **cero botones** de acción. |
| `BODEGA` | Solo su vista, agrupación, reportar falta de material. |

## 5.3 Evidencia

Cada tarea = **subcarpeta numerada y temática** dentro de `capturas/` (ej: `capturas/66_roles_v8_fase2_permitir/`). Capturas con ruta absoluta del workspace.

---

# PARTE 6 — ORDEN DE EJECUCIÓN RECOMENDADO (CHECKLIST)

```text
[x] FASE 0  Esquema: ROLES + columna Usuarios + actualizarBaseDeDatos() (COMPLETA)
[x] FASE 1  sesion()/verificarUsuarioEmail() → permisosDeRol_() (COMPLETA)
[x] FASE 2  permitir_ por función + candado PROGRAMACION + drifts resueltos (COMPLETA)
[x] FASE 3  Lectura restringida (DTO TECNICO/BODEGA / H-02) (COMPLETA)
[x] FASE 4  NOC/JEFE_NOC: infra arriba + CRUD Infra + precarga (COMPLETA)
[x] FASE 5  TECNICO: vínculo email + agenda plana + default smarthub (COMPLETA)
[x] FASE 6  Frontend: navegación + roleStyles + drawer alineado sin drift (COMPLETA)
[x] FASE 7  Vista BODEGA (backend + frontend + Tarjeta Universal + reportar falta) (COMPLETA)
[x] FASE 8  Correos: Notificaciones.gs + digest global + simulación pruebas + toggle + Config_Notificaciones (COMPLETA)
[ ] FASE 9  Pendientes P-01..P-05 / H-07 (Backlog evolutivo no bloqueante)
[x] ———    clasp push --force OK (46 archivos sincronizados)
```

---

> **Nota final:** este plan es la guía de ejecución. Cada paso indica **archivo + línea + código antes/después**. Los números de línea corresponden al estado verificado el 2026-10-29; si se edita un archivo antes de aplicar su fase, re-verificar la línea.
