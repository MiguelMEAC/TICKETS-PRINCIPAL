# Sistema de Gestión de Tickets — TeleOps Command Interface
### Plataforma de Telecomunicaciones, Operaciones de Campo y Control de Flota · OCA TICS

Plataforma empresarial de misión crítica para la gestión integral de órdenes de servicio, despacho inteligente de cuadrillas técnicas, auditoría de calidad de campo, monitoreo de espectro radiofrecuencia (RF) y control de flota vehicular, construida sobre **Google Apps Script (V8 Engine)**, **Google Sheets** como base de datos relacional y el sistema de diseño **Stitch Design System** (*TeleOps Command Interface*).

---

## 1. ARQUITECTURA Y STACK TECNOLÓGICO

```mermaid
flowchart TD
    subgraph Frontend["Frontend SPA Reactiva (HTML5 / ES6+ · 18 Módulos / 17 Includes)"]
        UI["SPA Cohesiva por Dominio (18 Archivos .html)"]
        CSS["Stitch Design System + CSS_Bundle.html (Tailwind Mobile First + max-sm:hidden / max-md:hidden)"]
        MAPS["Leaflet Mini-Mapas In-App (Coordenadas Decimales)"]
        ALERTS["SweetAlert2 + Toasts Reactivos"]
        CACHE["window.TeleOpsStore ~1ms (RAM O(1) + localStorage SWR multi-dominio + Optimistic UI)"]
        OFFLINE["OfflineManager (Aislamiento Multi-Usuario en LocalStorage)"]
    end

    subgraph Backend["Backend Transaccional (Google Apps Script V8 · 9 Módulos .gs de Runtime)"]
        ROUTER["Entrypoint: doGet / ejecutarApi (HMAC Token + Whitelist API_PUBLICA_)"]
        LOCK["Candado Micro-Atómico (LockService 30s sin Side-Effects)"]
        RBAC["Control de Acceso Estricto por Rol (permitir_ + sanitizarTicketPorRol_)"]
        ORM["Micro-ORM O(1) (obtenerIndiceFilasO1_, leerFilaPorIdO1_, tableCachedO1_, updatePorIdO1_, obtenerDeltaSync)"]
        MEM["Caché Transaccional + CacheService por Fragmentos"]
        AUDIT_SYS["Motor de Auditoría Inmutable (Registro_Cambios)"]
    end

    subgraph Database["Base de Datos Relacional (Google Sheets: BD TICKETS)"]
        TICKETS["Tickets (Órdenes OR- / Internos INT-)"]
        ASIG["Asignaciones (Historial Inmutable Append-Only)"]
        AUDIT["Registro_Cambios (Trazabilidad Pericial)"]
        MAESTROS["Catálogos Maestros (Clientes, Escuelas, Infraestructura, Materiales, Actividades)"]
        RF["Frecuencias_Nodos (Radioenlaces & Torres RF)"]
        FLOTA["Flota & Combustible (Vehiculos, Kilometraje, Combustible)"]
        SESIONES["Sesiones_Activas & Metricas_Cache"]
    end

    UI <--> ROUTER
    ROUTER --> LOCK
    LOCK --> RBAC
    RBAC --> ORM
    ORM <--> Database
```

- **Backend:** Google Apps Script (Runtime V8).
- **Base de Datos:** Google Sheets (`SPREADSHEET_ID: 1RIac2LzWUsBUYQSEQEzvqMgtB_TDO4oVHQwcjcLxSzM`) estructurada en **19 pestañas relacionales normalizadas**.
- **Frontend:** Single Page Application (SPA) modularizada ensamblada dinámicamente mediante `<?!= include(...) ?>`.
- **Diseño & UI:** Stitch Design System, Material Symbols, Leaflet 1.9.4, SweetAlert2.
- **Control de Versiones y Despliegue:** `@google/clasp` v3.4.1 y Git.

---

## 2. ESQUEMA DE BASE DE DATOS (`BD TICKETS` — 19 PESTAÑAS)

La persistencia de datos se organiza en 19 entidades relacionales protegidas por candados transaccionales:

| # | Pestaña / Entidad | Propósito y Naturaleza | Clave Primaria / Regla |
|:---:|:---|:---|:---|
| 1 | **`Tickets`** | Órdenes de servicio (`OR-XXXX`) e incidentes internos (`INT-XXXX`). Estados: `Creado`, `Programado`, `Pendiente`, `Auditar`, `Cerrado`, `Cancelado`. | `ticket_id` |
| 2 | **`Asignaciones`** | Historial cronológico de programación y cierre de cuadrillas. | **Append-Only Inmutable** (prohibido UPDATE o DELETE). |
| 3 | **`Registro_Cambios`** | Bitácora pericial de auditoría de todas las transiciones del sistema. | `id` autoincremental |
| 4 | **`Usuarios`** | Directorio de usuarios autorizados, roles, estado activo/inactivo y canal de autenticación. | `email` / `cedula` |
| 5 | **`Clientes`** | Catálogo comercial de abonados (nodos asociados, coordenadas decimales, teléfonos, IP WAN). | `cliente_id` (`CLI-XXXX`) |
| 6 | **`Escuelas`** | Directorio de sedes educativas conectadas a la red pública (código DANE de 12 dígitos, nodo, zona). | `codigo_dane` |
| 7 | **`Infraestructura`** | Nodos, torres, casetas y POPs georreferenciados (con propagación en cascada de cambios de nombre). | `nodo_id` / `nombre` |
| 8 | **`Materiales`** | Maestro oficial de insumos de ferretería, cableado y fibra óptica (código, unidad, stock). | `material_id` |
| 9 | **`Actividades`** | Tipificación operativa y baremo de ponderación de bonificación en puntos para técnicos. | `actividad_id` |
| 10 | **`Tecnicos`** | Cuadrillas operativas de campo, cédula, teléfono a 10 dígitos y zona de adscripción. | `tecnico_id` / `cedula` |
| 11 | **`Frecuencias_Nodos`** | Asignación de canales, anchos de banda, frecuencias (MHz) y enlaces AP/Estación. | `frecuencia_id` (`FRQ-XXXX`) |
| 12 | **`Config_Notificaciones`** | Parámetros de envío de digests, correos de alerta y receptores por rol. | `clave_config` |
| 13 | **`Registro_Notificaciones`**| Trazabilidad de correos y alertas emitidas para evitar duplicidad (idempotencia). | `evento_id` |
| 14 | **`Metricas_Cache`** | Valores agregados precalculados para acelerar dashboards de KPIs ejecutivos. | `clave` |
| 15 | **`Sesiones_Activas`** | Control de tokens de sesión, dispositivos conectados y marcas temporales. | `token` |
| 16 | **`Migraciones_Log`** | Registro histórico de ejecuciones de scripts de saneamiento y estructura. | `version` |
| 17 | **`Vehiculos`** | Parque automotor de la empresa (placa, marca, tipo, odómetro inicial y técnico asignado). | `placa` |
| 18 | **`Control_Kilometraje`** | Bitácora de recorridos diarios (odómetro de salida, odómetro de llegada y cálculo de Km). | `registro_id` |
| 19 | **`Control_Combustible`** | Registro de tanqueadas (estación, valor total COP, galones suministrados y precio/galón). | `tanqueo_id` |

---

## 3. MATRIZ DE ROLES Y PERMISOS (RBAC)

El sistema opera bajo una política de permisos estricta validada tanto en frontend como en backend (`permitir_`):

| Rol | Alcance Operativo | Capacidades Clave |
|:---|:---|:---|
| **`ADMIN`** | Control total de la plataforma | CRUDs de infraestructura/usuarios/materiales, edición integral de tickets, auditoría administrativa, configuración de catálogo y monitoreo global. |
| **`JEFE_SOPORTE`** | Supervisión de soporte técnico y campo | Despacho prioritario, reasignación de cuadrillas, aprobación/rechazo de auditorías con cálculo de puntos. |
| **`JEFE_NOC`** | Supervisión de red troncal y RF | Administración del espectro electromagnético, nodos de infraestructura, radioenlaces y mitigación de interferencias. |
| **`PROGRAMACION`**| Despacho, auditoría y flota | Programación de tickets en agenda interactiva, asignación de cuadrillas con alerta automática de fuera de zona, aprobación y rechazo en Auditoría & Cierres, y acceso completo al módulo Flota & Combustible. |
| **`SOPORTE`** | Mesa de ayuda al cliente | Creación y tipificación de incidentes, validación de coordenadas, seguimiento de estado y comunicación inicial. |
| **`NOC`** | Operación técnica de red | Apertura de fallas masivas en nodos, visualización del espectro RF y reconfiguración de frecuencias. |
| **`TECNICO`** | Cuadrillas en campo (Modo Móvil SmartHub) | SmartHub: Ruta diaria asignada, marcar "En Ruta", registro de hora de llegada/fin, adjunto de evidencias y cierre en sitio (con soporte offline). |
| **`BODEGA`** | Alistamiento de insumos | Visualización de materiales requeridos, confirmación de despacho e informe de falta de stock (con DTOs seguros que ocultan datos privados de clientes). |

---

## 4. ESTÁNDARES Y REGLAS DE ORO DE DESARROLLO

### 🧱 1. Arquitectura Consolidada por Dominio (27 Módulos de Runtime · 17 Includes)
* Base de código de runtime organizada en **27 módulos de alta cohesión** (**9 archivos `.gs` + 18 archivos `.html`**, con solo **17 `<?!= include(...) ?>`** en `Index.html`); `Migraciones_Historicas.gs` permanece archivado en `tools/migraciones/` (excluido por `.claspignore`) y se eliminó la fragmentación artificial de 800 líneas para acelerar el parseo V8.
* **Backend `.gs` (9):** `Core.gs`, `Seguridad_Sesion.gs`, `Tickets_Service.gs`, `Programacion.gs`, `Catalogos_Admin.gs`, `Modulo_Bodega.gs`, `Modulo_Combustible.gs`, `Modulo_Frecuencias.gs`, `Notificaciones.gs`.
* **Frontend `.html` (18):** `Index.html`, `Brand_Assets.html`, `CSS_Bundle.html`, `App_Core.js.html`, `FormKit_Core.js.html`, `UI_TicketCard.html`, `UI_MiniMapa.html`, `UI_CentroNotificaciones.html`, `Views_Auth_Perfiles.html`, `Views_Dashboard.html`, `Views_Programacion.html`, `Views_SmartHub.html`, `Views_Auditoria.html`, `Views_Bodega.html`, `Views_Combustible.html`, `Views_Frecuencias.html`, `Views_Admin.html`, `Views_Reportes.html`.

### 🎴 2. Tarjeta Sencilla Universal de Alta Densidad y Mobile First
* [UI_TicketCard.html](file:///c:/Users/OCA/Documents/PROGRAMACION/SistemaGestionTickets/SistemaGestionTickets%20PRINCIPAL/UI_TicketCard.html) es la **única fuente canónica de renderizado** de tickets en toda la plataforma (Mesa de Tickets, Programación, SmartHub y Auditoría).
* La vista predeterminada de la Mesa de Tickets es `'tarjetas'`, y se recuerda automáticamente en `localStorage`.
* Cero desbordamiento horizontal móvil (`overflow-x: hidden !important`), utilidades `.max-sm:hidden` y `.max-md:hidden` seguras frente a `.hidden`, `.scrollbar-thin` y controles interactivos móviles `min-h-[44px]`.

### ⚡ 3. Motor Reactivo `~1ms` (`window.TeleOpsStore`) e Indexación O(1) en Backend
* **Motor en RAM + Optimistic UI:** `window.TeleOpsStore` en `App_Core.js.html` hidrata desde RAM / `localStorage` multi-dominio (`SWR` en Tickets, Programación, SmartHub, Auditoría, Bodega, Combustible, Frecuencias, Catálogos Admin y Reportes), ejecuta filtros/tabs en RAM (`< 1ms`) y aplica `optimisticMutate` con rollback seguro.
* **Indexación O(1) y Delta Sync:** `Core.gs` mantiene mapas `{ [id]: rowNumber }` en `CacheService` (`obtenerIndiceFilasO1_`, `leerFilaPorIdO1_`, `tableCachedO1_`, `updatePorIdO1_`) y los **9 `.gs` operan con 0 escaneos lineales `readTable_(`/`getDataRange(`**, complementados con `obtenerBootstrapInicial` y `obtenerDeltaSync(clientVersion)`.
* **Debounce Reactivo:** Los buscadores de texto operan con debouncing (`200ms`) y consultas locales en memoria antes de acudir a red.

### 🛡️ 4. Seguridad de Grado Bancario (Zero Trust)
* **Prohibición de `eval()`:** Todas las llamadas API pasan por la función central `ejecutarApi` con verificación de firma HMAC y lista blanca estricta `API_PUBLICA_`.
* **Autenticación Diferenciada:** Los técnicos de campo acceden mediante su documento de identidad (cédula), mientras que el personal administrativo y de oficina valida su identidad mediante sesión corporativa de Google o token OTP por correo.
* **Concurrencia Atómica:** Toda inserción o actualización crítica se ejecuta dentro del candado `conLock_(() => { ... }, 30000)` garantizando consistencia ACID.

---

## 5. FLUJO DE TRABAJO Y COMANDOS DE DESPLIEGUE

En entornos Windows PowerShell, ejecute siempre los comandos usando `npx.cmd` para asegurar la correcta resolución de políticas de script:

```powershell
# 1. Empujar cambios a Google Apps Script
npx.cmd @google/clasp push --force

# 2. Actualizar la única implementación oficial de producción
clasp.cmd deploy -i AKfycby_X4bT2HQ1S3m6lN8Bu98tHiU7kMUgQd6Vr5i3nBBEvHX-bLPd5I7ubFpFq604Abl_BA -d "Release v196 - TeleOps Production"

# 3. Validación CLI (suites frontend, backend, seguridad y benchmark)
# Ejecutar ronda1_front.mjs, ronda1_back.mjs, ronda_auditoria_v190.mjs y bench_stress_despues.mjs (0 errores).
```

---

## 6. REPOSITORIOS OFICIALES (GITHUB)

| Entorno | Repositorio | Rama |
| :--- | :--- | :---: |
| **Producción GAS (`PRINCIPAL @196`)** | https://github.com/MiguelMEAC/TICKETS-PRINCIPAL | `main` |
| **Entorno Local (`teleops-vue` · Vue 3 + SQLite)** | https://github.com/MiguelMEAC/teleops-vue | `main` |

---
*Documentación técnica consolidada · TeleOps Command Interface · OCA TICS (`v196 / @196` · Wave 19 Completada).*
