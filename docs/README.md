# Sistema de Gestión de Tickets, Programación Técnica y Bonificaciones
### Plataforma Web SPA · Google Apps Script + Google Sheets · Manual Maestro y Técnico

Solución integral desarrollada sobre Google Apps Script para la recepción y gestión de tickets operativos (clientes e internos), programación y reprogramación de técnicos en campo, confirmación de visitas, almacenamiento seguro de evidencias en Google Drive, cálculo automatizado de bonificaciones y administración modular de entidades.

---

## 1. Identidad y Parámetros del Sistema

| Parámetro | Valor / Especificación Técnica |
| :--- | :--- |
| **Entorno de Ejecución** | Google Apps Script (Web App SPA, motor V8 sin módulos ES6, ámbito global) |
| **Persistencia de Datos** | Google Sheets (`Config.gs` -> `SPREADSHEET_ID`: `1RIac2LzWUsBUYQSEQEzvqMgtB_TDO4oVHQwcjcLxSzM`) |
| **Almacenamiento de Archivos**| Google Drive jerárquico: `Evidencias_Tickets/{AÑO}/{MES}/{ticketId}/` (ej. `Evidencias_Tickets/2026/10 - Octubre/OR-0001/`) |
| **Zona Horaria y Locale** | Colombia (`America/Bogota` / UTC-5, español Colombia) |
| **Autenticación** | Corporativa vía Google Workspace: `Session.getActiveUser().getEmail()` contrastado contra hoja `Usuarios` |
| **Control de Concurrencia** | Bloqueo pesimista con semáforo `LockService.getScriptLock()` (espera máxima 30 s con liberación estricta en `finally`) |
| **Despliegue y CLI** | `@google/clasp` con manifiesto `appsscript.json` y exclusiones limpias en `.claspignore` |

---

## 2. Estructura Modular y Matriz de Responsabilidades

El proyecto está diseñado bajo un esquema desacoplado por dominio. El backend se compone de archivos `.gs` que comparten el ámbito global de Apps Script, mientras que el frontend se unifica en el contenedor principal [Index.html](Index.html) utilizando `<?!= include('NOMBRE'); ?>`.

### Árbol Físico de Archivos:
```text
SistemaGestionTickets/
├── Backend (.gs)
│   ├── Config.gs             Constantes globales, encabezados HEADERS, roles, workflow y entidades admin
│   ├── Core.gs               Capa DAO: semáforo conLock_, append_, update_, rows_, sh_, id_, serialización
│   ├── Seguridad.gs          Autenticación, guardias de rol, audit_ y consulta de auditoría
│   ├── Tickets.gs            Ciclo de vida: crear, cerrar, auditar, aprobar/rechazar, editar y cancelar
│   ├── Programacion.gs       Despacho y agenda: listarProgramacion, programar, confirmar visita, novedad, posponer
│   ├── Consultas.gs          Solo lectura: catálogos, mapa de zonas, mapa de teléfonos y paginación
│   ├── Admin.gs              CRUD administrativo de 7 entidades, bajas lógicas, reporte de puntos e índices
│   ├── Evidencias.gs         Creación jerárquica de carpetas en Google Drive y subida/borrado de imágenes
│   └── Saneamiento.gs        Actualización estructural de BD, migración de esquemas y corrección de datos
├── Frontend (.html)
│   ├── Index.html            Contenedor principal SPA, templates HTML segregados y cargador de módulos
│   ├── CSS_Tokens.html       Capa 1: variables :root (paleta Slate/azul #2563eb, tipografías, radios, sombras)
│   ├── CSS_Components.html   Capa 2: componentes del showcase (cards, badges con dot, ledger, grilla)
│   ├── CSS_Legacy.html       Capa 3: estilos estructurales (FormKit, modales Swal, loaders) tokenizados
│   ├── App.js.html           Estado global reactivo, wrapper api(), bootstrap seguro y enrutador SPA
│   ├── FormKit.js.html       Motor declarativo de formularios con validación y retención ante error
│   ├── FormEsquemas.js.html  Esquemas declarativos de creación, edición, cierre y visitas por entidad
│   ├── TicketForm.js.html    Widgets especializados: smart-search, pills, carrito de materiales y selector
│   ├── Views_Dashboard.html  vistaInicio, vistaConsultar, renderizarFilasTickets
│   ├── Views_Programacion.html vistaProgramar, confirmar/novedad/posponer
│   ├── Views_Auditoria.html  vistaAuditoria, aprobar/rechazar, marcar atendido
│   ├── Views_Reportes.html   vistaReportePuntos (ledger, filtro por fecha)
│   ├── Views_Admin.html      CRUDs con índice local a 0 ms (ADMIN_CONFIG, vistaAdminSeccion)
│   ├── Views_SmartHub.html   abrirSmartHub, verDetalle, vistas móviles del técnico
│   └── Operaciones.js.html   Utilidades operativas compartidas (3 funciones)
├── Configuración y Despliegue
│   ├── appsscript.json       Manifiesto de ejecución de Apps Script (V8, Bogotá UTC-5)
│   ├── .clasp.json           Identificador del proyecto remoto de Apps Script
│   └── .claspignore          Exclusión de documentación y herramientas para subidas limpias
├── Herramientas
│   └── tools/                Wrappers headless para orquestación con Antigravity CLI (antigravity.ps1)
└── docs/ (Documentación compacta: 3 archivos)
    ├── README.md             (Este documento: Manual Maestro y Técnico del Proyecto)
    ├── AGENTS.md             Reglas inmutables, orquestación Cerebro-Broker, roles, failover y lecciones
    └── PENDIENTES.md         Hoja de ruta, casos de prueba para el usuario y backlog activo
```

### Matriz de Responsabilidad por Módulo:

| Módulo | Tipo | Responsabilidad y Funciones Clave |
| :--- | :---: | :--- |
| **`Config.gs`** | Backend | Fuente única de verdad de configuración: `SPREADSHEET_ID`, objeto `HEADERS` (columnas normalizadas de las 10 hojas), roles (`ROLES`), matriz `WORKFLOW`, función de transición `validarTransicion(actual, nuevo, rol)`, mapeo de entidades administrativas `ENTIDADES_ADMIN`. |
| **`Core.gs`** | Backend | Capa de persistencia y concurrencia: `conLock_(fn, lockWaitMs)` (bloqueo obligatorio de escrituras), `append_(hoja, objeto)`, `update_(hoja, idKey, idVal, patch)`, `rows_(hoja)`, `sh_(hoja)`, `id_(prefix, sheet, field, registros)`, `serializarParaCliente_(data)` (transforma fechas y tipos Date a formato cliente), `MAPEO_COLS_`, `nuevaCol_`. |
| **`Tickets.gs`** | Backend | Flujo operativo del ciclo de vida: `crearTicket`, `programarTicket`, `cerrarTicket`, `pendienteTicket`, `posponerTicket`, `editarTicketAdmin`, `cancelarTicketAdmin`, `confirmarVisitaTicket`, `marcarNovedadVisitaTicket`, `marcarComoAuditar`, `aprobarTicketJefe`, `rechazarTicketJefe`, `cambiarEstadoTicketAdmin`. Todas envueltas en `conLock_`. |
| **`Consultas.gs`** | Backend | Lectura eficiente: `listarTicketsPaginado`, `listarProgramacion`, `detalleTicket`, `obtenerCatalogo`, `obtenerArranque`, `mapaZonasEntidades_` (v2: `{zona, latitud, longitud}` con caché de 30 min), `mapaTelefonosEntidades_` (v2: teléfonos principal y de respaldo multi-clave), `datosContactoTicket_`, `invalidarCacheEntidad_`, `invalidarCacheProgramacion_`. |
| **`Admin.gs`** | Backend | Gestión corporativa: `listarEntidadAdminPaginado`, `guardarEntidadAdmin`, `desactivarEntidadAdmin`, `reportePuntosTecnicos`, `normalizarBusqueda_`, `obtenerIndiceEntidadAdmin` (índice compacto `{i, t, z, m, e, f}` con metadatos de zonas y municipios). |
| **`Seguridad.gs`** | Backend | Control de acceso y trazabilidad: `usuario_()`, `permitir_(rolRequerido)`, `audit_(accion, entidad, entidadId, campo, anterior, nuevo, detalle)`, endpoint `auditoria(buscar, desde, hasta)` con serialización segura y parseo en hora local `T00:00:00`. |
| **`Evidencias.gs`** | Backend | Manejo de archivos en Google Drive: `guardarEvidencias_(ticketId, evidenciasBase64, timestamp)` (crea carpetas anuales/mensuales automáticamente con permisos de lectura pública por enlace), `eliminarEvidenciasDrive_(urls)` (envía evidencias reemplazadas a la papelera). |
| **`Saneamiento.gs`** | Backend | Mantenimiento idempotente de BD: `actualizarBaseDeDatos()` (sincroniza hojas y columnas de `HEADERS`, crea encabezados estilizados, normaliza nombres, congela cabeceras y sanea registros), `saneamientoDatos()`, `migrarEsquemaMinusculas()`, `poblarTipoEntidadActividades()`, `repararDesfaseTickets()`. |
| **`Index.html`** | Frontend | Contenedor SPA: Google Fonts (Inter + JetBrains Mono), SweetAlert2, 14 includes en orden (CSS_Tokens, CSS_Components, CSS_Legacy, App.js, FormKit.js, FormEsquemas.js, TicketForm.js, Views_*, Operaciones.js), `<div id="app">` y plantillas `<template>` (ej. `fkIntroCierre`) aisladas fuera de los scripts. |
| **`CSS_*.html`** | Frontend | Estilos en 3 capas: tokens (`:root`), componentes (`.admin-card*`, `.admin-cards-grid` 320 px, `.badge-visita`, `.status-dot-pulse`, `.data-mono`, `.ledger-tile`, `.admin-card-tel*`) y legacy tokenizado (FormKit, Swal). |
| **`App.js.html`** | Frontend | Núcleo de cliente: función `api(funcion, ...args)` (envoltura sobre `google.script.run` con Promesas y captura de errores), estado global reactivo `estado`, enrutador SPA seguro `navegar(id)` con funciones diferidas en `rutas`, `construirNavegacion()` y helpers globales `copiarTelefono_`. |
| **`FormKit.js.html`** | Frontend | Motor declarativo de formularios: renderiza campos dinámicos (`text`, `select`, `date`, `time`, `textarea`, `pill_group`, `smart_search`, `nodo_infraestructura`, `selector_tecnicos_zona`, `actividad_ticket`, `evidencias`, `carrito_materiales`). Retención de datos en SweetAlert2 (`preConfirm`) ante errores de red. |
| **`FormEsquemas.js.html`** | Frontend | Esquemas declarativos: `construirEsquemaTicket`, `construirEsquemaEditarTicket`, `construirEsquemaProgramar`, `construirEsquemaAtendido`, `construirEsquemaConfirmarVisita`, `construirEsquemaNovedadVisita`, `construirEsquemaEntidad`, diccionario de etiquetas amigables `DICCIONARIO_LABELS` y agrupación `GRUPOS_ENTIDAD`. |
| **`TicketForm.js.html`** | Frontend | Modales y selectores avanzados: modal de creación de tickets, selector flotante de entidades `fk-entidad-picker`, visualizador de contacto en vivo (`pintarContacto`, `pintarPreview`), compresión fotográfica en cliente y buscador reactivo de materiales. |
| **`Views_*.html`** | Frontend | Una vista SPA por archivo: Dashboard (`vistaInicio`, `vistaConsultar`), Programación (`vistaProgramar`, confirmar/novedad/posponer), Auditoría (`vistaAuditoria`, `aprobarYCerrarUI`, `rechazarTicketUI`, `marcarComoAtendidoUI`), Reportes (`vistaReportePuntos`), Admin (`ADMIN_CONFIG`, `vistaAdminSeccion`, buscador 0 ms con `normalizarBusquedaCliente()`, debounce 300 ms) y SmartHub (`abrirSmartHub`, `verDetalle` en 2 columnas con timeline y Maps desacoplado). |
| **`Operaciones.js.html`** | Frontend | Utilidades operativas compartidas (3 funciones). `Admin.js.html` y `CSS.html` fueron retirados en la Fase 6. |

---

## 3. Modelo de Persistencia (Google Sheets)

La base de datos se estructura en 10 hojas canónicas cuyos encabezados están estrictamente estandarizados en minúsculas y sin acentos.

| Hoja | Clave Primaria | Columnas Completas | Propósito Operativo |
| :--- | :--- | :--- | :--- |
| **`Usuarios`** | `email` | `email`, `nombre`, `rol`, `activo`, `fecha_creacion` | Control de credenciales corporativas, nombres y roles del sistema. |
| **`Clientes`** | `cliente_id` (`CLI-xxxx`) | `cliente_id`, `nombre_completo`, `municipio`, `tecnologia`, `ancho_banda`, `nodo`, `latitud`, `longitud`, `telefono`, `zona`, `fallas`, `activo`, `fecha_creacion`, `telefono_respaldo`, `contacto_respaldo_nombre`, `contacto_respaldo_cargo` | Registro de clientes particulares y corporativos con ubicación y contacto. |
| **`Escuelas`** | `escuela_id` (`ESC-xxxx`) | `escuela_id`, `codigo_dane`, `establecimiento`, `sede`, `municipio`, `tecnologia`, `ancho_banda`, `nodo`, `latitud`, `longitud`, `telefono`, `contacto_docente`, `zona_sede`, `zona`, `fallas`, `activo`, `fecha_creacion`, `telefono_respaldo`, `contacto_respaldo_nombre`, `contacto_respaldo_cargo` | Instituciones y sedes educativas públicas conectadas. |
| **`Actividades`** | `actividad_id` (`ACT-xxxx`) | `actividad_id`, `nombre_actividad`, `valor`, `horas`, `descripcion`, `tipo_entidad`, `activo` | Catálogo de tipos de soporte/instalación con puntaje y tipo de entidad. |
| **`Materiales`** | `material_id` (`MAT-xxxx`) | `material_id`, `nombre`, `tipo`, `referencia`, `marca`, `tecnologia`, `unidad`, `activo` | Catálogo maestro de equipos, cables e insumos técnicos consumibles. |
| **`Infraestructura`**| `infra_id` (`INFx`) | `infra_id`, `municipio`, `nombre`, `zona`, `infraestructura`, `contratista`, `tipo_sistema_energia`, `altura`, `latitud`, `longitud`, `depende_de`, `nombre_contacto`, `telefono_contacto`, `fallas`, `activo`, `fecha_creacion`, `telefono_respaldo`, `contacto_respaldo_nombre`, `contacto_respaldo_cargo` | Nodos, torres y rebotes de telecomunicaciones (prefijo `INF` sin ceros a la izquierda). |
| **`Tecnicos`** | `tecnico_id` (`TEC-xxxx`) | `tecnico_id`, `cedula`, `nombre`, `email`, `celular`, `zona_cobertura`, `puntaje_actual`, `especialidad`, `activo` | Personal técnico de campo disponible para despacho y bonificación. |
| **`Tickets`** | `ticket_id` (`OR-` / `INT-`) | `ticket_id`, `tipo_ticket`, `fecha_creacion`, `tipo_entidad`, `entidad_id`, `entidad_nombre`, `actividad_id`, `actividad_nombre`, `descripcion`, `direccion_servicio`, `prioridad`, `estado`, `puntos_otorgados`, `personal_requerido`, `materiales`, `evidencias_url`, `creado_por`, `actualizado_por`, `fecha_actualizacion` | Registro central de requerimientos de servicio y fallas reportadas. |
| **`Asignaciones`** | `asignacion_id` (UUID) | `asignacion_id`, `ticket_id`, `evento`, `fecha_programada`, `hora_programada`, `tecnico_id`, `tecnico_nombre`, `estado_visita`, `observacion`, `puntos_otorgados`, `evidencias_url`, `creado_por`, `fecha_registro` | **Historial inmutable y append-only** de eventos, visitas y cierres. |
| **`Registro_Cambios`**| `cambio_id` (UUID) | `cambio_id`, `fecha`, `usuario_email`, `entidad`, `entidad_id`, `accion`, `campo`, `valor_anterior`, `valor_nuevo`, `detalle` | Trazabilidad celda por celda de cualquier modificación administrativa. |

### Convenciones Críticas de Base de Datos:
1. **Prefijo de Infraestructura:** El campo `infra_id` utiliza la nomenclatura `INF1`, `INF2`, `INF3` (sin guion y sin relleno de ceros a la izquierda).
2. **Tipos de Ticket:**
   - `OR-xxxx`: Ticket de cliente/entidad (`tipo_ticket = 'CLIENTE'`). Requiere vinculación con Cliente, Escuela o Infraestructura, y desglose en Causa, Procedimiento y Solución.
   - `INT-xxxx`: Ticket interno (`tipo_ticket = 'INTERNO'`). No requiere entidad externa (`entidad_nombre = 'INTERNO'`), usa un campo único descriptivo y otorga 0 puntos de bonificación.
3. **Función de Sincronización Estructural (`actualizarBaseDeDatos`):**
   - Función pública y 100% idempotente ubicada en `Saneamiento.gs`.
   - Se ejecuta desde el editor de Apps Script o por API. Crea hojas faltantes de `HEADERS`, inserta columnas faltantes con estilo `#0d6efd`, inmoviliza la fila 1 (`setFrozenRows(1)`), rellena `activo='SI'`, normaliza coordenadas numéricas e invalida todas las cachés del servidor en `CacheService`.

---

## 4. Ciclo de Vida del Ticket y Máquina de Estados

### Diagrama de Flujo del Ciclo de Vida:
```text
               ┌──────────┐
               │  Creado  │
               └────┬─────┘
                    │  programarTicket()
                    ▼
          ┌──────────────────┐
          │    Programado    │ ◄──────────────────────┐
          └────┬───────────┬─┘                        │
               │           │                          │ rechazarTicketJefe()
marcarComoAuditar()        │ posponerTicket()         │ (o reprogramar)
               │           ▼                          │
               │     ┌───────────┐                    │
               │     │ Pendiente │ ───────────────────┤
               │     └─────┬─────┘                    │
               │           │                          │
               ▼           ▼                          │
         ┌───────────┐  cancelarTicketAdmin()         │
         │  Auditar  │ ───────────────────────────────┘
         └─────┬─────┘
               │ aprobarTicketJefe() / cerrarTicket()
               ▼
         ┌───────────┐
         │  Cerrado  │  (Terminal)
         └───────────┘
```

### Matriz de Transiciones (`Config.gs` -> `WORKFLOW`):
```javascript
WORKFLOW = {
  Creado:     ['Programado', 'Cancelado'],
  Programado: ['Pendiente', 'Auditar', 'Cancelado'],
  Pendiente:  ['Programado', 'Cancelado'],
  Auditar:    ['Cerrado', 'Programado'],
  Cerrado:    [],
  Cancelado:  []
};
```
* **Validación estricta:** La función `validarTransicion(actual, nuevo, rol)` valida que el cambio pertenezca al grafo autorizado. Si `actual === nuevo`, se admite como reprogramación o actualización operativa. El rol `ADMIN` dispone de facultades para alterar el estado con justificación obligatoria en auditoría (`cambiarEstadoTicketAdmin`).
* **Flujo Operativo de Visitas (`estado_visita`):**
  - `🟢 Confirmada`: El coordinador o despachador contacta al cliente antes de la salida técnica (`confirmarVisitaTicket`). Registra la persona que confirma y detalles de disponibilidad.
  - `🟡 Por Confirmar`: Visita programada con novedad o intento fallido de llamada (`marcarNovedadVisitaTicket`), mostrando una nota destacada en la tarjeta.
  - `⏸️ Pospuesto`: Ticket enviado temporalmente a estado `Pendiente` (`posponerTicket`).
* **Flujo de Cierre, Auditoría y Bonificaciones Certificadas:**
  - El técnico reporta la visita con `marcarComoAuditar(ticketId, datos)` (fecha de actividad, hora de llegada, hora de fin, observación y fotos). El ticket pasa a `Auditar` preservando la cuadrilla asignada en `Asignaciones`.
  - El coordinador o jefe valida el cumplimiento en la pestaña **Auditoría de Cierres & Control de Calidad**:
    - **Puntos Oficiales (Solo Lectura):** Los puntos no son editables manualmente por el auditor en el modal; se heredan automáticamente de la tipificación oficial de la actividad (`Actividades.valor`).
    - **Inspección Integral:** El modal de aprobación presenta el desglose horario en sitio (**Fecha de Atención**, **Hora de Llegada** y **Hora de Salida**), resumen de labores reportadas, materiales utilizados en chips independientes y visor directo de evidencias fotográficas.
    - **Aprobación (`aprobarTicketJefe`):** Pasa el ticket al estado terminal `Cerrado` y genera un evento inmutable `CIERRE_AUDITADO` en `Asignaciones` por cada técnico de la cuadrilla liquidando los puntos certificados.
    - **Rechazo a Programación (`rechazarTicketJefe`):** Si el trabajo no cumple los estándares o faltan evidencias, el auditor ingresa obligatoriamente el **motivo de la no conformidad técnica** y opcionalmente una **URL de evidencia**. El ticket retorna a estado `Programado` preservando el técnico/cuadrilla asignado, se registra el evento `RECHAZO_AUDITORIA` en `Asignaciones` y en el tablero de Programación se resalta la tarjeta con un borde rojo y banner `⚠️ RECHAZO DE AUDITORÍA: "<motivo>" (Por Subsanar)`.
  - Para actividades de Fibra Óptica, solo se bonifica si corresponde a una instalación.

---

## 5. Arquitectura Frontend y Componentes

### 1. Patrones de Comunicación y Navegación:
- **Cliente API Único:** Todas las peticiones al backend se canalizan mediante `api(nombreFuncion, ...args)` ([App.js.html](App.js.html)), devolviendo Promesas y gestionando spinners globales y alertas SweetAlert2. Jamás se llama directamente a `google.script.run`.
- **Enrutador SPA Seguro:** El enrutador `navegar(vista)` resuelve las vistas (`inicio`, `consultar`, `programar`, `cerrados`, `auditoria`, y los 7 CRUDs) a través de funciones anónimas diferidas (`() => vistaInicio()`), evitando fallos por latencia de scripts.
- **Normalización de IDs (`normId`):** Se utiliza `String(v == null ? '' : v).trim()` para blindar las comparaciones de llaves foráneas entre celdas numéricas de Google Sheets y strings del frontend.
- **Trazabilidad SmartHub Desacoplada:** El botón `Ver Historial / Trazabilidad` en SmartHub invoca directamente `verDetalleTimelineModal_("${tId}")`, abriendo el modal SVG de auditoría cronológica sin recargar el SmartHub. El recuadro inferior de historial de visitas también es interactivo.
- **Visualizador Universal de Materiales:** Función `materialesHtml(materialesJson)` en `Operaciones.js.html` con renderizado de chips responsivos con `flex-wrap: wrap`, sin truncamiento de texto (`white-space: normal; word-break: break-word`), con soporte automático tanto para arreglos JSON estructurados como para cadenas de texto separadas por comas.

### 2. Motor FormKit y Formularios Declarativos:
- Motor modular ([FormKit.js.html](FormKit.js.html)) desacoplado de esquemas ([FormEsquemas.js.html](FormEsquemas.js.html)).
- **Retención de Datos ante Error:** Las operaciones asíncronas se ejecutan dentro del hook `preConfirm` de SweetAlert2. Si el backend arroja una excepción, el modal no se destruye, permitiendo corregir los datos sin perder lo escrito.
- **Widgets Especializados:**
  - `smart_search`: Buscador de entidades con debounce de 250 ms, agrupado por zona.
  - `pill_group`: Grupos de píldoras interactivas con eventos `onChange` reactivos.
  - `actividad_ticket`: Selector filtrado dinámicamente según `tipo_entidad` con cálculo de puntos al vuelo.
  - `nodo_infraestructura`: Selector inteligente conectado a la hoja `Infraestructura` con vista previa de conexión del nodo.
  - `evidencias`: Carga con compresión en el cliente (máximo 3 imágenes en formato JPEG a 1600 px y calidad 0.8 en base64).
  - `carrito_materiales`: Búsqueda instantánea en cliente a 0 ms sobre el catálogo de materiales en memoria.
  - `selector_tecnicos_zona`: Clasificación visual de técnicos de la zona y técnicos fuera de zona (destacados con advertencia en rojo).

### 3. Soluciones a Restricciones del Runtime de Apps Script:
- **Sanitización de Plantillas HTML:** Para prevenir fallos en el procesador `HtmlService`, las plantillas con sintaxis compleja se ubican en etiquetas `<template>` dentro de [Index.html](Index.html). Los archivos `.js.html` contienen únicamente código JavaScript puro dentro de etiquetas `<script>`.
- **Desacoplamiento de URLs en JavaScript:** Las URLs externas (como Google Maps) se declaran en variables de string puras (`urlMaps = 'https://www.google.com/maps/search/?api=1&query=' + ...`) antes de interpolarse en el DOM, evitando que el sanitizador de Apps Script trunque las cadenas al detectar esquemas de protocolo dentro de cadenas HTML estáticas.
- **Contacto Solo-Copiar:** Se erradicaron todos los enlaces `tel:`, implementando globitos interactivos click-to-copy (`.admin-card-tel` en azul para el principal y `.admin-card-tel-respaldo` en ámbar para el de respaldo).

---

## 6. Optimización de Rendimiento y Búsqueda a 0 ms

Para garantizar tiempos de respuesta inferiores a 500 ms y búsquedas instantáneas a 0 ms en una base de datos con miles de registros:

### 1. Niveles de Caché en Servidor (`CacheService`):
| Clave de Caché | TTL | Propósito / Invalidación |
| :--- | :---: | :--- |
| `mapa_zonas_entidades_v2` | 1800 s (30 min) | Mapeo `{id -> {zona, latitud, longitud}}` leyendo solo 2-3 columnas de Clientes, Escuelas e Infraestructura. Se invalida en `invalidarCacheEntidad_` y en cada guardado administrativo. |
| `mapa_telefonos_entidades_v2`| 1800 s (30 min) | Teléfonos principales y de respaldo indexados por múltiples claves (`TIPO_ID`, `ID_` crudo y nombre). Provee `datosContactoTicket_`. |
| `prog_default` | 30 s | Payload serializado de la agenda de Programación. Se invalida de inmediato en las operaciones de escritura de `Tickets.gs` (`invalidarCacheProgramacion_`). |
| `indice_{entidad}` | 1800 s (30 min) | Índice ligero de administración `{indices: [{i, t, z, m, e, f}], metadatos: {zonas, municipios, especificos}}`. Invalida al editar la entidad. |
| `cat_activos_*` | 1800 s | Catálogos activos de consulta frecuente (Materiales, Actividades, Técnicos). |

* **Tolerancia a Cuotas de Caché:** Toda escritura en caché está envuelta en `try/catch`. Si el payload supera el límite de 100 KB de `CacheService`, se descarta el almacenamiento en caché y se devuelven datos frescos directamente desde Sheets sin interrumpir la operación.

### 2. Motor de Búsqueda Universal en Cliente (0 ms):
- **Descarga Única:** Al montar cualquier módulo administrativo, se descarga el índice compacto vía `obtenerIndiceEntidadAdmin(entidad)`.
- **Filtrado en Cada Tecla:** Cada pulsación filtra sincrónicamente en memoria del navegador a 0 ms, mostrando un badge reactivo `🔍 N coincidencias`.
- **Debounce de Red:** Al dejar de escribir por 300 ms, se solicita la página exacta de 10 registros al servidor, con identificadores de secuencia (`adminReqSeq`) para descartar respuestas fuera de orden.
- **Paridad de Normalización:** Se asegura 100% de consistencia entre `normalizarBusqueda_()` en backend y `normalizarBusquedaCliente()` en frontend (minúsculas, descomposición NFD sin acentos y trim).

---

## 7. Roles y Matriz de Permisos

La identidad se obtiene de forma segura mediante `Session.getActiveUser().getEmail()` y se verifica contra la hoja `Usuarios`:

| Rol | Crear Tickets | Programar / Agendar | Cerrar / Auditar | Administración CRUD | Vista Exclusiva / Restringida |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`ADMIN`** | Sí | Sí | Sí | Sí (Total + Alertas Bodega) | Todas las vistas |
| **`JEFE_SOPORTE`**| Sí | Sí | Sí (Aprobar/Rechazar/Cerrar) | No | Todas − Admin |
| **`JEFE_NOC`** | Sí (Infra precargada) | Sí | Sí (Aprobar/Rechazar/Cerrar) | Sí (Solo `Infraestructura`) | Todas − Admin (Infra arriba) |
| **`PROGRAMACION`**| Sí | Sí | Sí (Cerrar) | No | Mesa, Programación, SmartHub, Auditoría |
| **`SOPORTE`** | Sí | No | Sí (Marcar Atendido) | No | Mesa, SmartHub |
| **`NOC`** | Sí (Infra precargada) | No | Sí (Marcar Atendido) | Sí (Solo `Infraestructura`) | Mesa, SmartHub, CRUD Infra |
| **`TECNICO`** | No | No | No | No | **Solo SmartHub** (Agenda personal plana, DTO propio) |
| **`BODEGA`** | No | No | No (Solo reporta Falta Material) | No | **Solo Bodega · Despachos** (DTO mínimo sin GPS/tel) |

---

## 8. Despliegue y Mantenimiento

### 1. Sincronización Local con Clasp:
```powershell
# Comprobar qué archivos se van a sincronizar (solo .gs, .html y appsscript.json)
clasp status

# Subir cambios al entorno remoto de Apps Script
clasp push
```

### 2. Puesta en Marcha en Google Apps Script:
1. Abrir el proyecto en [script.google.com](https://script.google.com).
2. Si es una instalación nueva o tras cambios de estructura en la hoja de cálculo, ejecutar la función `actualizarBaseDeDatos()` desde el menú de Apps Script. Esta función es idempotente y sincroniza todas las hojas, columnas y estilos automáticamente.
3. Generar la nueva versión del despliegue: **Implementar → Administrar implementaciones → Editar → Nueva versión**.
4. Abrir la URL web en el navegador forzando la recarga de caché con `Ctrl + F5`.

---

## 9. Estructura de Documentación Compacta

Toda la documentación técnica y operativa del repositorio ha sido consolidada en únicamente **4 archivos clave**:

| Documento | Ubicación | Contenido y Alcance |
| :--- | :--- | :--- |
| **`README.md`** | `docs/` | **Manual Maestro y Técnico:** arquitectura, persistencia, ciclo de vida, frontend modular, diseño, cachés, riesgos de Apps Script, despliegue e historial. |
| **`AGENTS.md`** | `docs/` | **Guía de IA y Orquestación:** reglas inmutables, protocolo obligatorio de pruebas en navegador, roles y directrices de despliegue. |
| **`PENDIENTES.md`**| `docs/` | **Hoja de Ruta y Pruebas:** backlog activo, pruebas para el usuario e incidentes. |
| **`DESIGN.md`** | `docs/` | **Sistema de Diseño Oficial OCA TICS:** tokens de color, tipografía (Space Grotesk, Inter, JetBrains Mono), elevaciones y espaciados. |

> El plan de diseño oficial se encuentra documentado en `docs/DESIGN.md`.

### 9.1 Rediseño modular (Fases 1–6, 2026-10-13)

**Mapeo vista → archivo (showcase):** Mesa de Tickets → `Views_Dashboard`; Programación y Agenda → `Views_Programacion`; Auditoría de Cierres → `Views_Auditoria`; Catálogos → `Views_Admin`; Reporte de Bonificaciones → `Views_Reportes`; vistas móviles del técnico (detalle, cierre con evidencias, novedad/SOS, ruta de hoy, mis puntos) → `Views_SmartHub` con `@media (max-width: 768px)`, sin segundo despliegue ni cambios de backend.

**Fases:** 1 CSS en 3 capas ✅ · 2 `Programacion.gs` ✅ · 3 Dashboard+Programación ✅ · 4 Auditoría+Reportes ✅ · 5 Admin+SmartHub ✅ · 6 auditoría estática + aprobación del usuario + `clasp push` (25 archivos) ✅.

**Convivencia CSS:** variables heredadas (`--primary-light`, `--accent`, `--dark`) reasignadas a los tokens; `.btn`, `.form-input` adoptan `--font-sans` y `--radius-md` sin cambiar box model; cifras en `.data-mono` (JetBrains Mono, `tnum`).

**Riesgos de Apps Script y mitigación obligatoria:**
1. **Sanitizador HTML trunca `https:` dentro de strings con `<a href="`** → URL en variable JS pura (`urlMaps`) y concatenar.
2. **Enlaces `tel:`** → prohibidos; usar globito click-to-copy `copiarTelefono_`.
3. **Parser `document.write` de GAS** → sin `<template>` en `.js.html` (van en `Index.html`), sin template literals anidados con ternarios; usar `if/else` y concatenación; sin BOM (`\uFEFF`) en snippets.
4. **`CacheService` 100 KB** → `put` solo si `json.length < 95000`, dentro de `try/catch`.
5. **Concurrencia en Sheets** → toda escritura en `conLock_` (`waitLock(30000)` + `finally`).
6. **Fechas** → toda salida al cliente por `serializarParaCliente_()` (evita `1899` y desfases UTC-5).

---

## 10. Historial de Versiones y Cambios

| Versión / Fecha | Hitos y Cambios Principales |
| :--- | :--- |
| **v1.0 (2026-09-21)** | Creación inicial de la arquitectura base en Apps Script y módulo ADMIN con bajas lógicas. |
| **v1.5 (2026-09-30)** | Consolidación de navegación superior, detalle enriquecido de tickets y autocompletado de direcciones. |
| **v2.0 (2026-10-01)** | Rediseño relacional: separación de Clientes y Escuelas, incorporación de Materiales e Infraestructura. |
| **v2.5 (2026-10-07)** | Estandarización de encabezados en minúsculas, división de Coordenadas (`latitud`/`longitud`), optimización de carga inicial y categorización de Actividades (`tipo_entidad`). |
| **v3.0 (2026-10-08)** | Motor declarativo FormKit completo, retención de modales ante error, tickets internos (`INT-`), subida tolerante de evidencias a Drive, paginación 100% en cliente para administración y reorganización modular del repositorio. |
| **v3.1 (2026-10-08)** | Optimización de buscadores (<500 ms): mapa de zonas en caché de 30 min con 2-3 columnas; eliminación de `JSON.stringify` en búsqueda de tickets; filtros estructurados de Estado, Zona, Prioridad y Tipo; lectura indexada en `detalleTicket`; panel de Administración sin `TextFinder` ni `getRange` por fila; caché de respuesta de 30 s en Programación; `id_()` con lectura de columna única. |
| **v3.2 (2026-10-08)** | Extensión del buscador a todo el proyecto con índice ligero en cliente (0 ms): endpoint `obtenerIndiceEntidadAdmin` (`{i, t, z, m, e, f}` + metadatos); texto libre acotado a ID + nombre con paridad cliente-servidor (`normalizarBusqueda_`); filtros estructurados de Municipio y campos específicos por entidad; badge de coincidencias en vivo; auditoría con rango en hora local `T00:00:00`. |
| **v3.3 (2026-10-09)** | Ciclo de vida completo de tickets: matriz `WORKFLOW` y `validarTransicion` (`Creado` → `Programado` → `Auditar` → `Cerrado`); pestañas **Cerrados** y **Auditoría**; botón "Marcar como atendido"; aprobación/rechazo de jefatura; cambio de estado libre para ADMIN con motivo obligatorio; rediseño visual en tarjetas (`.admin-card*`); globitos de teléfono interactivos click-to-copy (0 enlaces `tel:`); incorporación de contacto de respaldo; fix en catálogo ligero para creación de tickets (`v.entidad.id`). |
| **v3.4 (2026-10-09)** | Formulario "Marcar como atendido" con registro de hora de llegada y salida en `Asignaciones`; corrección del diagnóstico `normId` (manejo seguro de tipos Number vs String en celdas de Sheets); renovación de tarjetas de lista (Zona, Coordenadas con enlace a Maps, Descripción truncada) y modal de detalle en 2 columnas; corrección de sintaxis frontend desacoplando plantillas de `Operaciones.js.html` hacia `Index.html`. |
| **v3.5 (2026-10-09)** | Integración de Contacto Principal y Contacto de Respaldo en todas las vistas: backend `mapaTelefonosEntidades_` v2 multi-clave; inyección de 4 campos de contacto en todas las listas operativas; nuevo helper `renderizarGlobitosContacto_` con botones azul (principal) y ámbar (respaldo con nombre y cargo) en tickets, detalle, programación, cerrados, auditoría y SmartHub. |
| **v3.6 (2026-10-09)** | Reubicación de Contacto de Respaldo en formularios de creación y edición dentro de la sección **Contacto** en `Clientes`, `Escuelas` e `Infraestructura`; formateo legible de etiquetas amigables con `DICCIONARIO_LABELS` y limpieza de la tarjeta **Auditoría** (exclusiva para `motivo`). |
| **v3.7 (2026-10-09)** | Función unificada y pública `actualizarBaseDeDatos()` en `Saneamiento.gs`: sincronización automática e idempotente de esquemas, creación de hojas y columnas faltantes con formato `#0d6efd`, inmovilización de fila 1, saneamiento de coordenadas numéricas e invalidación global de cachés con 1 solo clic. |
| **v3.8 (2026-10-09)** | Flujo integral de Confirmación de Visita en Programación: endpoints con `LockService` (`confirmarVisitaTicket` -> Verde/Confirmada, `marcarNovedadVisitaTicket` -> Amarillo/Por Confirmar, `posponerTicket` -> Pospuesto a Pendiente); esquemas FormKit para confirmación y novedad; tarjetas con badges reactivos (`🟢 Confirmada`, `🟡 Por Confirmar`), notas de novedad visibles y botones de acción rápida (`🟢 Confirmar`, `🟡 Novedad`, `⏸️ Posponer`, `📋 Gestionar`). |
| **v3.9 (2026-10-13)** | Corrección definitiva de truncamiento de enlace Maps y arranque de vistas: resolución del error crítico `Invalid or unexpected token` causado por el sanitizador de plantillas HTML de Apps Script al procesar etiquetas `'<a href="https:'` en scripts; desacoplamiento de la URL en variables puras (`urlMaps` / `urlMapsDetalle`) y entidades HTML estándar (`&#128205;`, `&#8599;`); validación en Chrome Headless mediante protocolo CDP con 0 excepciones. |
| **v3.10 (2026-10-13)**| Compactación integral de la documentación del proyecto: reducción de 6 archivos `.md` dispersos a 3 archivos canónicos (`README.md`, `AGENTS.md` y `docs/PENDIENTES.md`), consolidando el 100% de especificaciones técnicas, persistencia, contratos de endpoints, arquitectura de orquestación y reglas de desarrollo sin pérdida de información. |
| **v4.0 (2026-10-13)** | Rediseño modular completo (Fases 1–6): CSS en 3 capas, `Programacion.gs`, 6 `Views_*.html`, retiro de `Admin.js.html` y `CSS.html`. Auditoría estática: 197 funciones sin duplicados, 0 errores de sintaxis, 0 BOM, 0 enlaces `tel:`. `clasp push` de 25 archivos. |
| **v4.1 (2026-10-13)** | Optimización radical de latencia de carga de tickets (de ~10s a <300ms): eliminación de 52 RPCs individuales por consulta mediante `maestroEntidades_()` unificado en 3 lecturas `getDataRange()`; caché fragmentado `cachePutGrandes_` / `cacheGetGrandes_` que supera el límite de 100KB de Apps Script CacheService; ordenamiento por timestamp numérico sin sobrecarga de `new Date()`; enriquecimiento de coordenadas y contactos restringido a los 20 tickets paginados; inclusión de `ticketsIniciales` en `obtenerArranque` para renderizado inicial instantáneo sin segundo roundtrip. |
| **v4.2 (2026-10-13)** | Galería visual de evidencias en Mesa de Tickets: miniaturas directas en tabla, visor Lightbox con navegación carrusel anterior/siguiente y visor en alta definición. |
| **v4.3 (2026-10-14)** | Corrección del buscador reactivo en creación de tickets para sedes y colegios: normalización fonética y búsqueda combinada DANE/establecimiento/sede/municipio. |
| **v4.4 (2026-10-14)** | Formulario Bento de Despacho y Agenda Técnica Tier-1: grid 7:5, panel lateral de diagnóstico y evidencias, validación reactiva de obligatorios y selector visual de técnicos por zona. |
| **v5.0 (2026-10-14)** | Unificación de la liquidación de bonificaciones técnicas vinculadas directamente a la tipificación de actividades en catálogo `Actividades.valor`. |
| **v5.1 (2026-10-14)** | Saneamiento masivo de base de datos con asignación retroactiva de puntajes según catálogo de actividades en tickets históricos cerrados sin puntos. |
| **v5.2 (2026-10-14)** | Soporte enriquecido para asignación y visualización de materiales de bodega con cantidades y unidades técnicas sin truncamiento. |
| **v5.3 (2026-10-14)** | **Auditoría Técnica Certificada y Trazabilidad SmartHub (Versión 25):**<br>• Puntos certificados de solo lectura en auditoría (bloqueo de input manual; liquidación estricta de la actividad).<br>• Panel de inspección pre-cierre con horarios reales en sitio (**Fecha**, **Hora de Llegada** y **Hora de Salida**), resumen de labores, evidencias y materiales.<br>• Flujo de rechazo de auditoría devolviendo a `Programado` con registro obligatorio de no conformidad técnica y evidencia (`RECHAZO_AUDITORIA` en `Asignaciones` preservando cuadrilla y resaltado en rojo en el tablero de Programación).<br>• Corrección del botón `Ver Historial / Trazabilidad` en SmartHub invocando directamente `verDetalleTimelineModal_` e interactividad táctil en el contenedor de visitas.<br>• Visualización multi-badge no truncada para materiales en SmartHub, Auditoría y Programación soportando JSON y texto plano. |
| **v5.4 (2026-10-15)** | **Traza en Vivo, Ciclo de Visitas y Sistema SLA Dinámico:**<br>• Drawer de Bitácora Operativa en vivo y botón de auditoría cronológica "Traza" en cada ticket.<br>• Confirmación telefónica de visitas con badges reactivos (`Confirmada` 🟢 vs `Por Confirmar` 🟡) y registro rápido de contingencias y novedades de terreno.<br>• Branding corporativo OCA TICS, selector de densidad compacta (44px) y sistema dinámico de SLA en horas hábiles (L-V 7am-6pm, Sáb 7am-1pm). Auditado en Chrome con 55 capturas (`capturas/01` a `capturas/08`). |
| **v5.5 (2026-10-16)** | **Boutique Filter Bar & Slide-Out Drawer (Fase 9):**<br>• Erradicación total de barras sobrecargadas con selectores expuestos en línea tanto en Mesa de Tickets como en Programación & Despacho.<br>• Barra principal boutique: buscador amplio con shortcut visual `⌘K` / `Ctrl+K`, selector limpio "Ordenar por", botón oscuro `[ 🎛️ Filtros (N) ]` con badge reactivo que indica la cantidad de filtros activos y pills rápidos segmentados.<br>• Slide-Out Filter Drawer: panel lateral animado desde la derecha con backdrop blur, iconos temáticos, figuritas y chips interactivos (`Estado Operativo`, `Prioridad`, `Zona & Territorio`, `Tipo de Orden`, `Cuadrilla`).<br>• Atajos globales de teclado (`Ctrl+K` para buscar, `Escape` para cerrar cajón de filtros).<br>• Auditoría y verificación exhaustiva en Google Chrome (CDP Headless / DevTools) en Desktop y Mobile (390x844), registrando 8 capturas en [`capturas/09_rediseño_barra_filtros/`](../capturas/09_rediseño_barra_filtros/) con 0 excepciones en consola. |
| **v6.0 (2026-10-17)** | **Reglas de Negocio Operativas: Confirmación, SLA y Cierres:**<br>• Bloqueo estricto de re-confirmación para visitas ya confirmadas.<br>• Ocultamiento automático del indicador de espera SLA en órdenes cerradas.<br>• Bloqueo de reagendamiento para órdenes con estado `Cerrado` protegiendo inmutabilidad histórica.<br>• Vista de tickets y programación limpia por defecto (exclusivamente órdenes activas), con pestaña contextual "Cerradas". |
| **v6.1 (2026-10-17)** | **Limpieza y Desaturación Visual (UI Declutter):**<br>• Eliminación del selector de densidad `44px` y telemetría técnica innecesaria en la barra superior.<br>• Eliminación del buscador global superior redundante (`Ctrl+K`), optimizándolo para enfocar directamente el buscador contextual de la vista activa.<br>• Retiro del widget técnico de monitoreo en el sidebar logrando un layout minimalista y profesional. |
| **v6.2 (2026-10-17)** | **Rediseño Boutique de Alta Densidad para Programación & Despacho:**<br>• Consolidación inteligente en 6 columnas semánticas con Zero Scrollbar horizontal.<br>• Eliminación de truncamiento destructivo con nombres y actividades en wrap natural a 2 líneas y avatares según entidad.<br>• Micro-chips interactivos para teléfono click-to-copy, territorio, cuadrilla y franja horaria.<br>• Glowing left border en tarjetas/filas según estado de visita (verde, amarillo, rojo, azul, celeste). |
| **v6.3 (2026-10-17)** | **Tolerancia a Fallos en Versión/Arranque y Blindaje de Trazabilidad:**<br>• Fallback seguro en `obtenerArranque()` y `obtenerVersionEstado()` ante ausencia de hoja de auditoría.<br>• Verificación e inicialización de arrays defensivos en `listarProgramacion()` erradicando `TypeError: Cannot read properties of undefined (reading 'push')`. |
| **v6.4 (2026-10-17)** | **Optimización Responsiva Multi-Dispositivo con Google Stitch:**<br>• Diseño responsivo para Móvil (390x844), Tablet (820x1180), Laptop (1366x768) y Desktop (1440x900).<br>• Barra de navegación móvil persistente tipo Bottom Navigation Bar (`#mobileBottomNav`) con 5 accesos directos ergonómicos.<br>• Menú lateral off-canvas con backdrop translúcido.<br>• Formulario Bento 7:5 con colapso armónico vertical en móviles. |
| **v7.0 (2026-10-20)** | **Fase 3 de Modularización Arquitectónica y Desacoplamiento de Monolitos:**<br>• **Regla inquebrantable:** 100% de los 64 archivos del proyecto estrictamente **< 500 líneas**.<br>• Desacoplamiento de `CSS_Components.html` (2214 l) en 6 submódulos temáticos.<br>• Desacoplamiento de `TicketForm.js.html` (1985 l) en 6 submódulos.<br>• Desacoplamiento de `Views_Dashboard.html` (1942 l) en 7 submódulos.<br>• Desacoplamiento de `Views_Programacion.html` (1671 l) en 7 submódulos.<br>• Desacoplamiento de `Views_SmartHub.html` (1242 l) en 4 submódulos.<br>• Desacoplamiento de `FormKit.js.html` y `FormEsquemas.js.html` en submódulos especializados.<br>• Desacoplamiento de `Views_Admin.html` (1042 l), `Views_Auditoria.html` (959 l) y `Views_Reportes.html` (870 l). Cero monolitos. |
| **v7.1 (2026-10-20)** | **Erradicación de Barra de Desplazamiento Doble (Zero Double Scrollbar):**<br>• Fijación de `html, body { height: 100%; overflow: hidden; }` y asignación de un único contenedor scrolleable vertical con `.custom-scrollbar` eliminando scrolls paralelos. |
| **v7.2 (2026-10-20)** | **Unificación Integral del Visor de Evidencias Fotográficas (Lightbox Gallery PRO):**<br>• Generación de miniaturas reales con `obtenerDriveThumbnail_` en tarjetas de Auditoría erradicando íconos rotos `📸`.<br>• Sustitución del modal roto de Auditoría por el **Lightbox Gallery PRO** con navegación carrusel, filmstrip inferior, indicador de paginación y zoom.<br>• Transformación de los enlaces externos `<a target="_blank">` en la ficha de SmartHub a botones interactivos in-app.<br>• Retorno suave automático al modal de SmartHub al cerrar el visor sin recargar la página.<br>• Verificación en vivo en Microsoft Edge (CDP puerto 9222) con 7 capturas en `capturas/55_evidencias_lightbox_unificado/` y 0 errores en consola. |
| **v8.9 (2026-11-03)** | **Arquitectura Multi-Rol (8 Roles) + Módulo de Bodega & Despachos (Fases 0–8):**<br>• Expansión de 4 a 8 roles canónicos (`ADMIN`, `JEFE_SOPORTE`, `JEFE_NOC`, `PROGRAMACION`, `SOPORTE`, `NOC`, `TECNICO`, `BODEGA`) con fuente única `permisosDeRol_()` y proyección DTO cerrada en lectura (`proyectarTicketsPorRol_()`).<br>• Especialización `NOC`/`JEFE_NOC` con priorización de Infraestructura arriba y CRUD exclusivo de `Infraestructura`.<br>• Agenda de campo en modo solo lectura para `TECNICO` vinculada por email.<br>• Módulo completo **Bodega & Despachos** (`Consultas_Bodega.gs`, `Views_Bodega_Vista.html`, `Notificaciones.gs`, `UI_TicketCard.html` contexto `'bodega'`): filtro por defecto Mañana (D+1), switch Por Técnico / Por Ticket, reporte de falta de material (`PENDIENTE_REPROGRAMACION` + evento `FALTA_MATERIAL`), toggle personal de correos (`alerta_material_email`), panel Admin de destinatarios (`Config_Notificaciones`) y digest diario global (6:00 PM / 10:00 PM). |


