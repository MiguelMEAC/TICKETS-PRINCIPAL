# AGENTS.md — Reglas del Sistema de Gestión de Tickets

## ⚡ REGLA SUPREMA: PRUEBAS EN NAVEGADOR OBLIGATORIAS TRAS CADA CAMBIO O MODIFICACIÓN

Ahora que se cuenta con acceso al navegador web (`chrome-devtools` / subagentes de navegación):
**CADA CAMBIO O MODIFICACIÓN** que se realice en el código (frontend o backend) TIENE OBLIGATORIAMENTE que ingresar al navegador y realizar pruebas funcionales completas.

### Protocolo de Ejecución Obligatorio:
1. **Despliegue a GAS (`clasp push`):**
   - Siempre que se edite un archivo `.gs` o `.html`, sincronizar inmediatamente con `npx @google/clasp push --force`.
2. **Ingreso Inmediato al Navegador:**
   - Usar `chrome-devtools` para acceder a la URL de desarrollo de la Web App:
     `https://script.google.com/macros/s/AKfycbyBY1nud0r6oTbKxFbMqVs4EboXmFZf5nkysQT1o07m/dev`
   - Si la página ya está abierta, recargar con `ignoreCache: true` para tomar la versión actualizada.
3. **Smoke Test Transversal Obligatorio (Anti-Visión de Túnel):**
   - PROHIBIDO probar únicamente el botón o componente modificado.
   - En toda prueba de navegador tras un cambio, es OBLIGATORIO recorrer transversalmente las 4 vistas principales:
     1. **Mesa de Tickets** (verificar carga de tarjetas por defecto).
     2. **Programación & Agenda** (verificar vistas Bento/Tarjetas y Kanban).
     3. **SmartHub Cuadrillas** (verificar estado y cuadrillas).
     4. **Auditoría & Cierres** (verificar tickets atendidos).
   - Simular el flujo real del usuario (clic en botones, modales, Mini-Mapa, copiado de teléfono).
   - Inspeccionar los mensajes de consola (`list_console_messages`) exigiendo CERO errores (`SyntaxError`, `TypeError`, `ReferenceError`).
4. **Captura y Registro de Evidencia Organizado por Carpetas:**
   - Tomar captura de pantalla de la interfaz con `take_screenshot` usando rutas absolutas dentro del workspace.
   - **OBLIGATORIO:** Las capturas NUNCA se guardan sueltas en la raíz de `capturas/`. CADA CAMBIO O TAREA DEBE TENER SU PROPIA SUBCARPETA numerada y temática dentro de `capturas/` (ej: `capturas/65_tarjetas_sencillas_unificadas/`, etc.) para auditoría visual ordenada paso a paso.
5. **Cero Suposiciones:**
   - Ninguna tarea se reporta como finalizada sin haber sido verificada visual y funcionalmente en el navegador en vivo.

---

## 🔒 REGLAS DE ARQUITECTURA Y ESTÁNDARES OPERATIVOS INMUTABLES

### 1. Estándar de Tarjeta Sencilla (Diseño Único y Ligero):
- El diseño oficial, canónico y preferido por el usuario es la **tarjeta sencilla de alta densidad** (píldora con código, badges compactos de prioridad y tipo de entidad, nombre de cliente/actividad, cuadrilla asignada compacta, botón interactivo in-app de Mini-Mapa Leaflet `📍 lat, lng 🗺️`, botón para copiar teléfono, badge de estado, puntos y botones de acción contextuales).
- PROHIBIDO crear tarjetas monstruosas, pesadas o sobrediseñadas con pods gigantes.
- [UI_TicketCard.html](file:///c:/Users/OCA/Documents/PROGRAMACION/SistemaGestionTickets/SistemaGestionTickets%20PRINCIPAL/UI_TicketCard.html) es la **única fuente de verdad** universal para todas las vistas (Mesa de Tickets, Programación Bento, Programación Kanban, SmartHub).

### 2. Persistencia Obligatoria del Modo de Vista (Tarjetas por Defecto):
- En la Mesa de Tickets y en Programación, la vista por defecto **DEBE SER SIEMPRE `'tarjetas'`**.
- En la inicialización de estado en JavaScript (`dashboardTicketsState`), la lectura de `localStorage.getItem('teleops_dashboard_view_mode') || 'tarjetas'` es **estrictamente obligatoria**.
- PROHIBIDO escribir `vistaModo: 'tabla'` en duro en el estado inicial.

### 3. Regla Anti-Colisión de Identificadores en Ámbito Global de GAS:
- En Google Apps Script todos los `<script>` incluidos mediante `<?!= include(...) ?>` comparten el objeto global `window`.
- **TERMINANTEMENTE PROHIBIDO** declarar variables o constantes (`const ... =` o `let ... =`) en la raíz de cualquier archivo con nombres que coincidan con funciones globales existentes (ej: `sanearFechaProgUI_`, `sanearHoraProgUI_`). Esto causa un `Uncaught SyntaxError` fatal que silencia y destruye la vista completa. Los utilitarios deben consumirse directamente desde [App_Core.js.html](file:///c:/Users/OCA/Documents/PROGRAMACION/SistemaGestionTickets/SistemaGestionTickets%20PRINCIPAL/App_Core.js.html).

### 4. Cohesión Arquitectónica por Dominio (27 Módulos de Runtime y Motor `~1ms`):
- Se elimina la antigua restricción artificial de 800 líneas por archivo. La arquitectura canónica se organiza en **27 módulos de runtime cohesivos por dominio** (**9 `.gs` + 18 `.html`**, con **17 `include()`** en `Index.html`), manteniendo `Migraciones_Historicas.gs` archivado en `tools/migraciones/` fuera del runtime de Apps Script para minimizar parseo V8 e `HtmlService.createHtmlOutputFromFile()`.
- El rendimiento sigue el presupuesto estricto **`~1ms` UI** (`window.TeleOpsStore` multi-dominio SWR en RAM + `localStorage` + `optimisticMutate` + `window.TeleOpsPerf`) y **indexación O(1)** en backend (`obtenerIndiceFilasO1_`, `leerFilaPorIdO1_`, `tableCachedO1_`, `obtenerDeltaSync`; **0** llamadas `readTable_(` / `getDataRange(` en los 9 `.gs`) con bloqueos micro-atómicos `conLock_()` sin efectos secundarios dentro del candado.
- Todo cambio visual atraviesa la **Regla de las 3 Pasadas del Crítico Interno** (Desktop `1440px` + Móvil `390px`, 0 barras horizontales, paleta corporativa `#0B132B` / `#FF5E14` / `#00A8E8` / `#F4F6F9`, utilidades `.max-sm:hidden` y objetivos táctiles `min-h-[44px] min-w-[44px]`).

### 5. Prohibición Terminante de Scripts `.cjs`:
- PROHIBIDO terminantemente crear o ejecutar archivos `.cjs` o scripts Node temporales en el workspace. Toda interacción, depuración e inspección se realiza a través de las herramientas nativas y MCPs (`chrome-devtools`, PowerShell con clasp.cmd / npm.cmd / npx.cmd).

---

### Comando Canónico de Acceso al Navegador (Edge Debug):
Para iniciar la sesión de depuración en puerto 9222:
```powershell
& "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" --remote-debugging-port=9222 --remote-allow-origins=* --user-data-dir="$env:TEMP\edge-debug" "https://script.google.com/macros/s/AKfycbyBY1nud0r6oTbKxFbMqVs4EboXmFZf5nkysQT1o07m/dev"
```

Para la guía completa de arquitectura y reglas operativas, consultar [README.md](file:///c:/Users/OCA/Documents/PROGRAMACION/SistemaGestionTickets/SistemaGestionTickets%20PRINCIPAL/README.md) y [docs/PENDIENTES.md](file:///c:/Users/OCA/Documents/PROGRAMACION/SistemaGestionTickets/SistemaGestionTickets%20PRINCIPAL/docs/PENDIENTES.md).
