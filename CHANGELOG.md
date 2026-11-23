# BITÁCORA HISTÓRICA DE EJECUCIÓN AUTÓNOMA NOCTURNA Y EXTENDIDA (CHANGELOG)
### Sistema de Gestión de Tickets TeleOps · Turno Extendido y Goal Autónomo
**Lead Full-Stack Architect & Staff Engineer**

---

## [AUDITORÍA CONTINUA WAVE 32 M171–M175 - Nov 2026] - VERSIÓN 123 (@123): IDENTIDAD CROMÁTICA INMEDIATA POR ESTADO, BADGE DE ESTADO PROMINENTE EN CABECERA Y BOTÓN ADAPTATIVO CONTEXTUAL
- **Badge de Estado Prominente en Cabecera de Tarjeta (`UI_TicketCard.html` L464–L474):**
  - Reubicado el badge de estado `${badgeEstadoHtml}` directamente a la fila superior de la tarjeta (junto al ID del ticket), asegurando que cualquier operador identifique de un vistazo instantáneo el estado sin tener que buscar en el footer.
  - La prioridad se trasladó al pie de la tarjeta (`Prioridad Media / Alta`), logrando balance visual limpio y jerarquía lógica.
- **Botón de Acción Contextual por Estado (`UI_TicketCard.html` L385–L405):**
  - Reemplazado el botón genérico naranja `SmartHub →` por botones coloreados e iconografiados específicamente según el estado del ticket:
    - **`Auditar`**: Púrpura sólido (`bg-purple-600 hover:bg-purple-800 text-white`) con ícono `verified` y etiqueta `Auditar →`.
    - **`Programado`**: Índigo sólido (`bg-indigo-600 hover:bg-indigo-700 text-white`) con ícono `event` y etiqueta `En Ruta →`.
    - **`Creado`**: Azul sólido (`bg-blue-600 hover:bg-blue-700 text-white`) con ícono `fiber_new` y etiqueta `Despachar →`.
    - **`Pendiente`**: Ámbar sólido (`bg-amber-600 hover:bg-amber-700 text-white`) con ícono `hourglass_top` y etiqueta `Asignar →`.
    - **`Cerrado`**: Esmeralda sólido (`bg-emerald-600 hover:bg-emerald-700 text-white`) con ícono `task_alt` y etiqueta `Cerrado ✓`.
    - **`Cancelado` / `Reprogramación`**: Rose sólido (`bg-rose-600 hover:bg-rose-700 text-white`) con ícono `update` y etiqueta `Reagendar →`.
- **Badges de Alto Contraste y Saturación (`App_Core.js.html` L1246–L1289):**
  - Elevada la saturación de los badges de estado a fondos `-100`, bordes `-300` y textos oscuros `-800`/`-900` con micro-punto `-600`, haciéndolos visibles a distancia.
- **Erradicación de Falso Indicador Verde en Tickets Abiertos (`App_Core.js.html` L275–L280):**
  - Neutralizado el badge de antigüedad SLA (`2d`, `3d`) a estilo gris pizarra con ícono de reloj `schedule`, alertando en rojo solo cuando supera los 7 días, eliminando falsos puntos verdes en tickets en proceso de auditoría o creación.
- **Compuertas & Despliegue de Producción:**
  - Compilador estricto `m110_gatekeeper.mjs` verificado: `M110_GATEKEEPER_ALL_PASSED=true`.
  - Suite unitaria VM `m123_vm_suite.mjs`: **`48/48 PASS`**.
  - Versión **`@123`** compilada y desplegada a los 3 Deployment IDs productivos de Google Apps Script.

---

## [AUDITORÍA CONTINUA WAVE 31 M166–M170 - Nov 2026] - VERSIÓN 122 (@122): RESTAURACIÓN INTEGRAL DEL SEMÁFORO CROMÁTICO HISTÓRICO CANÓNICO (AUDITAR PÚRPURA, PROGRAMADO ÍNDIGO, CREADO AZUL, PENDIENTE ÁMBAR, CERRADO VERDE, CANCELADO ROJO)
- **Restauración de Paleta Cromática Canónica e Histórica por Estado:**
  - **`Auditar` -> Púrpura / Purple:**
    - `App_Core.js.html`: `bg-purple-50 text-purple-700 border-purple-200` con micro-punto `bg-purple-500` pulsante.
    - `UI_TicketCard.html`: `glowMap.AUDITAR` restaurado a `border-l-4 border-l-purple-500` y botón de acción en programación restaurado a `bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700`.
    - `Views_Dashboard.html`: Pestaña superior `tabBadgeAuditar` (`bg-purple-500` punto, `bg-purple-100 text-purple-800` badge) y filtro drawer (`bg-purple-500` punto, `text-purple-600` ícono `fact_check`).
    - `Views_SmartHub.html`: Línea de vida / Stepper circular actualizado a `bg-purple-600 ring-purple-100` y texto `text-purple-700 font-bold`.
    - `Views_Auditoria.html`: Banner contador y badge de órdenes pendientes por auditar homologados a `bg-purple-50 text-purple-700 border-purple-200` y punto `bg-purple-500`.
    - `Views_Admin.html`: Borde lateral de tabla administrativa a `border-l-purple-500`.
  - **`Programado` -> Índigo / Azul Marino:**
    - `App_Core.js.html`: `bg-indigo-50 text-indigo-700 border-indigo-200` con micro-punto `bg-indigo-500` pulsante.
    - `UI_TicketCard.html`: `glowMap.PROGRAMADO` a `border-l-4 border-l-indigo-500`.
    - `Views_Dashboard.html`: Pestaña `tabBadgeRuta` (`bg-indigo-500` punto, `bg-indigo-100 text-indigo-800` badge) y filtro drawer (`bg-indigo-500` punto, `text-indigo-500` ícono `calendar_month`).
    - `Views_Admin.html`: Borde lateral de tabla administrativa a `border-l-indigo-500`.
  - **`Creado` -> Azul Tecnológico:**
    - `App_Core.js.html`: `bg-blue-50 text-blue-700 border-blue-200`, dot `bg-blue-500`.
    - `UI_TicketCard.html`: `glowMap.CREADO` a `border-l-4 border-l-blue-600`.
  - **`Pendiente` -> Ámbar / Amarillo Operativo:**
    - `App_Core.js.html`: `bg-amber-50 text-amber-700 border-amber-200`, dot `bg-amber-500`.
    - `UI_TicketCard.html`: `glowMap.PENDIENTE` a `border-l-4 border-l-amber-500`.
  - **`Cerrado` -> Verde Esmeralda:**
    - `App_Core.js.html`: `bg-emerald-50 text-emerald-700 border-emerald-200`, dot `bg-emerald-500`.
    - `UI_TicketCard.html`: `glowMap.CERRADO` a `border-l-4 border-l-emerald-500`.
  - **`Cancelado` / `Pendiente Reprogramación` -> Rojo / Rose:**
    - `App_Core.js.html`: `bg-rose-50 text-rose-700 border-rose-200`, dot `bg-rose-500`.
    - `UI_TicketCard.html`: `glowMap.CANCELADO` a `border-l-4 border-l-rose-500`, `glowMap.PENDIENTE_REPROGRAMACION` a `border-l-4 border-l-rose-600`.
- **Compuertas & Despliegue de Producción:**
  - Compilador estricto `m110_gatekeeper.mjs` verificado: `SYNTAX_CHECK ok=54 err=0`, `ALL_SCRIPTS_COMBINED_OK=true count=45`, `M110_GATEKEEPER_ALL_PASSED=true`.
  - Suite unitaria VM `m123_vm_suite.mjs`: **`48/48 PASS`**.
  - Versión **`@122`** compilada y desplegada a los 3 Deployment IDs productivos de Google Apps Script.

---

## [AUDITORÍA CONTINUA WAVE 30 M161–M165 - Nov 2026] - VERSIÓN 121 (@121): HOMOLOGACIÓN SEMÁFORO CROMÁTICO ESTRICTO POR ESTADO DE TICKET Y ERRADICACIÓN DE BADGE VERDE FALSO EN MODAL
- **Corrección de Mapeo Cromático por Estado (`App_Core.js.html` L1245–L1255):**
  - Incorporado formalmente el estado `CREADO` (`bg-blue-50 text-blue-700 border-blue-200` con micro-punto `bg-blue-500` pulsante) dentro de `obtenerBadgeEstadoTicket_()`, el cual caía por defecto al estilo neutro gris pizarra.
  - Asegurada la paleta canónica inequívoca:
    - **`Creado`**: Azul Tecnológico (`bg-blue-50 text-blue-700`, punto azul).
    - **`Programado`**: Azul/Cyan de Marca (`bg-sky-50 text-sky-800`, punto brand).
    - **`Pendiente`**: Ámbar Operativo (`bg-amber-50 text-amber-700`, punto ámbar).
    - **`Auditar`**: Ámbar Intenso de Revisión (`bg-amber-50 text-amber-800`, punto ámbar 600).
    - **`Pendiente Reprogramación`**: Rosa / Rojo (`bg-rose-50 text-rose-700`, punto rose).
    - **`Cerrado`**: Verde Esmeralda de Aprobación (`bg-emerald-50 text-emerald-700`, punto esmeralda).
    - **`Cancelado`**: Gris Pizarra Neutral (`bg-rose-50 text-rose-700`, punto rose).
- **Erradicación de Badge Estático Falso en Cabecera Modal (`Views_Programacion.html` L1005–L1010):**
  - Reemplazado el badge verde hardcodeado (`bg-emerald-50`) en la cabecera de `Despachar Orden` por la invocación canónica a `obtenerBadgeEstadoTicket_(ticket.estado)`, garantizando que el modal refleje en tiempo real el color y dot semántico real del ticket abierto (e.g. Azul para `Creado`, Sky para `Programado`, etc.).
- **Borde Lateral de Resalte en Tarjetas (`UI_TicketCard.html` L156–L165):**
  - Incorporado `CREADO: 'border-l-4 border-l-blue-600'` y `REVISOR_SOPORTE: 'border-l-4 border-l-blue-600'` en `glowMap`, asegurando identidad visual completa y consistente en la Mesa de Tickets y Programación.
- **Compuertas & Despliegue de Producción:**
  - Gatekeepers `m110_gatekeeper.mjs` y `m123_vm_suite.mjs` verificados: `M110_GATEKEEPER_ALL_PASSED=true`, `48/48 PASS`.
  - Versión **`@121`** compilada y desplegada a los 3 Deployment IDs productivos de Google Apps Script.

---

## [AUDITORÍA CONTINUA WAVE 29 M156–M160 - Nov 2026] - VERSIÓN 120 (@120): CORRECCIÓN ARQUITECTÓNICA DE DISTRIBUCIÓN EN MODAL DESPACHAR, ERRADICACIÓN DE COLISIÓN BADGE-BOTÓN Y BADGE DE REFUERZOS INDEPENDIENTE
- **Corrección de Distribución y Jerarquía en Columna Derecha (`Views_Programacion.html` L1165–L1190):**
  - Reubicada la alerta `#alertaFueraZona` al interior del contenedor de dotación bajo `Asignar Cuadrilla`, con formato ultracompacto (`text-[11px] px-2.5 py-1`) de 1 sola línea (`truncate`), erradicando el banner invasivo de 5 líneas que desplazaba el buscador y la tarjeta de técnico sugerido fuera del viewport.
- **Erradicación de Colisión y Solapamiento en Tarjetas de Técnicos (`Views_Programacion.html` L1750–L1775):**
  - Eliminado el `flex-wrap` y los badges sobredimensionados que causaban que el indicador de zona saltara de línea y se dibujara debajo del botón `✓ Elegido`.
  - Implementada contención estricta en 1 línea: especialidad acotada (`max-w-[85px] truncate`), zona con ícono semántico compacto (`check_circle` en verde esmeralda o `location_off` en ámbar con `truncate` y tooltip `title`), y botón de selección con `whitespace-nowrap shrink-0 ml-2`, garantizando cero colisiones independientemente de la longitud del municipio o nombre.
- **Badge de Refuerzos Independiente en Footer (`Views_Programacion.html` L1265–L1275, L1875–L1900):**
  - Desacoplado `#footerRefuerzosBadge` (`shrink-0 whitespace-nowrap`) de `#footerSummary`, permitiendo que el nombre del técnico líder se trunque de forma elástica sin cortar ni ocultar el badge `+N refuerzos`.
- **Compuertas & Despliegue de Producción:**
  - Compilador estricto `m110_gatekeeper.mjs` verificado: `SYNTAX_CHECK ok=54 err=0`, `ALL_SCRIPTS_COMBINED_OK=true count=45`, `LINEAR_SCAN_COUNT=0`, `HIDDEN_BP_COUNT=0`, `MISSING_CSSOM_*=0`, `OFFBRAND_HEX_COUNT=0`.
  - Suite unitaria VM `m123_vm_suite.mjs`: **`48/48 PASS`**.
  - Versión **`@120`** compilada y desplegada a los 3 Deployment IDs productivos de Google Apps Script.

---

## [AUDITORÍA CONTINUA WAVE 28 M151–M155 - Nov 2026] - VERSIÓN 119 (@119): BLINDAJE LAYOUT MULTI-TÉCNICO EN MODAL DESPACHAR, WHITESPACE-NOWRAP INVIOLABLE Y ALERTAS DINÁMICAS DE COBERTURA FUERA DE ZONA
- **Blindaje Estructural contra Rotura de Layout en Modal de Despacho (`Views_Programacion.html` L1256–L1282, L1873–L1905):**
  - **Contención Elástica en Footer Modal:** Asignado `min-w-0 flex-1 overflow-hidden` en el contenedor del resumen y `truncate` al elemento `#footerSummary`.
  - **Formateo Inteligente de Cuadrilla Múltiple:** Cuando se seleccionan múltiples técnicos (+2 técnicos o dotaciones con refuerzos), el resumen formatea limpiamente el líder asignado y agrupa el excedente como pill badge compacto (`+N refuerzos`) con tooltip completo (`title`), erradicando la saturación de 200+ caracteres que estrangulaba el ancho de los botones de acción.
  - **Inviolabilidad de Botones (`whitespace-nowrap shrink-0`):** Aplicada protección estricta a los botones `Cancelar` y `Confirmar y Notificar Cuadrilla`, imposibilitando que los botones se quiebren o compriman verticalmente en letras apiladas ante cualquier cantidad de técnicos seleccionados.
- **Alertas Reactivas de Cobertura y Zona de Técnicos (`Views_Programacion.html` L1185–L1198, L1665–L1682, L1745–L1775):**
  - **Alerta Táctica Stitch Global (`#alertaFueraZona`):** Implementado banner dinámico de advertencia Stitch (`bg-amber-50 border-amber-200 text-amber-900`) que se activa automáticamente cuando uno o más técnicos asignados pertenecen a una zona de cobertura distinta a la del ticket (e.g. *Bucaramanga*, *El Carmen de Chucurí* en órdenes de *Cimitarra*), detallando nombres y recomendando validar tiempos de traslado y viáticos.
  - **Micro-Badges de Zona por Técnico:** En la lista de técnicos disponibles (`renderizarOtrosTecnicos`), cada técnico ahora exhibe claramente su estatus de cobertura con badges semánticos (`✓ En Zona` en verde esmeralda o `⚠️ Fuera de Zona (MUNICIPIO)` en ámbar contrastante).
  - **Badge de Técnico Sugerido:** Actualizado el pill `#badgeSuggestedEnZona` para señalar visualmente si el técnico sugerido pertenece a otra zona.
- **Compuertas & Certificación Integral:**
  - Compilador estricto `m110_gatekeeper.mjs` verificado: `SYNTAX_CHECK ok=54 err=0`, `ALL_SCRIPTS_COMBINED_OK=true count=45`, `LINEAR_SCAN_COUNT=0`, `HIDDEN_BP_COUNT=0`, `MISSING_CSSOM_*=0`, `OFFBRAND_HEX_COUNT=0`.
  - Suite unitaria VM `m123_vm_suite.mjs`: **`48/48 PASS`**.
  - Versión **`@119`** compilada y desplegada a los 3 Deployment IDs productivos de Google Apps Script.

---

## [AUDITORÍA CONTINUA WAVE 27 M146–M150 - Nov 2026] - VERSIÓN 117 (@117): ERRADICACIÓN TOTAL DEL PATRÓN FRÁGIL `hidden bp:` Y CONTENCIÓN NEGATIVA CANÓNICA `max-lg:hidden` EN CSSOM
- **Resiliencia Responsiva en Shell Principal (`CSS_Bundle.html` L7516–L7530; `Index.html` L184):**
  - Incorporadas formalmente las utilidades de contención negativa canónica `@media (max-width: 1023px) { .max-lg\:hidden, .max-lg\:block, .max-lg\:flex }` en el motor de estilos compilado `CSS_Bundle.html`.
  - Reemplazado el patrón frágil de colisión `hidden lg:hidden` en el backdrop del sidebar (`#sidebarBackdrop` en `Index.html`) por `hidden max-lg:hidden`, asegurando que `HIDDEN_BP_COUNT=0` en todo el proyecto sin colisiones con la regla legada `.hidden !important`.
- **Compuertas & Certificación Integral:**
  - Compilador estricto `m110_gatekeeper.mjs` verificado: `SYNTAX_CHECK ok=54 err=0`, `ALL_SCRIPTS_COMBINED_OK=true count=45`, `LINEAR_SCAN_COUNT=0`, `HIDDEN_BP_COUNT=0`, `MISSING_CSSOM_*=0`, `OFFBRAND_HEX_COUNT=0`.
  - Suite unitaria VM `m123_vm_suite.mjs`: **`48/48 PASS`**.
  - Versión **`@117`** compilada y desplegada a los 3 Deployment IDs productivos de Google Apps Script.

---

## [AUDITORÍA CONTINUA WAVE 24–26 M141–M145 - Nov 2026] - VERSIÓN 115 (@115): UNIVERSALIZACIÓN COMPLETA STITCH EN BODEGA, FRECUENCIAS RF, CATÁLOGOS ADMIN, REPORTES Y SIMULADOR RBAC
- **Universalización de Touch-Targets Ergonómicos (`Views_Bodega.html`, `Views_Frecuencias.html`, `Views_Admin.html`, `Views_Reportes.html`, `Views_Auth_Perfiles.html`):**
  - **Bodega Logística (`Views_Bodega.html`):** Modernizado el modal de diálogo `<dialog>` para reporte de faltante de material (`modalFaltaMaterialBodega`) y el modal SweetAlert2 de configuración de destinatarios (`abrirModalConfigDestinatariosBodega_`) implementando botones de cierre táctil canónicos `min-h-[44px] min-w-[44px] sm:w-8 sm:h-8 rounded-lg hover:bg-slate-100`. Sustituida sombra arbitraria en la toolbar de filtros por `shadow-xs border border-slate-200/80`.
  - **Frecuencias & Espectro RF (`Views_Frecuencias.html`):** Optimizados los botones de cierre en la consola principal de nodo/torre (`modalFrecuenciasNodo`), en el formulario de nuevos APs de enlace (`modalFormularioFrecuencia`) y en el modal de nueva torre (`modalNuevaTorreInfra`) a `min-h-[44px] min-w-[44px] sm:w-8 sm:h-8 rounded-lg`.
  - **Catálogos Maestros & CRUDs (`Views_Admin.html`):** Actualizados los botones de cierre en el modal boutique de inspección de entidad (`verModalAdmin`) y en el drawer lateral de filtros estructurados (`#drawerFiltrosAdmin`) a `min-h-[44px] min-w-[44px] sm:w-8 sm:h-8 rounded-lg`.
  - **Reportes & Liquidación (`Views_Reportes.html`):** Estandarizado el botón de cierre táctil en la cabecera del modal de auditoría individual y planilla de bonificación (`teleops-drilldown-modal`) y ampliado el botón de limpieza de búsqueda a `w-6 h-6`.
  - **Autenticación & RBAC (`Views_Auth_Perfiles.html`):** Modernizado el botón de cierre en el modal del Simulador de Roles de Usuario para Administrador (`abrirModalSimuladorAdmin_`) adoptando `min-h-[44px] min-w-[44px] sm:w-8 sm:h-8 rounded-lg`.
- **Compuertas & Despliegue de Producción:**
  - Compilador estricto `m110_gatekeeper.mjs` verificado: `SYNTAX_CHECK ok=54 err=0`, `ALL_SCRIPTS_COMBINED_OK=true count=45`, `LINEAR_SCAN_COUNT=0`, `MISSING_CSSOM_*=0`, `OFFBRAND_HEX_COUNT=0`.
  - Suite unitaria VM `m123_vm_suite.mjs`: **`48/48 PASS`**.
  - Versión **`@115`** compilada y desplegada a los 3 Deployment IDs productivos de Google Apps Script.

---

## [AUDITORÍA CONTINUA WAVE 21–23 M136–M140 - Nov 2026] - VERSIÓN 111 (@111): ADOPCIÓN SISTEMA DE DISEÑO GOOGLE STITCH, TOUCH-TARGETS ACCESIBLES EN MODALES Y DRAWERS, Y OPTIMIZACIÓN CSSOM
- **Optimización de Accesibilidad y Touch-Targets Móvil (`CSS_Bundle.html`, `Views_Combustible.html`, `Views_Dashboard.html`, `Views_Programacion.html`, `Views_SmartHub.html`, `Views_Auditoria.html`):**
  - **`CSS_Bundle.html`:** Enriquecido `.chip-filter-btn` con `min-height: 40px;` en desktop y `min-height: 44px;` en viewport móvil (`max-width: 640px`), garantizando cumplimiento estricto del touch-target mínimo de 44px sin alterar el flujo visual compacto.
  - **`Views_Combustible.html`:** Modernizados los botones de cierre táctil en los 8 modales de control de flota (`modalKmInicialFlota`, `modalKmFinalFlota`, `modalTanqueadaFlota`, `modalNuevoVehiculoFlota`, `modalHistorialVehiculoFlota`, `modalEditarJornadaFlota`, `modalEditarTanqueadaFlota`) al estándar Stitch: `min-h-[44px] min-w-[44px] sm:w-8 sm:h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center`. Eliminados inline-styles (`max-height: 90vh` -> `max-h-[90vh]`) y sustituidos botones partidos en dos líneas con `whitespace-nowrap min-h-[36px]`.
  - **`Views_Dashboard.html`:** Pulidos los botones de cierre en el visor de evidencias fotográficas (`#btnCerrarVisor`) y en el drawer de filtros (`#btnCerrarDrawer`) adoptando `min-h-[44px] min-w-[44px] sm:w-8 sm:h-8`. Sustituido selector de sombra no estándar por `shadow-xs border border-slate-200/80` y ampliado el botón de limpieza de búsqueda (`w-6 h-6`).
  - **`Views_Programacion.html`:** Actualizados los botones de cierre en drawer de filtros (`#drawerFiltrosProgramacion`), modal de traza de despacho y modal de bitácora global a `min-h-[44px] min-w-[44px] sm:w-8 sm:h-8`. Ampliado botón de limpieza predictiva `#progClearSearch` (`w-6 h-6`).
  - **`Views_SmartHub.html`:** Actualizado botón de cierre de la cabecera modal (`Swal.close()`) a `min-h-[44px] min-w-[44px] sm:w-8 sm:h-8 rounded-lg` para manipulación ergonómica en pantallas táctiles.
  - **`Views_Auditoria.html`:** Actualizado botón de cierre del drawer de filtros (`#drawerFiltrosAuditoria`) a `min-h-[44px] min-w-[44px] sm:w-8 sm:h-8 rounded-lg`.
- **Compuertas & Certificación Integral (`M136`–`M140`):**
  - Compilador y Gatekeeper `m110_gatekeeper.mjs` verificado: `SYNTAX_CHECK ok=54 err=0`, `ALL_SCRIPTS_COMBINED_OK=true count=45`, `LINEAR_SCAN_COUNT=0`, `MISSING_CSSOM_*=0`, `OFFBRAND_HEX_COUNT=0`.
  - Suite unitaria `m123_vm_suite.mjs`: **`48/48 PASS`**.
  - Desplegada la versión **`@111`** a los 3 Deployment IDs de producción de Google Apps Script.

---

## [AUDITORÍA CONTINUA WAVE 20 M131–M135 - Nov 2026] - VERSIÓN 108 (@108): SELECCIÓN Y APROBACIÓN MASIVA POR LOTE HABILITADA PARA JEFE_SOPORTE Y JEFE_NOC EN AUDITORÍA & CDP CERTIFICADO
- **Extensión RBAC para Aprobación en Lote en Auditoría (`Views_Auditoria.html` L445, L478; `UI_TicketCard.html` L382–L385):**
  - Habilitados los controles de selección masiva (`#audCheckAll`, `#audSelectedBadge`, `#btnAudAprobarLote`) en la cabecera de la vista de Auditoría para los roles `JEFE_SOPORTE` y `JEFE_NOC` (anteriormente restringidos exclusivamente a `ADMIN`).
  - Renderizado de checkboxes individuales (`.aud-ticket-check`) en cada tarjeta para los auditores operativos (`JEFE_SOPORTE` y `JEFE_NOC`), sincronizando reactivamente el set de seleccionados (`auditoriaSeleccionados_`) y preservando el estado de marcado entre re-renderizados.
  - Corrección visual en la transición de opacidad del botón `#btnAudAprobarLote` (removiendo clases `opacity-40`, `opacity-50` y `opacity-60` al habilitarse).
- **Certificación Interactiva E2E vía Chrome CDP Headless (`m131_test_auditoria_jefe_lote.mjs`):**
  - Verificada la sesión activa de `JEFE_SOPORTE` navegando a la mesa de Auditoría con detección de 2 tarjetas pendientes.
  - Ejecutada selección en lote con `#audCheckAll` -> badge activado en "2 seleccionados", botón `#btnAudAprobarLote` habilitado.
  - Disparado modal interactivo SweetAlert2 "Aprobación Masiva por Lote" con nota de calidad institucional y confirmación; ambos tickets procesados optimísticamente en DOM y actualizados a `Cerrado` en backend con **0 errores de consola y 0 fallos de red**.
- **Despliegue de Producción:**
  - Versión **`@108`** compilada, versionada y desplegada a los 3 Deployment IDs de Google Apps Script.

---

## [AUDITORÍA CONTINUA WAVE 19 M126–M130 - Nov 2026] - VERSIÓN 107 (@107): RESTAURACIÓN INTEGRAL DE BOTONES APROBAR Y RECHAZAR EN AUDITORÍA, SINTAXIS CANÓNICA EN UI_TICKETCARD Y PALETA 100% CORPORATIVA
- **Restauración de Botones Aprobar y Rechazar en Auditoría (`UI_TicketCard.html` L160–L175, L235–L265, L415–L425):**
  - Subsanada colisión de sintaxis por duplicación de `const prio` y `let prioClass` en `UI_TicketCard.html`, la cual arrojaba un `SyntaxError` que impedía la declaración global de `window.renderizarTicketCardUniversal_` y provocaba que la vista de Auditoría Técnica y Cierres renderizara 0 tarjetas.
  - Definida canónicamente la variable `esRetiroCard` dentro de la función universal de renderizado, evitando `ReferenceError` y reconociendo automáticamente ítems de desmonte y devolución a bodega.
  - Incorporado `event.stopPropagation()` en los disparadores onclick de `aprobarYCerrarUI(ticket_id)` y `rechazarTicketUI(ticket_id)` para asegurar la apertura directa del modal interactivo SweetAlert2 sin colisionar con la selección de la tarjeta.
- **Resiliencia en Backend de Aprobación de Auditoría (`Tickets_Service.gs` L710–L735):**
  - Mejorada la resolución del técnico asignado en `resolverTecnicosAsignadosTicketO1_()` con cruce por nombre y cédula en la tabla de técnicos.
  - Agregado fallback resiliente `'SISTEMA'` en `aprobarTicketJefe` para tickets internos o sin visita de campo física, evitando excepciones no controladas y garantizando que ningún ticket quede atascado en estado `Auditar`.
- **Erradicación de Clases Off-Brand en `CSS_Bundle.html` (L2846–L2892, L4725–L4745):**
  - Sustituidos gradientes residuales `#9333ea`, `#7e22ce`, `#4f46e5`, `#4338ca`, `#7c3aed`, `#6b21a8` y `#3730a3` por la paleta corporativa oficial de OCA TICS (`#0B132B`, `#0F172A`, `#0284c7`, `#00A8E8`), logrando `OFFBRAND_HEX_COUNT=0` en el gatekeeper estricto.
- **Compuertas & Certificación E2E (`M126`–`M128`):**
  - Gatekeeper `m110_gatekeeper.mjs` (`M110_GATEKEEPER_ALL_PASSED=true`, `SYNTAX ok=54 err=0`, `OFFBRAND_HEX_COUNT=0`), suite unitaria `m123_vm_suite.mjs` **`47/47 PASS`** (incluyendo test 47 para `UI_TicketCard`), y prueba interactiva CDP `m128_test_auditoria_clicks.mjs` (aprobación y rechazo exitosos con 0 errores en consola) desplegada a **`@107`** en los 3 Deployment IDs.

---

## [AUDITORÍA CONTINUA WAVE 18 M121–M125 - Nov 2026] - VERSIÓN 106 (@106): TELEMETRÍA REAL DE KPIs EN DASHBOARD, CONTADOR SMARTHUB REAL, ANTI-TRUNCADO FORMKIT Y CDP INTERACTIVO DE MODALES
- **Telemetría Real en KPIs Bento de Mesa de Tickets (`Tickets_Service.gs` L12–L59, L82–L86, L150–L154; `Views_Dashboard.html` L112–L151, L795–L946, L2131–L2158):**
  - `resumenTickets_()` calcula en la misma pasada O(1) (0 lecturas extra a Google Sheets) los indicadores reales `hoy` (órdenes radicadas hoy hora Colombia), `cobertura_ruta` (`Math.round(programados / activas * 100)`) y `tasa_cierre` (`Math.round(cerrados / total * 100)`), exponiéndolos también con valores consistentes para `BODEGA`/`TECNICO` en `obtenerArranque()` y `obtenerDeltaSync()`.
  - Erradicadas las 7 métricas estáticas simuladas de `renderizarDashboardShellHtml_()` (`+12 hoy`, `+4.2%`, `Capacidad: 82%`, `Espera: 24 min`, `96.4% SLA`, `+2.4%`, `7 días:`) reemplazándolas por spans reactivos (`#kpiHoyTxt`, `#kpiActivasSub`, `#kpiAuditarBadge`, `#kpiCoberturaSub`, `#kpiCriticosSub`, `#kpiTasaCierreBadge`, `#kpiAuditarSub`) hidratados en tiempo real tanto en render inicial como en `sincronizarMetricasDashboard_()`.
  - Corregido `calcularSerie7DiasKpi_()` para usar fecha calendario local Colombia (evitando corrimiento UTC nocturno) y mostrar `0` real cuando hay tickets cargados en lugar de inventar curvas sintéticas por día vacío.
- **Sincronización Real del Sidebar SmartHub & Programación (`App_Core.js.html` L2405–L2411):**
  - Corregido `#badgeNavSmart` (`SmartHub Cuadrillas`) en `actualizarContadoresSidebar_()` para reflejar `res.programados` (las órdenes `'Programado'` que realmente lista SmartHub) y `#badgeNavProg` para sumar `res.por_asignar + res.programados`.
- **Anti-Truncado en Botones de Actividad FormKit (`FormKit_Core.js.html` L1755–L1774):**
  - Ajustado `sintetizarNombreActividadDB_()` elevando el umbral de síntesis de `30` a `36` caracteres y abreviando `Mantenimiento -> Mant.` solo cuando supera `34` caracteres, eliminando el corte visual `"Mantenimiento Fibra Óptica FT…"` detectado en la inspección CDP de Nueva Orden.
- **Compuertas & Certificación CDP Interactiva (`M123`–`M125`):**
  - Gatekeeper `m110_gatekeeper.mjs` (`M110_GATEKEEPER_ALL_PASSED=true`, `SYNTAX ok=54 err=0`, `MISSING_CSSOM_*=0`), suite unitaria `m123_vm_suite.mjs` **`46/46 PASS`**, y certificación CDP interactiva `m124_wave18_cdp.mjs` (4 capturas `1440x900`: KPIs reales Dashboard + modal FormKit Nueva Orden + modal Despachar Orden + Centro de Analítica Reporte Flota, `totalIssues=0`, watchdog 90s) desplegada a **`@106`** en los 3 Deployment IDs.

---

## [AUDITORÍA CONTINUA WAVE 17 M116–M120 - Nov 2026] - VERSIÓN 105 (@105): DTO `TECNICO` `prioridad`/`fecha`, RESUMEN `BODEGA`/`TECNICO`, TABS SMARTHUB `44px` 1 LÍNEA, MARQUEE RF PRESERVADO Y CDP 8/8 ROLES
- **DTO `TECNICO` Completo y Contadores Sidebar por Rol (`Tickets_Service.gs` L65–L70, L131–L138, L663–669, `Views_Bodega.html` L425–428):**
  - Incluidos `prioridad` y `fecha_creacion` en la proyección segura de `proyectarTicketsPorRol_` para `TECNICO`, corrigiendo el fallback `'MEDIA'` que ocultaba órdenes `'CRÍTICA'` en SmartHub móvil.
  - Calculado `resumen` real desde `primerLote.total` / `lote.total` en `obtenerArranque()` y `obtenerDeltaSync()` para `BODEGA` (`resumen.bodega`) y `TECNICO` (`resumen.pendientes`), manteniendo aislamiento RBAC sin lecturas extra a Sheets; `Views_Bodega.html` sincroniza `#badgeNavBodega` vía `actualizarContadoresSidebar_`.
- **Tabs SmartHub Móvil en 1 Línea (`Views_SmartHub.html` L1470–1486, L1561–1573):**
  - Botones `#btnShTecProg` (`Programadas`) y `#btnShTecTodas` (`Mis Órdenes`) unificados en una sola línea con `whitespace-nowrap min-h-[44px] sm:min-h-0 flex-1` tanto en render inicial como al alternar estado activo.
- **Preservación DOM AirView & Marquee Zoom RF (`Views_Frecuencias.html` L714–L729):**
  - Corregido `cambiarNodoSeleccionadoRF()` para escribir estados de carga sobre `#svgMountRF` (`svgMount`) en lugar de sobrescribir `#contenedorPistasEspectro`, evitando destruir `#selectionMarqueeRF` y preservando 100% el gráfico SVG + cuadro de zoom Marquee al cambiar de torre.
- **Compuertas & Certificación Completa 8/8 Roles (`M118`–`M120`):**
  - Gatekeeper `m110_gatekeeper.mjs` (`M110_GATEKEEPER_ALL_PASSED=true`, `SYNTAX ok=54 err=0`), suite `m118_vm_suite.mjs` **`43/43 PASS`**, y auditoría CDP real `m119_wave17_cdp.mjs` cerrando la matriz **8/8 roles** (`TECNICO` móvil `CRÍTICA` + tabs `44px`, `JEFE_SOPORTE` Auditoría, `JEFE_NOC` Frecuencias RF con SVG/Marquee, `SOPORTE` Mesa sin botones admin; `totalIssues=0`) desplegada a **`@105`** en los 3 Deployment IDs.

---

## [AUDITORÍA CONTINUA WAVE 16 M111–M115 - Nov 2026] - VERSIÓN 104 (@104): CONTADORES REALES & `Mbps` LIMPIO EN ADMIN, `total_en_cola` O(1) EN BODEGA, SUITE `40/40` Y CDP MULTI-ROL
- **Contadores Reales y Unidad Única `Mbps` en Catálogos Admin (`Views_Admin.html` L223–250, L571–593, L678–685, L1095–1182):**
  - Sincronización inmediata en `actualizarBadgeEstado()` de `#adminBadgeEstado`, `#adminTotalPillBadge`, `#adminCountVisible` y `#drawerBadgeTotalFiltradoAdmin` con `adminState.total`, eliminando el falso `20` inicial (`"2 registros"` en lugar de `"20 registros más recientes"` cuando hay `2` clientes).
  - Añadido helper `formatearAnchoBandaAdmin_()` (usado en tabla, detalle y tarjetas), convirtiendo `'300M'`/`'200M'`/`'150'`/`'1G'` en `'300 Mbps'`, `'200 Mbps'`, `'150 Mbps'`, `'1 Gbps'` y eliminando el defecto `'300M Mbps'` / `'200M Mbps'`.
- **Contador O(1) de Cola y Concordancia Singular/Plural en Bodega (`Modulo_Bodega.gs` L80–218, `Views_Bodega.html` L96, L386–432, L694):**
  - `listarDespachosBodega()` calcula `total_en_cola` en la misma pasada O(1) sin lecturas extra a Google Sheets.
  - Sustituido el placeholder `'...'` de `#badgeBodegaColaNum` por `0` y sincronización inmediata vía `data.total_en_cola` en todos los modos (`Mañana D+1`, `Hoy`, `Cola`, `Rango`), más concordancia singular/plural (`1 cuadrilla asignada`, `1 unidad requerida`, `Ver 1 orden asociada`).
- **Compuertas & Auditoría Multi-Rol (`M113`–`M115`):**
  - Gatekeeper `m110_gatekeeper.mjs` (`M110_GATEKEEPER_ALL_PASSED=true`, `SYNTAX ok=54 err=0`), suite `m113_vm_suite.mjs` **`40/40 PASS`** (`total_en_cola` + Zero PII, `formatearAnchoBandaAdmin_`, RBAC multi-rol `PROGRAMACION`/`TECNICO`), y auditoría CDP real multi-rol `m114_wave16_cdp.mjs` (4 capturas: `ADMIN` Catálogos, `BODEGA` sin PII, `PROGRAMACION` Agenda, `TECNICO` SmartHub Móvil `390x844` con `document.fonts.ready`, `totalIssues=0`) desplegada a **`@104`** en los 3 Deployment IDs.

---

## [AUDITORÍA CONTINUA WAVE 15 M106–M110 - Nov 2026] - VERSIÓN 103 (@103): ZERO `violet`/`purple` RESIDUAL, 100% CSSOM `shadow-[]`/PSEUDO-CLASES, `API_PUBLICA_` FLOTA Y SUITE `37/37`
- **Erradicación 100% de `violet`/`purple` Residual (`M106`):**
  - `Views_Auth_Perfiles.html` (L258): botón `ADMINISTRADOR (Restaurar)` actualizado de `bg-violet-600` a Navy corporativo `bg-[#0B132B] text-white`.
  - `Views_Bodega.html` (L69): icono `admin_panel_settings` de `Destinatarios Alerta` actualizado de `text-violet-600` a `text-sky-600`.
  - `UI_CentroNotificaciones.html` (L223–229): eliminada clave legacy `'purple'` en `colorStyles`.
- **Paridad 100% CSSOM `shadow-[...]` y Pseudo-Clases (`CSS_Bundle.html` · `M107`):**
  - Añadidas reglas `shadow-[0_1px_3px_rgba(0,0,0,0.02)]`, `shadow-[0_1px_8px_rgba(0,0,0,0.03)]`, `shadow-[0_1px_8px_rgba(0,0,0,0.04)]`, pseudo-clases `hover:*`, `focus:*`, `group:hover .group-hover:*`, `peer:checked ~ .peer-checked\:bg-brand-600`, `dark:hover:border-blue-500/50`, `hover:border-sky-200`, `.font-tabular`, `.animate-in.zoom-in-95` y utilidades faltantes (`max-h-36`, `max-h-64`, `max-w-4xl`, `bg-sky-100`, etc.), logrando `MISSING_CSSOM_BP=0`, `MISSING_CSSOM_ARB=0` y `MISSING_CSSOM_PSEUDO=0`.
- **Endurecimiento `API_PUBLICA_` y Ortografía CSV Flota (`Core.gs` L180, `Views_Combustible.html` L2464 · `M108`):**
  - Registrada `reasignarTecnicoVehiculoFlota` en `API_PUBLICA_` para paridad con `Modulo_Combustible.gs` L743 y `App_Core.js.html` L1989.
  - Corregida cabecera CSV `'Vehiculo'` -> `'Vehículo'` en `exportarCsvFlota_()` con BOM UTF-8 `\uFEFF` y escape anti-inyección.
- **Compuertas & Verificación (`M108`–`M110`):**
  - Gatekeeper endurecido `m110_gatekeeper.mjs` (`M110_GATEKEEPER_ALL_PASSED=true`, `MISSING_CSSOM_PSEUDO=0`, `M60_OFFBRAND_COUNT=0`), suite `m108_vm_suite.mjs` (`37/37 PASS`), 4 capturas CDP (`simulador_roles_admin_1440x900.png`, `bodega_despachos_admin_1440x900.png`, `admin_catalogos_1440x900.png`, `flota_combustible_mobile_390x844.png`) con `totalIssues=0`, y despliegue **`@103`** en los 3 Deployment IDs productivos.

---

## [AUDITORÍA CONTINUA WAVE 14 M101–M105 - Nov 2026] - VERSIÓN 102 (@102): DEDUPLICACIÓN NOTIFICACIONES, CABECERA SIN CORTE, 100% CSSOM TIMELINE/TABLAS Y SUITE 34/34
- **Deduplicación y Reglas Notificaciones (`Notificaciones.gs` L414–L583):**
  - Deduplicación por llave compuesta `ticket_id|tipo` (`vistosTipo`) además de `obj.id` en `agregarNotif_`, eliminando duplicados entre Pasada 1 (`Asignaciones`) y Pasada 2 (`Tickets`) sin perder el resumen de materiales (`extra`) en `OPS_PROG_`.
  - Sustitución de etiqueta proscrita `'purple'` por `'amber'` en `AUDIT_REQ_` y normalización de fallback unidad `'und'` -> `'UND'`.
- **Panel Centro de Notificaciones Sin Truncamiento (`UI_CentroNotificaciones.html` L9–L10, L300):**
  - Etiqueta corta `Notificaciones` (`title="Centro de Notificaciones"`) y subtítulo dinámico `Alertas operativas` / `'Rol: ' + res.rol` evitando cortes `"Centro de Notifica..."` y `"Bandeja activa · Rol: AD..."` tanto en desktop `1440x900` como en móvil `390x844`.
- **Paridad 100% CSSOM Timeline Negativo y Tablas (`CSS_Bundle.html`):**
  - Añadidas clases arbitrarias con prefijo negativo `.-left-\[17px\]`, `.-left-\[24px\]` y breakpoint `@media (min-width: 640px)` `.sm\:-left-\[23px\]`, `.sm\:-left-\[30px\]`, `.sm\:p-1`, `.sm\:py-3`, más utilidades de tabla `.min-w-\[110px\]`, `.min-w-\[130px\]`, `.min-w-\[160px\]`, `.min-w-\[720px\]`, `.max-w-\[240px\]` y `.max-w-\[280px\]` (`MISSING_CSSOM_BP_COUNT=0`, `MISSING_CSSOM_ARB_COUNT=0`).
- **Compuertas & Verificación (`M102`–`M105`):**
  - Suite `m102_vm_suite.mjs`: `34/34 PASS` (`0` fallos; cubre deduplicación notificaciones, color `'amber'`, RBAC `BODEGA`/`TECNICO`, `'UND'` y siglas RF/NOC/ONU).
  - Auditoría Chrome Headless CDP (`m103_wave14_cdp.mjs`): `4` capturas (`notificaciones_panel_1440x900.png`, `smarthub_timeline_desktop_1440x900.png`, `reportes_detalle_auditar_1440x900.png`, `notificaciones_mobile_390x844.png`) con `totalIssues=0` (`0` errores consola/HTTP/RPC).
  - Despliegue unificado a **`@102`** en los 3 Deployment IDs productivos GAS.

---

## [AUDITORÍA CONTINUA WAVE 13 M96–M100 - Nov 2026] - VERSIÓN 101 (@101): PARIDAD 100% CSSOM RESPONSIVE (`MISSING=0`), BADGES `CRÍTICA`/`ALTA`, SUITE `31/31` Y PANEL NOTIFICACIONES
- **Cierre Total CSSOM Responsive (`16 -> 0` Faltantes) & Badges Prioridad (`M96`):**
  - `CSS_Bundle.html:1323-1344`: agregadas las 16 reglas responsivas faltantes dentro de `@media (min-width: 640px)` (`.sm\:gap-3\.5`, `.sm\:h-11`, `.sm\:w-11`, `.sm\:w-9`, `.sm\:w-64`, `.sm\:min-h-0`, `.sm\:min-h-\[26px\]`, `.sm\:min-h-\[28px\]`, `.sm\:min-w-\[28px\]`, `.sm\:px-4\.5`, `.sm\:py-0\.5`, `.sm\:py-1\.5`, `.sm\:py-5`, `.sm\:space-y-5`, `.sm\:text-\[14px\]`, `.sm\:text-\[19px\]`), alcanzando **`MISSING_CSSOM_BP_COUNT=0`** en las 17 vistas HTML y restaurando botones compactos (`32px`) en desktop manteniendo `44px` táctil en móvil.
  - `UI_TicketCard.html:159-166`: normalización de prioridad insensible a mayúsculas/tildes (`CRITICA`/`Crítica` -> `CRÍTICA` rose, `ALTA` -> `ALTA` rose, `MEDIA` -> `MEDIA` ámbar).
  - `Views_Dashboard.html:261-289`: filtro local de prioridad normalizado sin tildes (`normSinTilde_`) para emparejar `'Crítica'` del selector con `'CRITICA'`.
- **Suite `31/31` (`M97`), Certificación Multi-Resolución (`M98`–`M99`) & Gatekeeper CSSOM (`M100`):**
  - `m97_vm_suite.mjs`: ampliada suite a **`31/31 PASS`** (`UNIT_TESTS_PASSED=31/31 FAILED=0`), añadiendo `reasignarTecnicoVehiculoFlota` + `desactivarVehiculoFlota` (con guarda duplicada), `marcarNovedadVisitaTicket` (`VISITA_NOVEDAD` `0 pts`), filtro de prioridad sin tilde y proyección DTO `BODEGA` redactando PII/GPS.
  - Chrome Headless CDP (`M98_CDP_ALL_PASSED=true`, `totalIssues=0`): verificados `copyH=32px` desktop vs `copyH=44px` móvil, filtro `'Crítica'`, badges `CRÍTICA`/`ALTA` en Mesa de Tickets y Programación, y apertura limpia del Centro de Notificaciones In-App (`notificaciones_panel_1440x900.png`). Inspeccionadas en 4 cuadrantes `mesa_tickets_desktop_1440x900.png`, `programacion_desktop_1440x900.png`, `notificaciones_panel_1440x900.png` y `mesa_tickets_mobile_390x844.png`.
  - Gatekeeper `m100_gatekeeper.mjs`: **`M100_GATEKEEPER_ALL_PASSED=true`** (`MISSING_CSSOM_BP_COUNT=0`, `SYNTAX_CHECK ok=54 err=0`, `ALL_SCRIPTS_COMBINED_OK=true count=45`) y despliegue productivo **`@101`** en los 3 Deployment IDs.

---

## [AUDITORÍA CONTINUA WAVE 12 M91–M95 - Nov 2026] - VERSIÓN 100 (@100): CERO HEX PURPLE/INDIGO RF, CASCADE `sm:max-w-none`, SIGLAS TÉCNICAS `RF` Y SUITE `28/28`
- **Erradicación Hex Purple/Indigo & Cards RF sin Truncamiento (`M91`):**
  - `Views_Frecuencias.html:393,395`: reemplazados colores heredados `#4338ca`/`#e0e7ff`/`#c7d2fe` (`UNII-2C`) y `#7e22ce`/`#f3e8ff`/`#e9d5ff` (`UNII-5`) en el SVG AirView 5 GHz por paleta corporativa OCA TICS (Navy/Slate `#0B132B` + Esmeralda `#047857`).
  - `Views_Frecuencias.html:218`: ajustado grid `#contenedorTarjetasFrecuenciasMovil` de 4 columnas a máximo 3 (`lg:grid-cols-3`) mostrando nombres completos de APs (`AP-SECTOR-NORTE`, `AP-SECTOR-SUR`, `PTP-ESCUELA-LINDA`) sin truncamiento.
  - `CSS_Bundle.html:437-442,1278-1281`: realineadas variables `--color-purple*` al Navy Corporativo `#0B132B` y agregadas reglas `@media (min-width: 640px)` para `.sm\:max-w-none` y `.sm\:max-w-\[320px\]` (eliminando el corte `"ALFER MAURICIO GO..."` en el encabezado desktop de Reportes).
  - `Index.html:219`: etiqueta lateral optimizada a `"Programación"` (`title="Programación & Agenda"`) eliminando colisión con badge numérico en `w-64`.
  - `FormKit_Core.js.html:1756-1768`: `sintetizarNombreActividadDB_` preserva siglas técnicas (`RF`, `FTTH`, `GPON`, `PTP`, `ONU`, `OLT`, `CPE`, `AP`, etc.) y conectores en minúscula (`"Instalación Enlace RF"`).
- **Suite `28/28` (`M92`), CDP Desktop (`M93`–`M94`) & Gatekeeper Mejorado (`M95`):**
  - `m92_vm_suite.mjs`: ampliada suite a **`28/28 PASS`** agregando `confirmarVisitaTicket`, `obtenerDeltaSync` (delta rápido sin cambios) y validación directa de `sintetizarNombreActividadDB_` + `corregirOrtografiaTecnica_`.
  - Chrome Headless CDP (`M93_CDP_ALL_PASSED=true`, `totalIssues=0`): inspeccionadas en 4 cuadrantes `reportes_detalle_auditar_1440x900.png`, `programacion_desktop_1440x900.png`, `frecuencias_rf_desktop_1440x900.png` y `mesa_tickets_desktop_1440x900.png`.
  - Agregada compuerta `OFFBRAND_HEX_COUNT=0` y despliegue productivo **`@100`** en los 3 Deployment IDs.

---

## [AUDITORÍA CONTINUA WAVE 11 M86–M90 - Nov 2026] - VERSIÓN 99 (@99): REGLAS CSSOM `md`/`max-md`/`lg`, UNIFICACIÓN TOASTS `mostrarToast_`, DOCS ALINEADAS Y SUITE `25/25`
- **CSSOM Responsivo & Fix `hidden md:*` (`M86`):**
  - `CSS_Bundle.html`: agregadas reglas `.md\:block{display:block}`, `.md\:hidden{display:none}` (`@media (min-width: 768px)`), `.lg\:block{display:block}`, `.lg\:flex{display:flex}` (`@media (min-width: 1024px)`) y `@media (max-width: 767px) { .max-md\:hidden, .max-md\:block, .max-md\:flex }` con `!important`.
  - Sustituidas las 6 ocurrencias reales de `hidden md:*` por `max-md:hidden ...` en `Views_Combustible.html:2248`, `Views_Frecuencias.html:31,160`, `Views_Programacion.html:58,64` y `Views_Reportes.html:1065` (restaurando la tabla de auditoría en desktop y las etiquetas `Bitácora en Vivo`, `Actualizar` y `Sync`).
- **Unificación Toast Reactivo & Ortografía Técnica SmartHub (`M86`):**
  - `App_Core.js.html:185-200,453-454`: `mostrarToast_(mensaje, tipo)` ampliado con parámetro opcional `tipo` para fallback `Swal` y alias `window.mostrarToast = mostrarToast_`; actualizados llamadores en `Views_Bodega.html:957-1015` y `UI_MiniMapa.html:294` a `mostrarToast_`.
  - `Views_SmartHub.html:30-56`: refinado `corregirOrtografiaTecnica_` con helper `aplicarCaso_` preservando MAYÚSCULAS (`ALINEACION` -> `ALINEACIÓN`), capitalización y minúsculas.
- **Suite Backend `25/25` (`M87`) & Certificación Visual Desktop/Móvil (`M88`–`M89`):**
  - Suite Node `vm` sobre los 9 `.gs` ampliada a **`25/25 PASS`** (`UNIT_TESTS_PASSED=25/25 FAILED=0`), añadiendo pruebas de rechazo en auditoría (`rechazarTicketJefe` `DOCUMENTAL` -> `REVISOR_SOPORTE` y `TERRENO` -> `PENDIENTE_REPROGRAMACION`), posposición (`posponerTicket` preventiva -> `EN_ESPERA` y visita parcial -> `POSPONER`), y paridad 1:1 `detalleLiquidacionTecnico` vs `reportePuntosTecnicos` (Regla #7).
  - Chrome Headless CDP (`M88_CDP_ALL_PASSED=true`, `totalIssues=0`, `consoleErrors=[]`, `uncaughtErrors=[]`, `httpErrors=[]`, `nativeAlerts=0`, `rpcErrors=[]`): verificados `TOAST_CHECK`, `DRILLDOWN_DESKTOP_CHECK` (`desktopWidth=916px`, `OR-1004` visible, `INT-1005` excluido), `PROG_DESKTOP_CHECK`, `RF_DESKTOP_CHECK`, y `DRILLDOWN_MOBILE_CHECK` (`390x844`, `scrollWidth=390`). Inspeccionadas en 4 cuadrantes `reportes_detalle_auditar_1440x900.png`, `programacion_desktop_1440x900.png`, `frecuencias_rf_desktop_1440x900.png` y `reportes_detalle_mobile_390x844.png`.
- **Alineación Documental & Despliegue `@99` (`M90`):**
  - Sincronizados `CHANGELOG.md`, `INFORME_EJECUTIVO_AUDITORIA_NOCTURNA.md`, `README.md` y `docs/PENDIENTES.md`; desplegada versión **`@99`** en los 3 Deployment IDs productivos.

---

## [AUDITORÍA CONTINUA WAVE 10 M81–M85 - Nov 2026] - VERSIÓN 98 (@98): AJUSTE EXACTO BOTTOM-NAV `390px`, NORMALIZACIÓN ORTOGRÁFICA TÉCNICA, PALETA CORPORATIVA NAVY, SUITE `20/20` Y CERTIFICACIÓN MÓVIL
- **Precisión Bottom-Nav Móvil `390px` & Resiliencia Visual (`M81`, `M83`–`M84`):**
  - `CSS_Bundle.html:1148-1149`: ajustado `.bottom-nav-item` a `flex: 1 0 20% !important; min-width: 66px !important;` (`5 * 66px = 330px` exactos junto a `.bottom-nav-menu-sticky` de `60px`), eliminando el recorte del 6º ítem (`frecLeft=330 === menuLeft=330`).
  - `CSS_Bundle.html:1339`: neutralizado el fallback de Tailwind `.bg-purple-600, .bg-purple-700` al Azul Marino Corporativo `#0B132B`, garantizando 0 intrusiones cromáticas fuera de marca.
  - `Index.html:274`: etiqueta en drawer lateral optimizada de `"Reporte Bonificaciones"` a `"Bonificaciones"`, eliminando el truncamiento con ellipsis (`"Reporte Bonificaci..."`) en pantallas móviles estrechas.
  - `Views_SmartHub.html:26-55`: implementada la función `corregirOrtografiaTecnica_` que normaliza en tiempo real términos frecuentes de telecomunicaciones (`Alineación`, `Señal`, `Conexión`, `Transmisión`, `Configuración`, `Calibración`, `Óptica`, etc.) en síntomas y causas de campo.
  - `Views_Combustible.html`, `Views_Frecuencias.html`, `Views_Programacion.html`, `Views_Reportes.html`: reemplazado `hidden md:...` por `max-md:hidden` para prevenir conflictos con `.hidden !important`.
  - Verificación de scripts combinados como documento HTML único (`ALL_SCRIPTS_COMBINED_OK count=54`) y certificación Chrome Headless CDP móvil `390x844` (`totalIssues=0`, `consoleErrors=[]`, `uncaughtErrors=[]`, `httpErrors=[]`, `nativeAlerts=0`). Inspeccionadas visualmente en 4 cuadrantes `flota_combustible_mobile_390x844.png`, `programacion_agenda_mobile_390x844.png`, `auditoria_cierres_mobile_390x844.png` y `mobile_sidebar_drawer_390x844.png` (`#mainSidebar` abierto `256px`).
- **Suite Backend `.gs` `20/20` (`M82`):**
  - Ampliada la suite Node `vm` sobre los 9 archivos `.gs` a **`20/20 PASS`** (`UNIT_TESTS_PASSED=20/20`): cubriendo `tableCachedO1_`, `obtenerHeadersHoja_`, `leerFilaPorIdO1_`, `updatePorIdO1_`, login con cédula para `TECNICO` y `BODEGA`, `listarTicketsPaginado`, `detalleTicket`, Regla #7 en liquidación (`0 pts` para tickets de clientes internos), `reportarFaltaMaterial` (`PENDIENTE_REPROGRAMACION`), `guardarFrecuenciaNodo`, `registrarTanqueadaFlota`, `maestroEntidades_`, `obtenerOpcionesSelect`, invalidación O(1), `audit_`, reprogramación post falta de material en `programarTicket`, matriz RBAC de 8 roles y control O(1) con `< 40` llamadas a `getValues()`.
- **Despliegue Producción GAS (`M85`):**
  - Ejecutadas puertas estáticas (`SYNTAX_CHECK ok=54 err=0`, `NON_CORE_GETVALUES_COUNT=0`, `ORT_HTML_COUNT=0`, `M60_OFFBRAND_COUNT=0`, `NATIVE_ALERT_COUNT=0`, `IMGUR_COUNT=0`) + commit atómico y despliegue **`@98`** en los 3 Deployment IDs productivos.

---

## [AUDITORÍA CONTINUA WAVE 9 M76–M80 - Nov 2026] - VERSIÓN 97 (@97): BANNER INLINE `#top-layer` EN `<dialog>` BODEGA, FIX MÓVIL SMARTHUB `390x844`, E2E REALES `18/18` Y RESPONSIVE CERTIFICATION
- **UX `#top-layer` `<dialog>` y Resiliencia Móvil `390x844` (`M76`):**
  - `Views_Bodega.html:227-230,903-904,951-961`: agregado `#modalFaltaErrorMsg` dentro de `<dialog id="modalFaltaMaterialBodega">` (oculto al abrir modal y activado inline en validación vacía sobre `#top-layer` junto a `mostrarToast`), resolviendo visibilidad sobre `showModal()`.
  - `Views_SmartHub.html:913`: agrupada la viñeta `•` con `max-sm:hidden` junto a `direccion_servicio` evitando separador huérfano tras zona en `390x844`.
- **Suite `18/18` con Mutaciones E2E (`M77`) & Certificación E2E + Móvil (`M78`–`M79`):**
  - Ampliada suite Node `vm` cargando los 9 `.gs` a **`18/18 PASS`** (`UNIT_TESTS_PASSED=18/18`): agregadas `reportarFaltaMaterial` (rol `BODEGA` -> `PENDIENTE_REPROGRAMACION` + auditoría), `guardarFrecuenciaNodo` (`AP-TEST-M77` en `TORRE PRINCIPAL`) y `registrarTanqueadaFlota` (`VEH-01` en `Control_Combustible`).
  - Chrome Headless CDP (`M78_CDP_ALL_PASSED=true`): `totalIssues=0`, `consoleErrors=[]`, `uncaughtErrors=[]`, `httpErrors=[]`, `nativeAlerts=0`, `rpcErrors=[]`. Verificadas visualmente las 4 capturas (`bodega_modal_falta_inline_err_1440x900.png` con banner inline y mutación E2E `TK-1001` confirmada, `smarthub_rol_tecnico_390x844.png` con banner `[FALTA DE MATERIAL BODEGA]` y `bulletDisplayAt390=none`, `flota_combustible_mobile_390x844.png`, `bodega_rol_mobile_390x844.png`).
- **Despliegue Producción GAS (`M80`):**
  - Verificadas puertas estáticas (`SYNTAX_CHECK ok=54 err=0`, `18/18` tests, `0` `getValues()` no-Core, `0` `alert()`, `0` Imgur) y desplegada versión **`@97`** en los 3 Deployment IDs productivos.

---

## [AUDITORÍA CONTINUA WAVE 8 M71–M75 - Nov 2026] - VERSIÓN 96 (@96): CACHÉ O(1) UNIFICADO EN `Tickets_Service`/`Seguridad_Sesion`, `0` `alert()` NATIVOS, `0` IMGUR Y CERTIFICACIÓN INTERACTIVA M74
- **Consistencia Caché O(1), Limpieza & Cero URLs Externas (`M71`):**
  - `Core.gs:129-131`: `asegurarFaviconUrl_()` retorna `''` eliminando la última referencia externa a Imgur (`IMGUR_COUNT=0`).
  - `Catalogos_Admin.gs:942,1145`: eliminada variable muerta `nombreCol_` en `maestroEntidades_`; `invalidarCacheEntidad_` ahora invoca `limpiarMemRowsCache_(entidad, false, true)` e `invalidarIndiceO1_(entidad)`.
  - `Tickets_Service.gs:232,368,606,1216`: eliminada variable muerta `nombreCol_` en `detalleTicket`; `listarTicketsPaginado` reutiliza `todosTickets = tableCachedO1_('Tickets', 120)` en `resumenTickets_` evitando doble lectura; `editarTicketAdmin` usa `tableCachedO1_(nombreHoja, 300)`.
  - `Seguridad_Sesion.gs:319,345,377,631`: `iniciarSesionUsuario` lee `Tecnicos` mediante `tableCachedO1_('Tecnicos', 300)` y `auditoria` lee `Registro_Cambios` vía `tableCachedO1_('Registro_Cambios', 120)`.
- **UX No Bloqueante (`M72`), Suite `15/15` (`M73`) & Certificación Interactiva (`M74`):**
  - `Views_Bodega.html:944-1001` y `UI_MiniMapa.html:293-295`: reemplazados los `alert()` nativos por `mostrarToast(...)` (`NATIVE_ALERT_COUNT=0`).
  - Suite unitaria Node `vm` ampliada a **`15/15 PASS`** (`UNIT_TESTS_PASSED=15/15`), cubriendo 0 lecturas `getValues()` extra en `listarTicketsPaginado` e `iniciarSesionUsuario` e invalidación O(1) en `auditoria()`.
  - Chrome Headless CDP (`M74_CDP_ALL_PASSED=true`): `totalIssues=0`, `consoleErrors=[]`, `uncaughtErrors=[]`, `httpErrors=[]`, `nativeAlerts=0`, verificando visualmente `admin_escuelas_starlink_1440x900.png`, `flota_modal_tanqueo_1440x900.png`, `frecuencias_nuevo_enlace_1440x900.png` y `bodega_por_ticket_modal_falta_1440x900.png`.
- **Despliegue Producción GAS (`M75`):**
  - Verificadas puertas estáticas (`SYNTAX_CHECK ok=54 err=0`, `NON_CORE_GETVALUES_COUNT=0`, `ORT_HTML_COUNT=0`, `M60_OFFBRAND_COUNT=0`, `NATIVE_ALERT_COUNT=0`, `IMGUR_COUNT=0`) y desplegada versión **`@96`** en los 3 Deployment IDs productivos.

---

## [AUDITORÍA CONTINUA WAVE 6–7 M63–M70 - Nov 2026] - VERSIÓN 95 (@95): `tableCachedO1_` EN CATÁLOGOS (`0` `getValues()` NO-CORE), FIX FAVICON `403`, CERTIFICACIÓN VISUAL & BENCHMARK 1,200 TICKETS
- **Optimización Backend `.gs` & Caché O(1) (`M67`):**
  - Refactorizado `Catalogos_Admin.gs` (`maestroEntidades_` -> `leerHoja` y `obtenerOpcionesSelect`) para leer mediante `tableCachedO1_(..., 300)` preservando el guard `'Columna no encontrada: ' + campo`. Verificado **`NON_CORE_GETVALUES_COUNT=0`** fuera de `Core.gs` y **`12/12 PASS`** en suite Node `vm`.
- **Integridad Visual, Cero Errores HTTP 403 & Benchmark `TeleOpsStore` (`M67`–`M69`):**
  - `Views_Dashboard.html:663`: corregida ortografía `<code>Auditoria</code>` -> `<code>Auditoría</code>` (`ORT_HTML_COUNT=0`).
  - `Index.html` y `Brand_Assets.html`: eliminadas referencias externas `https://i.imgur.com/IErwNi5.png` / `FGIYf89.png` que generaban HTTP `403 Forbidden`, unificando favicons Base64/SVG inline (`httpErrors=[]`).
  - Certificación en Chrome Headless CDP (`M68`, `M68_M69_CDP_ALL_PASSED=true`): `totalIssues=0`, `consoleErrors=[]`, `uncaughtErrors=[]`, `rpcErrors={}` y cierre limpio de `#modalNuevaOrdenStitch` via `#stBtnCerrarX` (`OVERLAY_COUNT_AFTER_CLOSE=0`). Verificadas visualmente las 6 capturas en `capturas/nocturno_final/`: `modal_nuevo_ticket_1440x900.png` (píldoras de actividad renderizadas), `flota_combustible_1440x900.png`, `admin_catalogos_1440x900.png`, `reportes_bonificaciones_1440x900.png` (Regla #7: `ALFER MAURICIO GONZALEZ B` = `+1 pts` / `1` cerrado excluyendo `#OR-0002` `0 pts`), `bodega_rol_ofuscado_1440x900.png` (rol `BODEGA`, `2 UND` / `+ 120 MTS`, sin fuga de teléfono) y `smarthub_rol_tecnico_390x844.png` (rol `TECNICO` móvil `390x844`, `scrollWidth=390`).
  - `M69` Benchmark (`1,202` tickets en `window.TeleOpsStore`): `upsertMs=0.6 ms`, `getO1Ms=0 ms` (`< 1 ms`), `query1200Ms=0.1 ms` (`< 15 ms`, `200` coincidencias).
- **Despliegue Producción GAS (`M70`):**
  - Verificadas puertas estáticas (`SYNTAX_CHECK ok=54 err=0`, `NON_CORE_GETVALUES_COUNT=0`, `ORT_HTML_COUNT=0`, `12/12` pruebas unitarias `vm`) y desplegada versión **`@95`** en los 3 Deployment IDs productivos.

---

## [AUDITORÍA CONTINUA WAVE 5 M57–M62 - Nov 2026] - VERSIÓN 94 (@94): UNIFICACIÓN CROMÁTICA CORPORATIVA OCA TICS, REGLA #7 SMARTHUB Y CERTIFICACIÓN CDP 8 ROLES
- **Rendimiento O(1) & Integridad Backend `.gs` (`M57`):**
  - Reemplazado escaneo lineal en `Tickets_Service.gs` (`detalleTicket`) sobre `Asignaciones` por `tableCachedO1_('Asignaciones', 120)` + `obtenerHeadersHoja_()` en `Core.gs:actualizarBaseDeDatos`. Validado `10/10` en suite Node `vm` (`M60_UNIT_ALL_PASSED count=10`).
- **Unificación Cromática Corporativa, Regla #7 & Certificación Multi-Rol (`M58`–`M62`):**
  - `M58`: Eliminados tokens fuera de paleta (`purple`/`indigo`/`blue-600`) en `Views_SmartHub.html`; `#smarthub-tecnico-asignado` actualizado a `line-clamp-2 break-words` para nombres largos sin truncamiento, header neutral `0 pts` para órdenes sin puntaje, CTA `Aprobar Cierre` en verde corporativo `bg-emerald-700`, y tarjeta `Resumen Operativo & Regla #7` con badge de segmento `shrink-0 whitespace-nowrap`.
  - `M59`–`M60`: Unificada paleta corporativa OCA TICS (`brand`, `amber`, `emerald`, `sky`, `#0B132B`) en `UI_TicketCard.html`, `Views_Auditoria.html`, `App_Core.js.html`, `FormKit_Core.js.html`, `Index.html`, `UI_CentroNotificaciones.html`, `UI_MiniMapa.html`, `Views_Admin.html`, `Views_Auth_Perfiles.html`, `Views_Combustible.html`, `Views_Dashboard.html`, `Views_Frecuencias.html`, `Views_Programacion.html` y `Views_Reportes.html` (`M60_OFFBRAND_COUNT=0`, `BTN_BLUE600_COUNT=0`, `SYNTAX_CHECK ok=54 err=0`).
  - `M61`–`M62`: Certificación integral en Edge Headless CDP sobre `#OR-0002` (`1440x900` y `390x844`), 9 vistas y 8 roles (`ADMIN`, `JEFE_SOPORTE`, `JEFE_NOC`, `PROGRAMACION`, `SOPORTE`, `NOC`, `TECNICO`, `BODEGA`) con `totalIssues=0`, `rpcErrors=0`, `consoleErrors=0`, `uncaughtErrors=0` y verificación visual de `smarthub_modal_1440x900.png` / `smarthub_modal_390x844.png`. Desplegada versión **`@94`** en los 3 Deployment IDs productivos.

---

## [AUDITORÍA CONTINUA WAVE 4 M51–M56 - Nov 2026] - TOLERANCIA GPS EN `TicketCard`, TOAST GLOBAL, API REAL SMARTHUB, PRIORIDAD EN LOTE Y SANDBOX PUSH
- **Robustez UI/UX y Persistencia End-to-End en `teleops-vue` (`M51`–`M55`):**
  - `M51`: Implementado `coordsSeguro` en `TicketCard.vue` soportando coordenadas `{ lat, lng }` y `[lat, lng]` + despacho de toast global no bloqueante `#teleops-toast` (`z-[9950]`) en `App.vue`.
  - `M52`: Conectado `SmartHubModal.vue` a `api.enviarAAuditar`, `api.cerrarTicket` y `TeleOpsStore`, sincronizando `@actualizar`/`@actualizado` en `SmartHubView.vue`.
  - `M53`: Incorporado `POST /api/tickets/prioridad-lote` en Express + SQLite (`server/index.ts`) y `actualizarPrioridadLote` en `ApiClient.ts`, `LocalApiAdapter.ts`, `GasApiAdapter.ts`, `scripts/prepare-gas.ts` (`32` rutas GAS) y `MesaTicketsView.vue`; eliminados todos los `alert()` bloqueantes en `SmartHubModal.vue`, `MesaTicketsView.vue`, `BodegaView.vue` y `ModalAsignar.vue` (`M54_ALERT_COUNT=0`).
  - `M54`–`M55`: Verificados `tsc --noEmit` (exit `0`), `vite build` (`6.35s`), `build:gas` (`659.96 kB`), despliegue exitoso `clasp.cmd push --force` (3 archivos) al Sandbox GAS (`1ApC-fnN4QJZ8NESP6xLl5_GsdpgczCaEl8SClOaWIJ9k0YAcgiWikfTB`), validación de **32 rutas** en `dist-gas/Code.gs`, E2E de `/api/tickets/prioridad-lote` (`200 OK` + validación `400`) y Edge Headless CDP con `{lat,lng}` y `[lat,lng]` (`1440/1440`, `390/390`, `uncaught=0`, `consoleErrors=0`, `0` requests a `localhost:3001`).

---

## [AUDITORÍA CONTINUA WAVE 3 M45–M50 - Nov 2026] - ISOMORFISMO COMPLETO `teleops-vue`, ROUTER `Code.gs` (31 RUTAS) Y REGRESIÓN 9 VISTAS `PRINCIPAL/`
- **Isomorfismo E2E y Router GAS en `teleops-vue` (`M45`–`M47`):**
  - `M45`: Incorporados `getBodegaDespachos`, `reportarFaltaMaterialBodega` y `getBonificaciones` en `ApiClient.ts`, `LocalApiAdapter.ts` y `GasApiAdapter.ts`; eliminadas todas las llamadas `fetch('http://localhost:3001/...')` directas en `FrecuenciasView.vue`, `Header.vue`, `Sidebar.vue`, `BodegaView.vue` y `BonificacionesView.vue` (`M45_VUE_FETCH_COUNT=0`, `M45_STORE_VUE_COUNT=11`, `tsc --noEmit` exit `0`, `vite build` y `build:gas` exit `0`).
  - `M46`: Expandido `scripts/prepare-gas.ts` generando `dist-gas/Code.gs` con **31 rutas** de negocio (`tickets`, `bodega`, `frecuencias`, `flota`, `catalogos`, `reportes`), validadas con `vm.Script` (`M46_CODEGS_ROUTER_OK routes=31 size=7045`).
  - `M47`: Certificación multi-vista en Edge Headless CDP sobre `teleops-vue/dist-gas/Index.html` en los 9 módulos (`Mesa de Tickets`, `Programación & Agenda`, `SmartHub Cuadrillas`, `Auditoría & Cierres`, `Despachos Bodega`, `Flota & Combustible`, `Catálogos & CRUDs`, `Reporte Bonificaciones`, `Frecuencias RF`): `1440/1440` Desktop, `390/390` Mobile, **`0` intentos a `localhost:3001`**, `0` excepciones y `0` errores de consola.
- **Ampliación Suite Backend `.gs` & Regresión Integral `PRINCIPAL/` (`M48`–`M50`):**
  - `M48`: Suite automatizada Node `vm` ampliada a **10 pruebas** sobre los 9 `.gs` (`M48_ALL_PASSED count=10`): agregadas detección de colisiones de agenda en `Programacion.gs`, conteo `UND` vs `MTS` y `reportarFaltaMaterial` en `Modulo_Bodega.gs`, y ciclo completo `crearTicket -> programarTicket -> marcarComoAuditar -> cerrarTicket` con Regla #7.
  - `M49`: Regresión visual y de consola en Edge Headless CDP sobre el ensamblado completo de `SistemaGestionTickets PRINCIPAL/Index.html` (17 includes) recorriendo las 9 vistas en `1440x900` (`tickets:1434/1440`, resto `1440/1440`) y `390x844` (`390/390`) con `UNCAUGHT_COUNT=0` y `CONSOLE_ERR_COUNT=0`.
  - `M50`: Limpieza de ruido whitespace en `Index.html`/`UI_TicketCard.html` (`SAME_NON_WS=true`) y sincronización documental Wave 3.

---

## [AUDITORÍA CONTINUA WAVE 2 M29–M44 - Nov 2026] - VERSIÓN 93 (@93): `obtenerHeadersHoja_` O(1), POD `UND`/`MTS`, SUITE `.gs` 7/7 Y PARIDAD FULL-STACK `teleops-vue`
- **Cierre Producción `SistemaGestionTickets PRINCIPAL/` (`v93` · `@93`):**
  - `M32`–`M33` (`a3a2c9c`, `6650635`): Auditoría interactiva en Edge Headless CDP (`0` errores) + indexación O(1) histórica (`_Historico`) y caché de cabeceras `obtenerHeadersHoja_()` en `Core.gs`.
  - `M38` (`45a2303`): Actualizado `renderizarPorTecnicoBodega_` en `Views_Bodega.html` para desglosar cantidades por técnico en `${totalUnd} UND` + condicional `+ ${totalMts} MTS`, validado visualmente en `capturas/nocturno_final/bodega_kpis_modal_falta_1440x900.png` (`0` errores de consola).
  - `M39` (`645ad4b`): Erradicadas lecturas directas de fila 1 (`getRange(1, 1, 1, ...)`) en `Catalogos_Admin.gs`, `Modulo_Combustible.gs`, `Modulo_Frecuencias.gs` y `Seguridad_Sesion.gs`, reemplazadas por `obtenerHeadersHoja_()` con purga en `limpiarMemRowsCache_`. Desplegado en Google Apps Script (`28` archivos) creando versión **`@93`** en los 3 Deployment IDs productivos.
  - `M42` (Suite Backend Node `vm`): Ejecutadas 7 pruebas automatizadas sobre los 9 `.gs` (`M42_ALL_PASSED count=7`): índice O(1) `Core.gs`, proyección DTO y privacidad `TECNICO`/`BODEGA`, autorización `PROGRAMACION` en `rechazarTicketJefe` y `Modulo_Combustible.gs`, Regla #7 en `calcularPuntosTipologia_`, `reportePuntosTecnicos` y `detalleLiquidacionTecnico`, colisiones RF vs `INACTIVO` en `Modulo_Frecuencias.gs`, y normalización `UND`/`MTS`/`KIT` + `EL CARMEN DE CHUCURI` en `Catalogos_Admin.gs`.
- **Paridad Full-Stack `SistemaGestionTickets ENTORNO PRUEBAS/teleops-vue/` (`M29`–`M31`, `M34`–`M37`, `M40`–`M41`, `M43`):**
  - `M29`–`M31`, `M34`–`M36`: Tipos Vite (`src/env.d.ts`), endpoint `/api/bodega/despachos` (`totalEquiposUnd` vs `totalMetrosCable`), `/api/bonificaciones` (Regla #7), `BonificacionesView.vue`, matriz RBAC estricta 8 roles en `auth.ts`/`navigation.ts`, badges vivos en `Sidebar.vue`, Centro Operativo en `Header.vue` y migración `hidden sm:` -> `max-sm:hidden` (`0` restantes).
  - `M37`, `M40`–`M41`: `TeleOpsStore` multi-dominio SWR integrado en **8 vistas `.vue`** (`MesaTicketsView`, `ProgramacionView`, `AuditoriaView`, `BodegaView`, `SmartHubView`, `FrecuenciasView`, `FlotaView`, `CatalogosView`), endpoints `/api/tickets/:id/{cerrar,rechazar,auditar}` y normalización defensiva de respuestas GAS en `GasApiAdapter.ts`.
  - `M43` (Verificación E2E + Edge CDP): `tsc --noEmit` (exit 0), `vite build`, `npm.cmd run build:gas` (`dist-gas/Index.html` `655.60 kB`), pruebas HTTP live contra Express + SQLite (`/api/tickets` `14`, despachos Bodega `+2 UND` / `+75 MTS`, transición `/rechazar` -> `/cerrar`, `/api/bonificaciones` excluyendo `INTERNO` Regla #7) y Edge Headless CDP sobre `dist-gas/Index.html` (`1440/1440` Desktop, `390/390` Mobile, `getO1Ms=0 ms`, `query200Ms=0 ms`, `upsert200Ms=0.4 ms`, `uncaught=0`, `consoleErrors=0`).

---

## [AUDITORÍA NOCTURNA M01–M28 - Nov 2026] - VERSIÓN 91: CERO ESCANEOS O(N), SWR MULTI-DOMINIO (<1ms), `max-sm:hidden` Y PARIDAD `teleops-vue`
- **Backend O(1) & Limpieza de Runtime (`M01`–`M10` · `8635a8c`..`b7452a5`):**
  - `M01` (`8635a8c`): Archivado `Migraciones.gs` fuera de raíz en `tools/migraciones/Migraciones_Historicas.gs` (excluido por `.claspignore`), dejando **9 archivos `.gs`** de runtime en Apps Script con stubs O(1) compatibles al final de `Core.gs`.
  - `M02` (`757e192`): Erradicado `getDataRange().getValues()` en `Core.gs` (`rows_` con `getRange(1, 1, lr, lc)`), implementado `tableCachedO1_(n, ttlSegundos)` en RAM + `CacheService` por fragmentos (88KB) e invalidación en `limpiarMemRowsCache_`.
  - `M03`–`M10` (`bd8055e`..`b7452a5`): Auditoría línea por línea de `Seguridad_Sesion.gs`, `Tickets_Service.gs`, `Programacion.gs`, `Catalogos_Admin.gs`, `Modulo_Bodega.gs`, `Modulo_Combustible.gs`, `Modulo_Frecuencias.gs` y `Notificaciones.gs`, reemplazando todas las llamadas lineales `readTable_(` / `getDataRange(` (**0 restantes en `*.gs`**) por `leerFilaPorIdO1_`, `tableCachedO1_`, `id_()`, detección de colisiones de agenda y `cargarContextoMutacionFlota_(hojasSucias)` granular por hoja modificada.
- **UI Base Estática & `TeleOpsStore` Multi-Dominio (`M11`–`M13` · `4cd79e8`..`02459fd`):**
  - `M11`–`M12` (`4cd79e8`, `9264e37`): Blindaje de `Index.html` y `CSS_Bundle.html` con `max-sm:hidden`/`block`/`flex`/`grid`/`w-full`, `min-h-[44px] min-w-[44px]`, `overflow-x: hidden !important`, tokens corporativos `#0B132B` / `#FF5E14` / `#00A8E8` / `#F4F6F9` y corrección `.bottom-nav-item.hidden`.
  - `M13` (`02459fd`): Expansión de `window.TeleOpsStore` en `App_Core.js.html` con soporte de dominios SWR (`domains` Map + `localStorage` `teleops_store_domains_v1`), catálogos (`getCatalog`/`setCatalog`) y `optimisticMutate` con rollback seguro e hidratación automática en `api()`.
- **Integración SWR, Optimistic UI y `max-sm:hidden` en los 18 `.html` (`M14`–`M26` & `M28` · `4fe7b74`..`9ecacff`):**
  - `M14`–`M26`: Conectados `FormKit_Core.js.html`, `UI_TicketCard.html`, `UI_MiniMapa.html`, `UI_CentroNotificaciones.html`, `Views_Auth_Perfiles.html`, `Views_Dashboard.html`, `Views_Programacion.html`, `Views_SmartHub.html`, `Views_Auditoria.html`, `Views_Bodega.html`, `Views_Combustible.html`, `Views_Frecuencias.html`, `Views_Admin.html` y `Views_Reportes.html` (**15 archivos `.html`** referenciando `TeleOpsStore`, **0** ocurrencias `hidden sm:` en `*.html`), más ajuste táctil `gap-1` en KPI móvil (`9ecacff`).
- **Paridad `teleops-vue` (`M27`), Gatekeeper, Edge CDP y Despliegue (`@91`):**
  - Homologación en `SistemaGestionTickets ENTORNO PRUEBAS/teleops-vue/` (`BodegaView.vue`, `ModalNuevoTicket.vue`, `fieldOpsCatalogs.ts`: unidades `UND`, zona `EL CARMEN DE CHUCURI`, build `vite build` limpio en 5.74s).
  - Desplegado en Google Apps Script (`28` archivos) creando versión **`@91`** en los 3 Deployment IDs productivos.

---

## [TANDA NOCTURNA 185 - Nov 2026] - VERSIÓN 90: CONSOLIDACIÓN (62 -> 28 MÓDULOS), MOTOR REACTIVO <1MS, MOBILE FIRST Y BLINDAJE RBAC
- **Tanda 1 — Higiene y Consolidación Arquitectónica (`b91804f`):**
  - Limpieza de `scratch/__pycache__/`, actualización de `.claspignore` y `.gitignore`, y consolidación de 62 archivos fragmentados en **28 módulos cohesivos** (10 `.gs` + 18 `.html`, con **17 `<?!= include(...) ?>`** en `Index.html`), eliminando la restricción artificial de 800 líneas.
- **Tanda 2 — Motor Reactivo `window.TeleOpsStore` & Indexación O(1) (`615c1a0`):**
  - En `Core.gs` + `Tickets_Service.gs` + `Programacion.gs` + `Modulo_Bodega.gs`: implementados `obtenerIndiceFilasO1_`, `leerFilaPorIdO1_`, `updatePorIdO1_`, `invalidarVersionEstado_()`, `obtenerBootstrapInicial`, `obtenerDeltaSync(clientVersion)` y liberación micro-atómica de `conLock_()` moviendo notificaciones fuera del bloqueo.
  - En `App_Core.js.html` + `Views_Dashboard.html` + `Views_Auditoria.html`: implementados `window.TeleOpsPerf` y `window.TeleOpsStore` (RAM `Map` O(1), hidratación `localStorage` SWR y `optimisticMutate` con rollback en Auditoría y filtros locales en Mesa de Tickets). Benchmarks reales medidos en Node (`performance.now()`): `queryFilter200Ms = 0.114 ms`, `getO1Ms = 0.0291 ms`, `upsert200Ms = 0.662 ms`.
- **Tanda 3 — Pulido Mobile First, 0 Scrollbars y Correcciones SmartHub (`2750655`, `4d48f15`):**
  - En `CSS_Bundle.html`: `overflow-x: hidden !important`, `.max-sm:hidden`, `.scrollbar-thin`, `.bg-purple-700`, `.ring-purple-100`, `.tabular-nums`.
  - En `App_Core.js.html`: actualización de `sanearHoraUI_` para convertir rangos 12h AM/PM a formato estricto 24h (`HH:mm`).
  - En `Views_SmartHub.html`, `UI_TicketCard.html`, `Tickets_Service.gs`, `Views_Auditoria.html` y `Views_Dashboard.html`: stepper `Auditar` en púrpura canónico `bg-purple-700`, normalización estricta `tipo_ticket: 'ESCUELA'` para sedes educativas, paridad de conteo entre pestaña y botón de bitácora, firma `formatearDescripcionFallaHtml_(texto, ticketObj)` evitando `ReferenceError: ticket is not defined` en estado `Auditar`/`Cerrado`, áreas táctiles móviles mejoradas y eliminación de `obtenerBadgeEstadoTicket_` duplicada.
- **Tanda 4 — Auditoría y Blindaje RBAC 8 Roles (`97ea02a`):**
  - `sanitizarTicketPorRol_` / `proyectarTicketsPorRol_` reforzado en `Tickets_Service.gs` y `Modulo_Bodega.gs`: `BODEGA` incluye tickets `RETIRO`, conserva `tipo_entidad` y mantiene ofuscados teléfonos, GPS y `direccion_servicio` (`Reservado (Logística Bodega)`), evitando fallback de `municipio` a `direccion_servicio`.
- **Tanda 5 — Homologación de Catálogos, Regla #7 y RF (`5a7d88d`):**
  - Homologación automática en `Catalogos_Admin.gs:guardarEntidadAdmin` de unidades (`UND`/`MTS`/`KIT`) y zonas (`EL CARMEN DE CHUCURI`). Purga de índice O(1) y `version_estado` en `Modulo_Frecuencias.gs:eliminarRadioAP`.
- **Despliegue Producción (`v90`):** Sincronizado mediante `clasp.cmd push --force` (29 archivos) y actualizado en los 3 IDs de despliegue productivo.

---

## [TANDA 184 - Nov 2026] - VERSIÓN 81: REPOBLACIÓN DE BASE DE DATOS DESDE FRECUENCIA OCATICS.XLSX
- **Extracción Integral y Homologación de 209 Radioenlaces:**
  - Procesamiento automatizado de 19 hojas de `tools/FRECUENCIA OCATICS.xlsx` homologadas a torres oficiales en `Infraestructura`.
  - Rescate de modelos de radios en `TORRE ANDES` (`ROCKET PRISMA 5AC`, `POWERBEAM 5 AC`, etc.).
  - Esquema estricto de 12 columnas canónicas sin columna obsoleta `azimut`.
  - Implementación de script masivo atómico `poblarHojaFrecuenciasDesdeExcelOriginal()` en `Migraciones_PoblacionFrecuencias.gs` con `conLock_()` y purga de cachés.

---

## [TANDA 183 - Nov 2026] - VERSIÓN 80: REEMPLAZO DE DESACTIVAR AP POR ELIMINAR AP DEFINITIVO
- **Sustitución de Desactivar por Eliminar AP:**
  - Se eliminó el botón de apagar/desactivar radio (`bolt`/`power_settings_new`) en las tarjetas de radioenlaces y se incorporó el botón de **Eliminar Radio AP** (`delete`) con confirmación segura SweetAlert2.
  - En el formulario modal de AP, se eliminó el selector confuso de "Estado Operativo" y se añadió el botón rojo **Eliminar AP** al editar un enlace existente.
  - Implementado endpoint transaccional `eliminarRadioAP(frecuenciaId)` en `Modulo_Frecuencias.gs` con bloqueo atómico `conLock_()`, remoción física de fila (`deleteRow`) y purga de cachés de servidor.
  - Registrado `eliminarRadioAP` en `API_PUBLICA_` de `Core.gs`.

---

## [TANDA 182 - Nov 2026] - VERSIÓN 79: SANEAMIENTO ESQUEMA RF — ELIMINACIÓN DE AZIMUT Y PRESERVACIÓN DE REFERENCIA
- **Deprecación y Eliminación de Columna Obsoleta `azimut`:**
  - Auditoría demostró que `azimut` estaba 99.6% vacía (225/226 registros sin datos) y no tenía campo en formulario modal ni era utilizada por el motor de colisiones espectrales.
  - Actualizado `HEADERS.Frecuencias_Nodos` en `Core.gs` reduciendo el esquema a 12 columnas canónicas.
  - Actualizado `Modulo_Frecuencias.gs` (`guardarFrecuenciaNodo`) eliminando el campo posicional de inserción/actualización.
  - Implementado saneamiento automático e idempotente en `asegurarHojaFrecuencias_` y migración manual `migrarEliminarColumnaAzimutFrecuencias()` en `Migraciones_Schema.gs` para eliminar la columna en la hoja viva sin desfases de índices.
- **Preservación Canónica de `referencia_equipo`:**
  - Mantenida intacta la columna `referencia_equipo` en `Core.gs`, `Consultas_Catalogos.gs`, `Modulo_Frecuencias.gs`, `Views_Frecuencias_Logica.js.html` y `Views_Frecuencias_Nodos.html` para trazabilidad de hardware de radios (MikroTik, Ubiquiti, etc.).

---

## [TANDA 175 - Nov 2026] - VERSIÓN 62 EN PRODUCCIÓN OPERATIVA
- **Despliegue Operativo Global (v62):**
  - Desplegado a la versión operativa `v62` en Google Apps Script (`AKfycby_X4bT2HQ1S3m6lN8Bu98tHiU7kMUgQd6Vr5i3nBBEvHX-bLPd5I7ubFpFq604Abl_BA` y `AKfycbwLVpwozFEdg9TI9lj7yHtzc2K3gJluSFOGApryHwxrmmoAFeYI0l7tDSXUc0DqyKRyVw`).
  - La URL de producción (`/exec`) ahora incluye de inmediato todas las mejoras de la auditoría integral y fases 1 a 6.
- **Rediseño Stitch de Analítica de Flota & Combustible:**
  - Panel modal ejecutivo con 3 pestañas: Rendimiento por Vehículo (Km/Galón), Consumo vs Recorrido, y Desglose por Tipo de Vehículo (Motos vs Camionetas).
  - Clarificación en KPIs maestros: odómetros individuales (`63.980 Km`, `50.217 Km`) diferenciados de `Recorrido Total Mes` (`1.314 Km`).
- **Rediseño Stitch de Podio de Bonificaciones:**
  - Podio Boutique Top 3 con tarjetas estilizadas Oro (1°), Plata (2°) y Bronce (3°), avatares, métricas y botón `Auditar ↗`.
  - Inclusión de la plantilla completa de cuadrillas (15 técnicos activos) en `Admin.gs`, con estado elegante `"Sin cierres"` y `0 pts` para técnicos sin actividad en el período.
  - Segmented controls de alternancia rápida: `Plantilla Completa (15)` vs `Con Bonificación (5)`.

---

## [TANDA 172 - Nov 2026] - AUDITORÍA INTEGRAL, REFACTORIZACIÓN EN 5 PASOS Y ULTRA-FLUIDEZ CERO JANK
- **Paso 1: Blindaje Crítico de Seguridad (P0)**
  - Reemplazo de `eval()` dinámico en `ejecutarApi` por whitelist estricta `API_PUBLICA_` y token HMAC mandatorio.
  - Eliminación de contraseñas hardcodeadas (`admin2026`, `prueba`), autorregistros silenciosos y fallback en texto plano.
  - Retiro del botón de bypass administrativo público en `Views_Auth_Perfiles.html`.
  - Aislamiento de endpoints administrativos y catálogos con `permitir_(['ADMIN'])`, `conLock_()` y `CAMPOS_SELECT_PERMITIDOS_`.
- **Paso 2: Corrección de Bugs Críticos (P1) y Fugas RBAC**
  - Corrección de `ReferenceError: values is not defined` en `Views_Admin_CRUD.html` para Materiales.
  - Corrección de template literals rotos `\${opcionesPrioridad}` en `Views_Dashboard_Filtros.html`.
  - Mitigación de fugas de datos en Bodega: ofuscación de direcciones de servicio, teléfonos y coordenadas GPS en DTOs.
  - Preservación de evidencias históricas en Drive sin enviar a la papelera archivos anteriores.
  - Generación de IDs atómicos (`id_()`) en `Modulo_Frecuencias.gs` eliminando colisiones `FRQ-NaN`.
- **Paso 3: Integridad de Base de Datos y Sincronización en Cascada**
  - Desacoplamiento de columnas no canónicas en `Tickets`: la edición de tickets sincroniza directamente las tablas maestras (`Clientes`, `Escuelas`, `Infraestructura`) e invalida caché.
  - Normalización de prefijo canónico `CLI-` en `registrarNuevoCliente`.
  - Propagación en cascada de renombramiento de nodos desde `Infraestructura.nombre` hacia `Clientes.nodo`, `Escuelas.nodo` y `Frecuencias_Nodos.nodo_nombre`.
- **Paso 4: Fluidez Extrema "Cero-Jank" y Caché Inteligente**
  - Reemplazo de invalidación indiscriminada de caché por mapeo granular por dominio de mutación (`prog_`, `tk_mesa_`, `flota_`).
  - Utilización de `structuredClone` nativo con fallback seguro.
  - Implementación de `debounce()` (200ms) en barras de búsqueda de Programación, Bodega y Flota/Combustible.
  - Persistencia de modo de vista de tarjetas en `localStorage` (`teleops_dashboard_view_mode`).
- **Paso 5: Modularización Estricta (<800L), Offline Aislado y Validación Final**
  - Desacoplamiento de sparklines SVG a `Views_Dashboard_Sparklines.html` (171 líneas), reduciendo `Views_Dashboard_Filtros.html` de 794 a 630 líneas.
  - Desacoplamiento de exportación y modales a `Views_Combustible_Export.html` (62 líneas), reduciendo `Views_Combustible_Logica.js.html` de 792 a 736 líneas.
  - Reducción de `App.js.html` a 795 líneas. CERO archivos >= 800 líneas en todo el proyecto.
  - Aislamiento estricto de caché offline por usuario en `App_OfflineManager.html`.
  - Verificación transversal en Google Chrome CDP con 0 errores JavaScript de consola y captura en `capturas/172_paso5_modularizacion_final/`.

---

## [TANDA 158 - Nov 2026] - MÓDULO INTEGRAL DE CONTROL DE FLOTA, KILOMETRAJE Y COMBUSTIBLE (CARDS INTERACTIVAS)
- **1. Arquitectura y Modelo de Datos (`Core.gs` y `Modulo_Combustible.gs`):**
  - **Esquemas Idempotentes:** Creación automática y aseguramiento de 3 nuevas hojas en Google Sheets: `Vehiculos` (12 columnas), `Control_Kilometraje` (10 columnas) y `Control_Combustible` (11 columnas).
  - **Cálculo de Rendimiento Matemático Consolidado:** Métricas de rendimiento agrupadas por período `Σ(Km Recorridos) / Σ(Galones)` y costo `Σ(COP) / Σ(Km)`, eliminando distorsiones por tanqueadas parciales o a conveniencia ($15.000, $30.000, 1.2 gal).
  - **Endpoint Nativo de Técnicos (`obtenerTecnicosParaFlota`):** Serialización robusta y consumo directo sin colisión de permisos.
- **2. Interfaz Canónica y Experiencia de Usuario (UI/UX):**
  - **Acceso Exclusivo de Oficina en Sidebar:** Nueva pestaña dedicada `🚗 Flota & Combustible` con badge de estado.
  - **Bento KPIs Ejecutivos:** Tarjetas resumen de Inversión Total en Combustible, Kilómetros Recorridos en el Mes, Rendimiento Promedio de Flota (Km/Gal) y Parque Automotor Activo.
  - **Diseño de Tarjetas por Vehículo (Card Standard):** En lugar de formularios planos repetitivos, cada vehículo cuenta con su tarjeta interactiva con odómetro actual, técnico asignado, rendimiento del mes y botones contextuales directos: `[🌅 Salida]`, `[🏁 Llegada]`, `[⛽ Tanqueo]` y `[📊 Detalle]`.
  - **Soporte de Fechas Retroactivas:** Modales de Km Inicial, Km Final y Tanqueada permiten seleccionar fechas pasadas (arranque desde 1 de Noviembre 2026).
  - **Cálculos en Tiempo Real en Modal:** Cálculo dinámico de recorrido diario en vivo al escribir odómetro de llegada y cálculo de precio por galón en vivo al escribir valor y galones.
- **3. Verificación E2E y Smoke Test Transversal en Vivo (CDP):**
  - Smoke test transversal de las 4 vistas maestras: Mesa de Tickets, Programación & Agenda, SmartHub Cuadrillas y Auditoría & Cierres operando al 100%.
  - Flujo completo verificado: Creación de vehículo `CAMIONETA FIBRA BUCARAMANGA` (`OPQ-456`), registro de salida (45.000 Km), registro de llegada (45.085 Km, 85 Km de jornada), registro de tanqueo (2.50 Gal, $40.000 COP a $16.000/Gal) y consulta de historial.
  - CERO errores de consola en la ejecución.
  - Evidencia fotográfica documentada en `capturas/158_modulo_flota_combustible/` (12 capturas).

---

## [TANDA 157 - Nov 2026] - CARGA Y SINCRONIZACIÓN MAESTRA DE BASE DE DATOS SANEADA A GOOGLE SHEETS EN LA NUBE
- **1. Inyección Atómica y Segura por Lotes a Google Sheets:**
  - **Canal Seguro RPC:** Conexión a través del endpoint transaccional `sincronizarCatalogoSaneado` en `Migraciones_Datos.gs` ejecutado desde sesión autenticada de Administrador (`mdamiguelcossio@gmail.com`).
  - **Inyección por Bloques de 350 Filas:** División y subida escalonada de 5,749 registros maestros para garantizar latencia controlada y cero pérdida de paquetes.
  - **Blindaje Estricto de Hojas Vivas Operativas:** Las hojas con tickets vivos (`Tickets` con 15 órdenes, `Asignaciones` con 62 eventos y `Registro_Cambios` con 194 bitácoras) se mantuvieron 100% INTACTAS y protegidas.
- **2. Resultados de Sincronización Exacta (100% Coincidencia):**
  - **Usuarios:** 9 filas × 7 columnas (8 usuarios activos con cédula y roles configurados).
  - **Tecnicos:** 13 filas × 8 columnas (12 cuadrillas con cédula, teléfono a 10 dígitos y zona).
  - **Actividades:** 33 filas × 7 columnas (32 actividades con ortografía corregida y las 4 internas).
  - **Materiales:** 540 filas × 8 columnas (539 materiales oficiales con unidades y tipo select).
  - **Infraestructura:** 411 filas × 19 columnas (410 nodos con coordenadas 100% decimales).
  - **Frecuencias_Nodos:** 227 filas × 13 columnas (226 radioenlaces homologados con nodos de infra).
  - **Clientes:** 1,683 filas × 20 columnas (1,682 clientes con abonado, documento, dirección, IP WAN y nodos amarrados).
  - **Escuelas:** 1,593 filas × 21 columnas (1,592 sedes educativas con código DANE íntegro de 12 dígitos y `proveedor_red`).
- **3. Ejecución de Rutinas de Saneamiento y Metadatos:**
  - Ejecución de `actualizarBaseDeDatos()` en backend GAS, normalizando claves, refrescando cachés en memoria y validando integridad en 24.42 segundos (`ok: true`).
- **4. Despliegue y Verificación en Vivo (Versión @45):**
  - Despliegue en producción con `clasp push --force` y `clasp deploy` versión 45 (`AKfycby_X4bT2HQ1S3m6lN8Bu98tHiU7kMUgQd6Vr5i3nBBEvHX-bLPd5I7ubFpFq604Abl_BA`).
  - Smoke test transversal en navegador con CDP:
    - Mesa de Tickets cargada con tarjetas unificadas canónicas y datos operativos intactos.
    - Programación & Agenda, SmartHub Cuadrillas y Auditoría & Cierres operando normalmente.
    - Catálogos & CRUDs: Clientes, Escuelas y Materiales validados visualmente con los nuevos datos saneados.
    - CERO errores de consola (`[]`).
  - Evidencias gráficas registradas en `capturas/157_sincronizacion_maestra_bd/`.

---

## [TANDA 156 - Nov 2026] - HOMOLOGACIÓN DE ESQUEMAS MAESTROS SANEADOS, ZONAS CANÓNICAS DE SANTANDER Y ESTUDIO DE VIABILIDAD
- **1. Sincronización y Blindaje de Esquemas en Backend (`Core.gs`):**
  - **Ampliación de `HEADERS.Clientes`:** Incorporación de las columnas `numero_abonado`, `documento`, `direccion` e `ip_wan`.
  - **Ampliación de `HEADERS.Escuelas`:** Incorporación de la columna `proveedor_red` (`RED OCA`, `ATENEA`, `STARLINK`, `TERCERO`).
  - Cumplimiento de regla inmutable: 412 líneas (< 800 líneas).
- **2. Parametrización y Restricción Estricta en Catálogos & CRUDs (`Views_Admin_Filtros.html`):**
  - **`ADMIN_CONFIG.Clientes` y `ADMIN_CONFIG.Escuelas`:** Sincronización de nuevos campos para renderizado dinámico en tablas y formularios de edición.
  - **Restricción a Select en Materiales:** `tipo` (`EQUIPO`, `CONSUMIBLE`, `HERRAMIENTA`) y `unidad` (`UND`, `MTS`, `KIT`) convertidos a dropdown `<select>` inalterable por texto libre.
  - **Homologación de 9 Zonas Canónicas de Santander:** Actualización de `OPCIONES_SELECT.zona` con `BARBOSA`, `SAN GIL`, `BUCARAMANGA`, `PIEDECUESTA`, `FLORIDABLANCA`, `EL CARMEN DE CHUCURI`, `CIMITARRA`, `MALAGA`, `SABANA DE TORRES`.
  - **Exportación Global:** `window.OPCIONES_SELECT = OPCIONES_SELECT;` para garantizar fallback en FormKit.
  - Cumplimiento de regla inmutable: 486 líneas (< 800 líneas).
- **3. Blindaje de Formularios Dinámicos (`FormEsquemas_Tickets.js.html`):**
  - Actualización de `GRUPOS_ENTIDAD.Clientes` y `GRUPOS_ENTIDAD.Escuelas` con los nuevos campos de negocio.
  - Forzado de opciones de catálogo (`select`) en `construirEsquemaEntidad` para `Materiales` y `Escuelas`.
  - Compactación de exportaciones globales vía `Object.assign(window, ...)` manteniendo el archivo estrictamente en 776 líneas (< 780 líneas).
- **4. Despliegue y Verificación en Vivo (Versión @44):**
  - Sincronización con GAS: `clasp push --force` (55 archivos sincronizados sin colisiones).
  - Despliegue en producción: `clasp deploy` versión 44 (`AKfycby_X4bT2HQ1S3m6lN8Bu98tHiU7kMUgQd6Vr5i3nBBEvHX-bLPd5I7ubFpFq604Abl_BA`).
  - Verificación transversal en navegador Chrome con CDP:
    - Autenticación administrativa con usuario real `mdamiguelcossio@gmail.com` y credencial de sistema.
    - Recorrido completo en las 4 vistas principales: Mesa de Tickets, Programación Bento/Kanban, SmartHub Cuadrillas y Auditoría & Cierres.
    - Inspección en Catálogos & CRUDs: Clientes con 20 registros reales cargados (`CLI-0219`, `CLI-0205`), tab Materiales abierto, y modal FormKit de Creación con selectores `<select>` validados.
    - CERO errores en consola JavaScript (`[]`).
    - Evidencias gráficas almacenadas en subcarpeta dedicada `capturas/156_esquemas_maestros_saneados/`.
- **5. Documento Ejecutivo: Análisis del Problema y Estudio de Viabilidad:**
  - Creación del artefacto `ANALISIS_PROBLEMA_Y_ESTUDIO_VIABILIDAD.md` detallando la transición del Excel monolítico hacia TeleOps, silos de datos, baches de información (54.9% sin teléfono, 53.7% sin nodo, 26.3% sin GPS), matriz comparativa y viabilidad técnica, operativa, económica y legal.

---

## [03:55 AM - Nov 2026] - IMPLEMENTACIÓN INTEGRAL DEL PLAN MAESTRO DE BLINDAJE (HOT/COLD, CIERRE 7:00 PM, WEB PUSH Y COMPRESIÓN)
- **1. Infraestructura de Almacenamiento Dual (Hot vs Cold Storage):**
  - **Ampliación de Esquemas en `Core.gs`:** Declaración canónica de `Tickets_Historico`, `Asignaciones_Historico` y `Registro_Cambios_Historico` con exactamente las mismas cabeceras.
  - **Sincronización Automática en `Migraciones_Schema.gs`:** Creación idempotente de las 3 hojas históricas en `BD TICKETS` con inmovilización de fila 1 y estilo canónico `#0d6efd`.
- **2. Motor de Archivado Transaccional y Cierre Automático a las 7:00 PM:**
  - **Archivado Atómico con `LockService` en `Tickets_CicloVida.gs`:** Función `ejecutarArchivadoTrimestral_interno_` que extrae en lote tickets `'Cerrado'` o `'Cancelado'` con más de 90 días, transfiere sus asignaciones e historial pericial, y purga la hoja activa en orden descendente. Los tickets vivos NUNCA se mueven.
  - **Cierre Diario de Jornada 7:00 PM:** Función `ejecutarCierreJornada7PM_()` que detecta órdenes con `fecha_programada <= hoy` en estado `'Programado'`, las pasa automáticamente a `'PENDIENTE_REPROGRAMACION'` con registro en `Asignaciones` y bitácora, alertando a Programación en oficina para su reagendamiento.
  - **Instalador de Triggers Desatendidos:** Función `instalarTriggersDesatendidos()` que programa el cierre a las 19:00 horas diario y el archivado el día 1 de cada mes a las 3:00 AM.
- **3. Búsqueda Transparente con Fallback Histórico (`Consultas_Tickets.gs` & `Views_SmartHub_ModalMarkup.html`):**
  - Si un ticket no existe en la hoja activa `Tickets`, `detalleTicket(id)` consulta automáticamente en `Tickets_Historico` y sus eventos en `Asignaciones_Historico`.
  - Despliegue del badge distintivo `[📁 Registro Histórico Archivado]` en el modal SmartHub con protección estricta en modo de solo lectura inmutable (sin botones de edición/cancelación).
- **4. Purgado Total de Correos Operativos y Sistema Web Push:**
  - **Eliminación Física en `Notificaciones.gs`:** `MailApp.sendEmail` fue erradicado de `enviarEmailSeguro_`, reservando el 100% de la cuota de `MailApp` para el PIN OTP de inicio de sesión en `Seguridad_Sesion.gs`.
  - **Notificaciones Web Push Nativas en `UI_CentroNotificaciones.html`:** Integración de `Notification.requestPermission()`, disparador de notificaciones nativas en el sistema operativo / móvil PWA (`emitirNotificacionWebPush_`) y sintetizador de audio Chime vía Web Audio API (cero dependencias externas, 100% offline).
- **5. Compresión Client-Side de Fotos en Oficina (`FormKit_TicketsWidgets.js.html`):**
  - Calibración de `tfRedimensionarImagen`: límite de dimensión máxima a `1200px` (para fotos verticales y horizontales) con calidad Canvas JPEG `0.72` e interpolación de alta calidad. Reduce imágenes de 4 MB a ~180 KB antes de viajar a Google Drive.
- **6. Verificación Transversal en Navegador (Edge CDP):**
  - Modal SmartHub con ticket histórico: badge `📁 Registro Histórico Archivado` y aviso de Cold Storage verificados visualmente.
  - Web Push & Chime Audio: verificados y ejecutados con éxito en la consola (`chimeRunsOk: true`).
  - Smoke test transversal en 4 vistas principales (Mesa, Programación, SmartHub, Auditoría) con CERO errores en consola (`[]`).
  - Evidencias gráficas guardadas en `capturas/155_blindaje_hot_cold_y_webpush/`.

---

## [02:35 AM - Nov 2026] - AUDITORÍA ARQUITECTÓNICA EXHAUSTIVA DE ESTILOS Y MATRIZ DE RIESGOS POST-REESTRUCTURACIÓN ESTÁTICA
- **1. Análisis Exhaustivo de Casos Análogos en Todo el Código Fuente:**
  - **Identificación de 4 Categorías Críticas de Riesgo:**
    1. *Clases Dinámicas Construidas en JavaScript:* Funciones auxiliares (`obtenerBadgeEstadoTicket_`, `obtenerBadgePrioridadTicket_`, simulador de roles, etc.) que asignan clases dinámicas como strings.
    2. *Valores Arbitrarios con Sintaxis de Corchetes (`[#...]`):* Clases personalizadas como `bg-[#FF5E14]`, `text-[#FF5E14]`, `border-t-[#FF5E14]`.
    3. *Colisión de Especificidad y Directivas `!important`:* Reglas en CSS inline/componentes que sobrepasaban la especificidad responsiva (`.hidden { display: none !important; }` vs `sm:block`).
    4. *Visibilidad Condicional Responsiva vs Dispositivos Móviles:* Elementos que requerían `@media` explícito para evitar fugas entre resoluciones móviles (<1024px) y PC (>=1024px).
  - **Extracción de Tokens de Todo el Proyecto:** Análisis de 54 archivos (`.gs` y `.html`), procesando 5,018 tokens candidatos y consolidando 1,277 reglas válidas en `Tailwind_Static.html`.
- **2. Cobertura Total y Blindaje Implementado:**
  - Inclusión de paletas de roles de simulación (`bg-violet-600`, `bg-lime-700`, `bg-teal-600`, `bg-cyan-800`), conectores de timeline (`bg-emerald-300`), estados operativos y badges compactos.
  - Normalización de reglas inline de `Index.html`: retiro de `!important` en `.hidden` para permitir que modificadores `sm:`, `md:`, `lg:` funcionen sin conflicto.
  - Estricta separación responsive de barra inferior móvil: oculta al 100% en pantallas >= 1024px y activa en <= 1023px.
- **3. Verificación Transversal Automatizada en Navegador (Edge CDP):**
  - **Pruebas en PC (1440×900):** `#mobileBottomNav` con `display: none`, `#btnCrearTicket` con `rgb(255, 94, 20)` y texto blanco, analizador RF AirView con SVG activo y 33 enlaces.
  - **Simulador de Roles:** Todos los 8 badges con colores exactos renderizados (`rgb(124, 58, 237)`, `rgb(77, 124, 15)`, `rgb(13, 148, 136)`, etc.).
  - **Pruebas en Móvil (390×844):** Barra inferior táctil con 7 botones activa y padding-bottom compensado.
  - **Smoke Test de 4 Vistas:** Mesa de Tickets, Programación Bento/Kanban, SmartHub Cuadrillas y Auditoría sin ningún error en consola (`[]`).
  - Evidencias gráficas: subcarpeta `capturas/154_auditoria_exhaustiva_estilos/`.

---

## [02:25 AM - Nov 2026] - CORRECCIÓN INTEGRAL DE ESTÉTICA DESKTOP (PC), BOTÓN + NUEVO TICKET Y ANALIZADOR ESPECTRAL RF AIRVIEW
- **1. Ocultamiento Estricto de Barra Táctil Móvil en Vista PC / Escritorio:**
  - **Aislamiento en `CSS_Components.html`:** Adición de reglas `@media (min-width: 1024px) { .bottom-nav-mobile { display: none !important; } }` y `@media (max-width: 1023px) { .bottom-nav-mobile { display: flex !important; } body { padding-bottom: 56px; } }`.
  - **Doble blindaje en `Index.html`:** Incorporación de la clase `lg:hidden` en el elemento `<nav id="mobileBottomNav">`.
  - **Resultado:** En pantallas de PC / escritorio (>= 1024px), la barra inferior móvil desaparece completamente, evitando sobreponerse o tapar las tarjetas de tickets.
- **2. Corrección del Botón "+ Nuevo Ticket" (`#btnCrearTicket`):**
  - **Causa Raíz:** El token `bg-[#FF5E14]` no había sido procesado por el extractor de clases estático debido a la exclusión del carácter `#`, provocando que el botón se renderizara con fondo transparente y texto blanco invisible.
  - **Solución:** Re-compilación exhaustiva del motor estático `Tailwind_Static.html` incorporando los 1,486 tokens completos del proyecto (incluyendo clases arbitrarias `#FF5E14`, `#0B132B`, `border-t-[#FF5E14]`, etc.).
  - **Resultado:** El botón "+ Nuevo Ticket" se renderiza en naranja telecom oficial `#FF5E14` (`rgb(255, 94, 20)`) con texto blanco nítido, sombra y comportamiento reactivo.
- **3. Restauración del Analizador de Espectro RF AirView (`#seccionTabEspectro`):**
  - **Causa Raíz:** En `Index.html`, la regla inline `.hidden { display: none !important; }` forzaba `!important` sobre la clase `.hidden`, impidiendo que las reglas responsivas de Tailwind (`sm:block`) de `<section id="seccionTabEspectro" class="hidden sm:block">` anularan el ocultamiento en pantallas de escritorio.
  - **Solución:** Retiro de `!important` en `.hidden { display: none; }` en `Index.html`, permitiendo la cascada CSS responsiva natural.
  - **Resultado:** El gráfico de espectro RF AirView en SVG (curvas Gaussianas de canales UNII-1/2A, UNII-2C DFS, UNII-3 y UNII-5/6G, píldoras de colisión y barras de zoom) se visualiza y opera inmediatamente al abrir cualquier torre o nodo.
- **4. Verificación Transversal Automatizada (Edge CDP):**
  - `bNavDisplay`: `"none"` en escritorio (`bNavHiddenOnDesktop: true`).
  - `bNavDisplay`: `"flex"` en móvil 390×844 con 7 botones táctiles.
  - `btnBg`: `"rgb(255, 94, 20)"` y `btnColor: "rgb(255, 255, 255)"`.
  - `secDisplay`: `"block"` y `hasSvg: true` con `viewBox: "0 0 1200 230"`.
  - Cero errores de consola (`[]`) recorriendo las 4 vistas (Mesa, Programación, SmartHub, Auditoría).
  - Evidencias gráficas guardadas en `capturas/153_estetica_pc_y_frecuencias_spectrum/`.

---

## [02:05 AM - Nov 2026] - BLINDAJE DEFINITIVO ANTI-MALA COBERTURA: TAILWIND CSS ESTÁTICO PRE-COMPILADO (CERO DEPENDENCIAS EXTERNAS, ZERO-FOUC)
- **1. Arquitectura de Estilos 100% Determinista (Sin Fluctuación ni Latencia Externa):**
  - **Eliminación Total de `cdn.tailwindcss.com`:** Se suprimió la dependencia externa de red hacia los servidores de Cloudflare de Tailwind. La aplicación ya NO descarga un compilador JIT de 400 KB en tiempo de ejecución.
  - **Pre-compilación Estática Completa (`Tailwind_Static.html`):** Se compilaron estáticamente las más de 1,320 clases y utilidades CSS utilizadas por todas las vistas del proyecto (preflight reset, layout flexbox/grid, espaciados, bordes, estados responsivos `@media lg:`, y paleta oficial OCA TICS).
  - **Inyección Directa en el Payload Servido por Google Apps Script:** Mediante `<?!= include('Tailwind_Static'); ?>`, el CSS completo (99.5 KB) viaja embebido dentro del HTML entregado por GAS. El navegador móvil del técnico recibe el 100% de los estilos en 0ms sin requerir ni una sola petición HTTP saliente adicional.
  - **Doble Escudo Crítico Anti-FOUC (`<head>` en `Index.html`):** Reglas CSS inline críticas que restringen el logotipo a `max-height: 40px`, ocultan el sidebar móvil antes del parseo de scripts y garantizan que `.hidden` se aplique de inmediato incluso durante los primeros 5 milisegundos de carga.
- **2. Resultados de Auditoría y Verificación en Navegador (Edge CDP):**
  - `hasExternalCdnScript`: `false` (cero llamadas externas).
  - `hasStaticTailwindStyle`: `true` (99,503 bytes de CSS estático embebido).
  - `logoBounds`: `{ w: 74, h: 40 }` (dimensiones exactas sin desbordamiento).
  - `bottomNavFound`: `true` con 7 elementos interactivos.
  - `classesWork`: `display: "none"`, `padding: "16px"`, `borderRadius: "16px"` verificadas con `getComputedStyle`.
  - Smoke test transversal en 4 vistas (Mesa, Programación, SmartHub, Auditoría) con CERO errores de consola (`[]`).
  - Evidencias gráficas registradas en `capturas/152_blindaje_tailwind_local_embebido/`.

---

## [01:45 AM - Nov 2026] - MODO OFFLINE-FIRST PWA RESILIENTE (SMARTHUB), REDISEÑO PROPORCIONAL DE MODALES Y BARRA TÁCTIL MÓVIL
- **1. Modo Offline-First para Técnicos en Terreno (SmartHub PWA Resiliente):**
  - **Persistencia Local Segura (`App_OfflineManager.html`):** Almacenamiento no volátil en `localStorage` (`teleops_sh_offline_tickets`) de órdenes descargadas, datos completos de abonados, cuadrillas asignadas, teléfonos de contacto directo y coordenadas GPS.
  - **Arranque Resiliente sin Cobertura (`manejarArranqueOffline_`):** Corrección del flujo de arranque en `App.js.html`. Si la Web App se abre o se recarga sin conexión celular, el sistema ya NO destruye la sesión ni expulsa al técnico; restaura la sesión local hidratada y navega directo a la agenda descargada.
  - **Ficha Técnica y Detalle de Orden sin Internet:** Apertura instantánea del modal SmartHub consumiendo la caché local cuando no hay red, garantizando acceso a números de teléfono (click-to-copy) y coordenadas para navegación.
  - **Buzón de Salida Local (`teleops_sh_offline_outbox`):** Registro de cierres de orden y atenciones en campo sin cobertura encolados localmente, con marcado visual de la tarjeta como atendida.
  - **Sincronización Automática con Google Sheets:** Detección de conectividad restaurada (`window.addEventListener('online')` y ejecución de `sincronizarOutboxOffline_`), enviando todas las órdenes pendientes y notificando al usuario.
  - **Caché de Contingencia en Mesa de Tickets:** Respaldo automático de tickets en `teleops_mesa_offline_cache` que previene pantallas de error si la red falla en el dashboard.
- **2. Rediseño Proporcional y Ergonómico del Modal SmartHub:**
  - **Eliminación de Altura Fija Rígida:** Reemplazo de `height: 90vh !important` por `height: auto !important; max-height: 92vh !important;` en `CSS_Components.html`.
  - **Eliminación de Vacíos Blancos Redundantes:** En órdenes compactas (ej: `#INT-0010`), la altura se adaptó de 754px a 529px (diferencia de solo 2px contra el contenido), eliminando 225 píxeles de espacio blanco muerto.
  - **Supresión de Doble Contenedor:** Eliminación del marco duplicado (`border`, `rounded-2xl`, `shadow-modal`) en `Views_SmartHub_ModalMarkup.html`, integrando la tarjeta de forma orgánica con el popup de SweetAlert2.
  - **Alineación Natural de Acciones:** Retiro de `justify-between` en la columna derecha para evitar que los bloques tácticos se dispersen artificialmente.
- **3. Barra de Navegación Inferior Táctil Móvil (`#mobileBottomNav`):**
  - **Reglas CSS Nativas Fijas:** Implementación en `CSS_Components.html` de `.bottom-nav-mobile` (`position: fixed; bottom: 0; left: 0; right: 0; height: 56px; z-index: 50;`) y `.bottom-nav-item` con soporte de `safe-area-inset-bottom`.
  - **Distribución Ergonómica en Columna:** Ícono centrado arriba (20px) y texto de vista abajo (10px) con distribución uniforme `flex: 1` para uso con una sola mano.
  - **Conjunto Completo de Botones Táctiles:**
    - `Tickets` (`consultar`)
    - `Agenda` (`programar`)
    - `SmartHub` (`smarthub`)
    - `Auditoría` (`auditoria`)
    - `Catálogos` (`admin`, con control reactivo de permisos por rol)
    - `Menú` (`toggleSidebar(true)`, acceso directo al menú lateral completo y Frecuencias RF)
  - **Estado Activo Reactivo:** Resaltado automático en color naranja telecom (`#ea580c`) con ícono ampliado al navegar entre vistas.
- **4. Identidad Oficial OCA TICS y Filtros RF:**
  - **Favicon Oficial:** Ícono SVG con símbolo de telecomunicaciones y triple arco concéntrico en naranja OCA TICS (`#FF5E14`) + PNGs 32x32 y 64x64.
  - **Rango Espectral 5100 MHz:** Corrección del filtro en el motor de frecuencias para incluir 5100 MHz dentro de UNII-1.
- **5. Diagnóstico y Arquitectura de Blindaje Anti-FOUC:**
  - Análisis técnico del Flash of Unstyled Content derivado del peso del script JIT de Tailwind CDN (400 KB) bajo redes 2G/3G lentas.
  - Definición de estrategia de CSS crítico nativo y almacenamiento local de motor de estilos.
- **6. Verificación en Vivo y Calidad:**
  - Desplegado a Google Apps Script con `npx @google/clasp push --force` (54 archivos sincronizados).
  - Smoke test transversal en navegador Edge vía CDP recorriendo las 4 vistas con CERO errores de consola (`[]`).
  - Evidencias guardadas en `capturas/150_modo_offline_pwa_resiliente/` y `capturas/151_modal_proporcional_y_bottom_nav_mobile/`.

---

## [09:35 PM] - ZOOM POR ZONAS ESPECTRALES AIRVIEW, INSPECTOR DE APs EN ZONA Y MODO PANTALLA COMPLETA
- **1. Selector Interactivo de Zoom por Banda Espectral (Toolbar de Enfoque):**
  - Incorporación de píldoras de acceso rápido para expandir zonas de alta densidad de radiofrecuencia:
    - `🌐 Todo 5G`: Visualización panorámica completa (5050 - 6420 MHz, 1370 MHz de span).
    - `UNII-1 / 2A (5.1-5.3G)`: Enfoque ampliado 5.5x (5130 - 5370 MHz, 240 MHz de span).
    - `UNII-2C DFS (5.5-5.7G)`: Enfoque ampliado 4.6x (5450 - 5740 MHz, 290 MHz de span).
    - `UNII-3 (5.7-5.8G)`: Enfoque ampliado 8x (5710 - 5880 MHz, 170 MHz de span).
    - `UNII-5 (5.9-6.4G)`: Enfoque ampliado 2.6x (5900 - 6420 MHz, 520 MHz de span).
  - Clic interactivo en los encabezados de bandas del SVG para auto-enfocar directamente esa banda.
- **2. Inspector de Zona Activa ("Ver qué APs están en esa zona"):**
  - Banner en tiempo real que muestra el nombre de la zona enfocada, el conteo de radios que operan en dicho rango y un enlace interactivo `[Ver APs en tarjetas]`.
  - Al activar este filtro, el grid de tarjetas de radios se sincroniza automáticamente mostrando de forma exclusiva los APs de la zona seleccionada.
- **3. Modo Pantalla Completa / Maximizar (`conmutarMaximizarEspectroRF_`):**
  - Botón `[ ⛶ Maximizar ]` que expande el analizador de espectro a pantalla completa con altura aumentada (340px) y fondo `backdrop-blur` inmersivo para auditorías de alta precisión en torres masivas (32+ radios).
- **4. Cumplimiento Inmutable de Reglas de Arquitectura:**
  - `Views_Frecuencias_Nodos.html`: 329 líneas (< 800L).
  - `Views_Frecuencias_Logica.js.html`: 774 líneas (< 800L).
  - Cero archivos `.cjs` creados.
  - CERO errores en consola (`SyntaxError: 0, TypeError: 0, ReferenceError: 0`).
  - Evidencia fotográfica documentada en subcarpeta temática `capturas/117_zoom_espectro_zonas/`.

---

## [05:25 PM] - ANALIZADOR DE CAMPANAS ESPECTRALES RF ESTILO UBIQUITI AIRVIEW / INSSIDER (OPCIÓN A)
- **1. Reemplazo de Pistas Artificiales T1/T2 por Curvas Espectrales Gaussianas:**
  - Se sustituyeron las pistas artificiales horizontales por campanas parabólicas cúbicas de emisión de canal ($M\ X_{ini}\ Y_{base}\ C\ CP_{1x}\ Y_{top},\ CP_{2x}\ Y_{top},\ X_{fin}\ Y_{base}\ Z$).
  - Ancho de curva proporcional al ancho de banda del canal (20, 40 u 80 MHz).
  - Alturas de pico escalonadas (`[75, 110, 145, 90, 125]`) para evitar superposición de nombres de APs adyacentes.
  - Balizas luminosas y gradientes reactivos: Verde para espectro libre, ámbar para leve y rojo pulsante para colisión troncal severa.
- **2. Evidencia y Pruebas Transversales:**
  - Desplegado a Google Apps Script con `clasp push --force`.
  - Smoke test transversal en 4 vistas principales (Mesa, Programación, SmartHub, Auditoría) con CERO errores en consola.
  - Capturas registradas en `capturas/116_espectro_campanas_airview/`.

---

## [04:45 PM] - ARQUITECTURA CARRIER-GRADE RF: LANE PACKING, TARJETAS DE ALTA DENSIDAD CON MINI-BARRA Y HERO ESPECTRO EN DESKTOP
- **1. Replanteamiento Estructural y Eliminación de Tablas Pesadas:**
  - Se eliminó la tabla obsoleta y rígida de 8 columnas que obligaba a desplazamiento horizontal.
  - Se implementó el **Estándar Universal de Tarjetas de Alta Densidad** (`grid-cols-1 md:grid-cols-2 lg:grid-cols-3`):
    - Switch interactivo ON/OFF conmutador en tiempo real.
    - Mini-Barra Espectral (`h-1.5`) con cálculo proporcional del canal sobre el rango 4900–6400 MHz.
    - Badges calculados automáticamente de número de canal Wi-Fi (`CH 36`, `CH 164`, etc.) y sub-banda regulatoria (`UNII-1`, `UNII-2A`, `UNII-2C DFS`, `UNII-3`, `UNII-5 / 6G`).
    - Banner de diagnóstico de solapamiento pareado dentro de la tarjeta con cálculo de MHz de colisión.
- **2. Algoritmo Lane Packing (Interval Scheduling Greedily):**
  - Empaquetamiento inteligente de los 32 enlaces AP en **3 a 4 pistas compactas (T1, T2, T3)** en lugar de 32 filas individuales dispersas.
  - Reducción de la altura vertical del visualizador de espectro de 900px a solo 140px, eliminando el 95% del espacio muerto.
  - En Desktop (PC `1280x800`), el Analizador de Espectro ocupa la posición de **Elemento Héroe** en la parte superior, seguido por las tarjetas diagnósticas de colisión pareada y el grid responsivo de 3 columnas de radios.
- **3. Navegación Móvil Segmentada (390×844):**
  - Pestañas fluidas de 1 toque:
    - `[Radios (32)]`: Grid de tarjetas compactas con mini-barra espectral.
    - `[Espectro]`: Visualizador empaquetado con regla de frecuencias y bandas UNII.
    - `[Colisiones (11)]`: Tarjetas de conflicto pareado con botón directo "Ver Radio" que hace scroll automático y resalta la tarjeta correspondiente con un pulso cian.
- **4. Semáforo Espectral Predictivo con Alerta en Vivo:**
  - Semáforo reactivo con punto pulsante (`animate-ping`), conteo de colisiones y cálculo de pérdida estimada de throughput troncal (hasta 65%).
  - Recomendación operativa contextual de NOC para reubicar canales en bandas libres.
- **5. Pruebas Funcionales y Despliegue Exitoso a Google Apps Script:**
  - Desplegado exitosamente mediante `clasp push --force` (52 archivos sincronizados).
  - Verificación rigurosa en navegador real (Edge Debug en puerto 9222):
    - PC Viewport: 1280×800 (Capturas `01` y `02`).
    - Mobile Viewport: 390×844 (Capturas `03` a `06`).
    - Smoke Test Transversal en las 4 vistas principales: Mesa de Tickets, Programación, SmartHub y Auditoría (Capturas `07` a `10`).
    - Inspección de consola: CERO errores (`SyntaxError: 0, TypeError: 0, ReferenceError: 0`).
  - Evidencias guardadas en: `capturas/115_frecuencias_carrier_grade_final/`.

---

## [04:05 PM] - REDISEÑO RESPONSIVE AUTOMÁTICO DE FRECUENCIAS RF (TAILWIND FLEX & CSS GRID) Y AUDITORÍA INTEGRAL DE SCROLL MÓVIL
- **1. Diagnóstico de Causa Raíz en Pantallas Móviles:**
  - `Views_Frecuencias_Nodos.html` fue concebido como un panel de monitor de NOC ultra-ancho con un canvas de 32 pistas de 1.500px de alto y una tabla fija de 8 columnas que obligaba a scrolling horizontal.
  - Al abrirse en viewport móvil (390×844), los KPIs masivos y el bloque negro del espectro empujaban los radios fuera de la vista, obligando a un desplazamiento kilométrico y dificultando la visualización de los enlaces y colisiones.
- **2. Rediseño con Flexbox y CSS Grid Nativo de Tailwind:**
  - **Modal Fullscreen Adaptable:** En móviles toma `h-full rounded-none` para aprovechar el 100% de la pantalla sin márgenes muertos (`sm:rounded-2xl sm:max-h-[92vh] sm:max-w-6xl`).
  - **Header Compacto Flexbox:** Alineación con `flex items-center justify-between` con título de nodo limpio, cero solapamiento y botones de acción rápida.
  - **Micro-KPIs Automáticos:** Cuadrícula CSS Grid de 4 columnas (`grid grid-cols-4 gap-1.5`) compacta y de alta densidad que toma apenas 38px de alto en lugar de 180px.
  - **Pestañas Segmentadas Móviles (`sm:hidden flex`):**
    - `[📡 Radios AP (32)]` (Por defecto): Muestra de inmediato la lista de tarjetas de alta densidad con ON/OFF, frecuencia, ancho de canal, hardware y estado de colisión.
    - `[📈 Espectro 5GHz]`: Visor gráfico del espectro UNII solo cuando el ingeniero lo consulta.
    - `[⚠️ Alertas (11)]`: Diagnóstico enfocado de solapamiento y colisiones críticas apiladas con legibilidad perfecta.
- **3. Auditoría Exhaustiva de Scroll Móvil (Top, Mid y Bottom) en todo el Proyecto:**
  - Recorrido completo con Playwright CDP en 390×844 verificando clearance inferior con `#mobileBottomNav`:
    - Mesa de Tickets (2.523px alto, paginación despejada).
    - Programación & Agenda (2.607px alto, tarjetas Bento limpias).
    - SmartHub Cuadrillas (1.296px alto, tareas y botones de atención).
    - Auditoría & Cierres (1.184px alto, acciones de aprobación/rechazo).
    - Despachos Bodega (1.317px alto, estado de materiales).
    - Catálogos Admin (6.437px alto, tarjetas de clientes y paginación).
    - Reportes de Liquidación (1.692px alto, resumen y tabla de bonificaciones).
    - FormKit Emisión de Tickets (1.150px alto, formulario en 3 pasos con scroll en `.fk-bento-body`).
- **4. Evidencias Visuales Organizadas en Subcarpetas:**
  - `capturas/110_frecuencias_movil_corregido/`
  - `capturas/111_auditoria_movil_scroll_completa/`
  - `capturas/112_auditoria_frecuencias_y_formkit_scroll/`
  - `capturas/113_redesign_frecuencias_movil_flex_grid/`

---

## [02:55 PM] - AUDITORÍA VISUAL TRANSVERSAL COMPLETA: CREACIÓN EN FORMKIT Y REVISIÓN DE LOS 8 ROLES OPERATIVOS (29 CAPTURAS)
- **1. Auditoría y Validación Visual del Flujo de Creación ("TU CREAR"):**
  - Validación completa en vivo del modal de emisión de órdenes `FormKit` (`bento-7-5`) sobre la Mesa de Tickets.
  - Verificación interactiva de los nuevos selectores píldora (`pill_group`) con acentos cromáticos (Prioridad Baja, Media, Alta), tamaño de cuadrilla (`1 Técnico`, `2 Técnicos`, etc.) y dominio de entidad.
  - Cero apelmazamiento de texto, eliminación total de emojis crudos rotos y reemplazo por Material Symbols.
  - Capturas registradas: `01_mesa_tickets_antes_crear.png`, `02_modal_formkit_nuevo_ticket.png`, `03_modal_formkit_llenado.png`.

- **2. Interceptor Universal Boutique Bento para Modales, Confirmaciones y Alertas:**
  - Implementación en `App.js.html` de `window.confirmar` y `window.alertaBoutique` con arquitectura `.fk-modal-bento`, barra superior `.fk-bento-topbar`, Google Material Symbols y botones de acción unificados.
  - Intercepción transparente de llamadas directas legacy `Swal.fire(title, text, type)` para erradicar cualquier SweetAlert genérico o sin estilo en todo el sistema.
  - Modernización de modales en `Views_Admin_Vistas.html` (`verModalAdmin`), `Views_SmartHub_ModalControlador.html`, `FormKit_TicketsWidgets.js.html`, `UI_MiniMapa.html` y `Views_Auth_Perfiles.html`.

- **3. Recorrido Sistemático de los 8 Roles del Sistema y sus Vistas:**
  - **`ADMIN`**: Mesa de Tickets, Programación Bento, SmartHub, Auditoría, Despachos Bodega, Catálogos CRUD, Reportes y Frecuencias RF (`04` a `11`).
  - **`PROGRAMACION`**: Simulación reactiva; Agenda de Despacho, SmartHub y Auditoría (`12` a `14`).
  - **`JEFE_SOPORTE`**: Mesa de Tickets, Auditoría y Reportes de Liquidación (`15` a `17`).
  - **`JEFE_NOC`**: Mesa de Tickets, Frecuencias RF Torres e Infraestructura (`18` a `20`).
  - **`SOPORTE`**: Mesa de Tickets, SmartHub Cuadrillas y Frecuencias RF (`21` a `23`).
  - **`NOC`**: Mesa de Tickets, Frecuencias RF e Infraestructura (`24` a `26`).
  - **`BODEGA`**: Despachos de Bodega exclusivo (`27`).
  - **`TECNICO`**: SmartHub de Cuadrillas exclusivo en campo (`28`).
  - **Restauración a `ADMIN`**: Restauración automática y confirmación de sesión inmutable (`29`).

- **4. Certificación Técnica e Integridad:**
  - Inspección de consola de aplicación: **CERO errores fatales** (`SyntaxError: 0`, `TypeError: 0`, `ReferenceError: 0`).
  - Cumplimiento inmutable: Todos los 52 archivos `.gs` y `.html` permanecen estrictamente por debajo del límite de 800 líneas.
  - Despliegue sincronizado a Google Apps Script (`clasp push --force`).
  - Evidencias visuales completas archivadas en `capturas/107_auditoria_roles_y_creacion/`.

---

## [10:30 AM] - CIERRE TURNO EXTENDIDO: CORRECCIÓN AP TOGGLE, CENTRALIZACIÓN STITCH Y REDISEÑO DE FORMULARIOS
- **1. Corrección Crítica del Conmutador de Estado de Radios AP (`Modulo_Frecuencias.gs` y `Views_Frecuencias_Logica.js.html`):**
  - **Fallo identificado:** El botón para pasar un AP de activo a desactivado fallaba arrojando error de enlace no encontrado.
  - **Causa raíz:** En el frontend (`Views_Frecuencias_Logica.js.html`), `window.api('cambiarEstadoRadioAP', [frecId, nuevoVal])` envolvía los argumentos en un array extra. El backend recibía `['FRQ-0001', 'NO']` que se convertía en `"FRQ-0001,NO"` e intentaba buscar ese ID inexistente.
  - **Filtro de exclusión:** `obtenerFrecuenciasPorNodo` filtraba por `activo === 'SI'`, haciendo que al apagar un AP desapareciera de la vista impidiendo encenderlo. Se corrigió para excluir únicamente `estado === 'ELIMINADO'`.
  - **Hardcoding de análisis:** En `detectarColisionesRF_` el campo `esta_activo: true` estaba en duro, ignorando el estado real del registro. Corregido para respetar `activo` y `estado`.
  - **Evidencia en vivo:** Probado y validado en tiempo real en la pantalla del usuario (AP apagado `INACTIVO`/`NO` y reactivado `ACTIVO`/`SI`). Capturas en `capturas/93_auditoria_frecuencias_toggle_ap/`.

- **2. Rediseño Estético de Selectores Píldora (`pill_group`) en Modal "+ Nuevo Ticket" (`FormKit` + `CSS_Components.html`):**
  - **Fallo identificado (reportado por el usuario):** En la sección "1. Clasificación Operativa", las opciones se mostraban como texto plano apelmazado sin bordes ni separación (`OR- ClienteINT- Interno`, `BajaMediaAlta`) y con caracteres rotos (`[]`) debido a emojis directos.
  - **Solución implementada:**
    - Se crearon las clases `.pill-group` y `.pill` en `CSS_Components.html` con estética de control segmentado boutique (fondo sutil, bordes suaves, hover fluido, estado activo con contraste oscuro y acentos de color específicos para Prioridad Baja/Azul, Media/Ámbar y Alta/Rosa).
    - En `FormEsquemas_Tickets.js.html`, se reemplazaron los emojis crudos por **Google Material Symbols** oficiales (`person`, `home_repair_service`, `home`, `school`, `cell_tower`, `arrow_downward`, `drag_handle`, `arrow_upward`, `group`, `groups`).
  - **Evidencia visual:** Capturas comparativas en `capturas/101_fix_estetica_modal_pills/` (`01_modal_nuevo_ticket_corregido.png`, `02_modal_pills_interaccion_activa.png`, `03_modal_pills_movil_390x844.png`).

- **3. Centralización Masiva de Estilos Inline (>130 estilos eliminados):**
  - Eliminación total de estilos inline en `Views_Auditoria_Acciones.html` (77), `Views_Reportes_Bonificaciones.html` (27), `Views_Admin_CRUD.html` (19), `Views_Dashboard_Markup.html`, `Views_Dashboard_Shell.html`, `Views_SmartHub_ModalControlador.html`, `Views_SmartHub_ModalMarkup.html` y `Views_Programacion_Bitacora.html`.
  - Reemplazo por clases semánticas centralizadas en `CSS_Components.html`.
  - Cumplimiento inmutable: Todos los archivos se mantienen estrictamente bajo el límite de 800 líneas (ningún archivo supera las 740 líneas).

- **4. Auditoría Transversal Multi-dispositivo y Smoke Test Final:**
  - Recorrido completo por las 4 vistas principales (Mesa de Tickets, Programación & Agenda, SmartHub Cuadrillas y Auditoría & Cierres) en Desktop (`1440x900`), Tablet (`768x1024`) y Móvil (`390x844`).
  - CERO errores de consola de aplicación (`SyntaxError: 0`, `TypeError: 0`, `ReferenceError: 0`).
  - Evidencias en `capturas/100_auditoria_transversal_final/`.

---

## [05:30 AM] - CIERRE BLOQUE 7: SMOKE TEST FINAL TRANSVERSAL Y CERTIFICACIÓN DE ENTREGA
- **Smoke Test Transversal Anti-Visión de Túnel:**
  - Recorrido completo y secuencial por las 4 vistas críticas del sistema en resolución Desktop estándar (1440x900):
    1. **Mesa de Tickets:** Carga exitosa de tarjetas de alta densidad, filtros reactivos, paginación en memoria a 0 ms.
    2. **Programación & Agenda:** Vista Bento y Kanban operativas, persistencia de asignación de cuadrillas.
    3. **SmartHub Cuadrillas:** Panel técnico operativo, desglose de órdenes asignadas por técnico y control de tiempos.
    4. **Auditoría & Cierres:** Bandeja de certificación de calidad, cálculo automático de puntos y devolución de rechazos.
- **Auditoría de Consola del Navegador:**
  - CERO errores detectados (`SyntaxError: 0`, `TypeError: 0`, `ReferenceError: 0`).
  - Cero peticiones fallidas o promesas rechazadas sin capturar.
- **Evidencias Registradas:**
  - Capturas archivadas en `capturas/97_smoke_test_final/` (`01_mesa_tickets_final.png` a `04_auditoria_final.png`).

---

## [04:45 AM] - CIERRE BLOQUE 6: AUDITORÍA RESPONSIVE MULTI-DISPOSITIVO (MÓVIL, TABLET, DESKTOP)
- **Matriz de Dispositivos Auditada en Navegador en Vivo:**
  1. **Móvil Ultra-Compacto (375x667 - iPhone SE):**
     - Ancho de ventana: 375px | Ancho de scroll: 369px | Desborde horizontal: **CERO**.
     - Barra de navegación inferior móvil (`#mobileBottomNav`) visible y táctilmente reactiva.
     - Sidebar de escritorio (`#mainSidebar`) oculto de forma limpia.
  2. **Móvil Estándar (390x844 - iPhone 12/13/14):**
     - Ancho de ventana: 390px | Ancho de scroll: 384px | Desborde horizontal: **CERO**.
     - Tarjetas al 100% del viewport sin desbordes.
  3. **Móvil Grande / Android (412x915 - Pixel 7):**
     - Ancho de ventana: 412px | Ancho de scroll: 406px | Desborde horizontal: **CERO**.
  4. **Tablet Vertical (768x1024 - iPad Portrait):**
     - Ancho de ventana: 768px | Ancho de scroll: 762px | Desborde horizontal: **CERO**.
     - Grid de 2 columnas fluido y Bento balanceado.
  5. **Tablet Horizontal (1024x768 - iPad Landscape):**
     - Verificación de redimensionamiento nativo: Desborde horizontal: **CERO**.
  6. **Laptop Compacta (1280x800):**
     - Ancho de ventana: 1280px | Ancho de scroll: 1274px | Desborde horizontal: **CERO**.
  7. **Desktop Estándar (1440x900):**
     - Ancho de ventana: 1440px | Ancho de scroll: 1434px | Desborde horizontal: **CERO**.
     - Sidebar persistente con badges reactivos de contadores en tiempo real.
- **Evidencias Registradas:**
  - Capturas archivadas en `capturas/96_responsive_multidispositivo/` (`01_movil_375x667_iphone_se.png` a `07_desktop_1440x900.png`).

---

## [03:45 AM] - CIERRE BLOQUE 5: AUDITORÍA DE MÓDULOS ESPECIALES
- **Módulo de Despachos en Bodega (`Consultas_Bodega.gs` + `Views_Bodega_*.html`):**
  - Auditoría de endpoint `listarDespachosBodega`: Verificación de DTO restringido por seguridad (coordenadas GPS `latitud`/`longitud` y teléfono personal del cliente totalmente suprimidos).
  - Auditoría de preferencias de correo: Verificación exitosa de conmutación de `obtenerPreferenciaBodega` y `guardarPreferenciaBodega(true)`.
  - Captura archivada en `capturas/95_modulos_especiales/01_bodega_view.png`.
- **Frecuencias y Espectro RF Stitch 3 Colores (`Modulo_Frecuencias.gs` + `Views_Frecuencias_*.html`):**
  - Auditoría del motor de espectro RF sobre 399 nodos de infraestructura activos:
    - Nodo crítico detectado: `TORRE PLAYON` (32 APs, 11 colisiones rojas, 8 advertencias naranjas).
    - Nodo crítico detectado: `TORRE ANDES` (26 APs, 13 colisiones rojas, 4 advertencias naranjas).
    - Nodo crítico detectado: `TORRE CERRO ARMAS` (21 APs, 9 colisiones rojas, 2 advertencias naranjas).
  - Verificación del canvas SVG con código de 3 colores (Verde = Óptimo, Amarillo/Naranja = Advertencia, Rojo = Solapamiento/Conflicto).
  - Captura archivada en `capturas/95_modulos_especiales/02_frecuencias_spectrum.png`.
- **Centro de Notificaciones In-App (`Notificaciones.gs` + `UI_CentroNotificaciones.html`):**
  - Verificación de la campana superior y panel modal con 10 notificaciones activas clasificadas por tipología (`AGENDA`, `AUDITORIA`, `DESPACHO`).
  - Verificación de seguridad: `ENVIAR_CORREOS_REALES = false` activo, evitando saturación de cuotas de Gmail en Google Workspace durante pruebas.
  - Captura archivada en `capturas/95_modulos_especiales/03_panel_notificaciones.png`.

---

## [02:30 AM] - CIERRE BLOQUE 4: AUDITORÍA CRUD BOTÓN POR BOTÓN Y BASE DE DATOS GOOGLE SHEETS
- **Ciclo de Vida Completo E2E Probado en Vivo con Ticket `INT-0013`:**
  1. `CREATE`: Creación exitosa mediante `crearTicket` con validación estricta de actividad (`ACT-0027` exclusiva para `INTERNO`). Registro inmediato en hoja `Tickets`.
  2. `PROGRAMAR`: Transición de `CREADO` a `PROGRAMADO` asignando cuadrilla `TEC-0001` (Alfer Mauricio González) para la fecha 2026-11-05 09:00. Detección automática de zona (`BARBOSA`). Registro inmutable append-only en hoja `Asignaciones`.
  3. `ATENCIÓN EN CAMPO`: Ejecución técnica y envío a auditoría mediante `marcarComoAuditar` con horario 09:15 - 11:30. Estado actualizado a `AUDITAR`.
  4. `RECHAZO EN AUDITORÍA CON RETORNO A PROGRAMADO`: Auditoría de calidad rechaza por soporte físico incompleto vía `rechazarTicketJefe`. El ticket retorna limpiamente a `PENDIENTE_REPROGRAMACION` preservando la cuadrilla y trazabilidad.
  5. `RE-ATENCIÓN TRAS SUBSANACIÓN`: Técnico reenvía a auditoría con `marcarComoAuditar`. Estado retorna a `AUDITAR`.
  6. `APROBACIÓN FINAL Y CIERRE`: Certificación mediante `aprobarTicketJefe`. Estado final `CERRADO` (0 puntos asignados conforme a la regla de negocio para tickets internos).
- **Verificación Directa en Base de Datos Google Sheets (`BD TICKETS`):**
  - Hoja `Tickets`: Fila `INT-0013` verificada en estado `Cerrado` con fecha de actualización y usuario auditor.
  - Hoja `Asignaciones`: Múltiples filas inmutables registradas cronológicamente sin ninguna sobreescritura de datos históricos.
  - Hoja `Registro_Cambios`: Trazabilidad completa con sellos de tiempo, usuarios y estados transitados.
- **Auditoría de Catálogos Administrativos (7 Entidades):**
  - Consulta paginada (10 regs/pág) y memoizada en 0 ms:
    - `Clientes`: 1,274 registros en base de datos.
    - `Escuelas`: 1,593 registros en base de datos.
    - `Infraestructura`: 410 registros en base de datos.
    - `Materiales`: 531 registros en base de datos.
    - `Actividades`: 27 registros en base de datos.
    - `Tecnicos`: 12 técnicos activos.
    - `Usuarios`: 9 usuarios con control RBAC.
- **Evidencias Registradas:**
  - Capturas archivadas en `capturas/94_crud_sheets_verificacion/` (`00_sheets_overview.png` a `42_admin_actividades.png`).

---

## [01:15 AM] - CIERRE BLOQUES 2 Y 3: CONCURRENCIA, REGLA APPEND-ONLY, RBAC Y DTOS
- **Robustecimiento de Concurrencia con `LockService` (`Core.gs`):**
  - `conLock_` refactorizado utilizando `l.tryLock(30000)` con manejo elegante de excepciones y liberación garantizada en bloque `finally { try { l.releaseLock(); } catch (_) {} }`.
  - Verificación del 100% de operaciones mutantes (`append_`, `update_`) en `Admin.gs`, `Consultas_Bodega.gs`, `Programacion.gs`, `Tickets_CicloVida.gs` y `Tickets_Operaciones.gs` ejecutadas bajo candado de script.
- **Garantía Inmutable de la Regla Append-Only en `Asignaciones`:**
  - Inspección exhaustiva de código: CERO sentencias de eliminación (`deleteRow`, `clear`, o `update_('Asignaciones')`).
  - La hoja `Asignaciones` opera estrictamente mediante inserciones (`append_('Asignaciones', ...)`), garantizando la auditoría pericial histórica.
- **Control de Acceso Basado en Roles (RBAC) y Seguridad en Backend:**
  - Inclusión del rol `PROGRAMACION` en los endpoints de transición operativa `marcarComoAuditar` y `rechazarTicketJefe` en `Tickets_CicloVida.gs`.
  - Blindaje de proyección de datos DTO en `Consultas_Tickets.gs` para el rol `BODEGA`: coordenadas GPS y teléfonos personales filtrados como cadenas vacías.
- **Evidencias Registradas:**
  - Capturas archivadas en `capturas/93_concurrencia_rbac_dtos/` (`01_mesa_tickets.png` a `13_after_xdotool_click.png`).

---

## [00:05 AM] - CIERRE BLOQUE 1: REFACTORIZACIÓN Y MODULARIZACIÓN ESTRUCTURAL (<800L)
- **Modularizaciones Quirúrgicas por Violación / Proximidad al Límite de 800L:**
  1. `Views_Frecuencias_Nodos.html` (796L) desacoplado en:
     - `Views_Frecuencias_Nodos.html` (261L): Markup declarativo de shell y modales SVG del analizador RF.
     - `Views_Frecuencias_Logica.js.html` (539L): Controlador operativo del espectro RF, cálculo de azimut, canvas y conflictos de canal.
  2. `Core.gs` (775L) desacoplado en:
     - `Core.gs` (386L): Configuración global, workflow, constantes, entrypoints (`doGet`, `ejecutarApi`, `include`) y motor ORM (`rows_`, `append_`, `update_`, `conLock_`).
     - `Seguridad_Sesion.gs` (404L): Autenticación, sesión, tokens HMAC-SHA256, RBAC declarativo, OTP y auditoría de cambios (`audit_`, `auditoria`).
  3. `Views_Bodega_Vista.html` (770L) desacoplado en:
     - `Views_Bodega_Vista.html` (232L): Shell HTML, badges Bento y modales de reporte de falta de material.
     - `Views_Bodega_Logica.js.html` (557L): Controlador operativo de alistamiento, agregación por cuadrilla, filtros temporales y sincronización de preferencias.
- **Auditoría de Inclusión y Anti-Colisión:**
  - `Index.html` actualizado incorporando los módulos desacoplados manteniendo orden de dependencias.
  - Validación con Node.js AST/parser: CERO errores de sintaxis en los 52 archivos del proyecto.
  - Auditoría de longitud: El archivo más grande del proyecto ahora tiene 715 líneas (`FormEsquemas_Tickets.js.html`). 100% de los archivos cumplen la regla estricta (<800L).
- **Despliegue y Validación en Vivo:**
  - Desplegado a Google Apps Script vía `clasp push --force` (52 archivos) y versión @32.
  - Smoke test transversal en navegador Chrome (CDP puerto 9222) navegando en vivo por las 6 vistas principales.
  - Evidencias capturadas y archivadas en `capturas/92_modularizacion_core_bodega/`.

---

## [23:12 PM] - ARRANQUE DEL TURNO NOCTURNO (FASE AUTÓNOMA ACTIVADA)
- **Orden de Arranque Recibida:** `INICIAR_TURNO_NOCTURNO`.
- **Entorno Inicial:**
  - Repositorio Git local inicializado para respaldo de seguridad y control de versiones atómico.
  - Sincronización Clasp verificada (49 archivos en Apps Script).
  - Google Chrome activo en `DISPLAY=:0.0` (puerto 9222 CDP) con sesión de Google activa en Google Sheets y Web App `/dev`.
  - `.gitignore` configurado.
