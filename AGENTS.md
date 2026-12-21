# AGENTS.md — Reglas del Sistema de Gestión de Tickets

## ⚡ REGLA OPERATIVA SUPREMA: EFICIENCIA MÁXIMA, CERO SOBREPENSAMIENTO Y PROTOCOLO QUIRÚRGICO

1. **PROHIBIDO TOMAR EVIDENCIAS / CAPTURAS EN CHROME AUTOMÁTICAMENTE:**
   - No generar capturas de pantalla (`take_screenshot`) ni guardar carpetas de evidencia gráfica en cada cambio.
   - El navegador solo se abrirá bajo petición explícita del usuario para inspección visual puntual.
   - Prohibido volcar árboles DOM masivos o imágenes Base64 al contexto del agente.

2. **VALIDACIÓN PRIMARIA RÁPIDA (CLI FIRST):**
   - La verificación de integridad se hace mediante sintaxis, pruebas por consola y puertas CLI (`npm.cmd run typecheck`, etc.) que tardan segundos y consumen mínimos tokens.

3. **ÚNICA IMPLEMENTACIÓN DE PRODUCCIÓN PARA USUARIOS:**
   - **Deployment ID Oficial:** `AKfycby_X4bT2HQ1S3m6lN8Bu98tHiU7kMUgQd6Vr5i3nBBEvHX-bLPd5I7ubFpFq604Abl_BA`
   - **URL Oficial:** `https://script.google.com/macros/s/AKfycby_X4bT2HQ1S3m6lN8Bu98tHiU7kMUgQd6Vr5i3nBBEvHX-bLPd5I7ubFpFq604Abl_BA/exec`
   - NUNCA crear implementaciones nuevas. Toda actualización debe actualizar estrictamente este ID:
     `npx.cmd @google/clasp deploy -i AKfycby_X4bT2HQ1S3m6lN8Bu98tHiU7kMUgQd6Vr5i3nBBEvHX-bLPd5I7ubFpFq604Abl_BA -d "<descripcion>"`

4. **LECTURA Y EJECUCIÓN QUIRÚRGICA (CERO ARQUEOLOGÍA DE GIT):**
   - **PROHIBIDA LA ARQUEOLOGÍA DE GIT:** Prohibido ejecutar `git log`, `git diff` de versiones antiguas (ej. v107..v129), `git show` o inspeccionar `CHANGELOG.md` para buscar causas o soluciones. Trabaja exclusivamente sobre el código actual del working tree.
   - **Grafo Local Primero (`docs/CODEBASE_GRAPH.json`):** Antes de buscar en archivos grandes, consultar el grafo con `.\tools\buscar_grafo.ps1 <termino> [-Tipo all|fn|rpc|sheet|store]` (nunca leer `docs/CODEBASE_GRAPH.json` entero). Tras cambios estructurales (nuevas funciones, RPCs, hojas o dominios SWR), regenerar con `.\tools\generar_grafo.ps1`.
   - Uso de `Select-String` y lecturas acotadas (`read_file <= 60` líneas). Prohibido leer archivos enteros innecesariamente.
   - Flujo directo y obligatorio de 5 pasos: **Localizar → Leer solo la función afectada → Editar → `node --check` → `clasp push` / `deploy`**.
   - Resolver cambios de forma atómica y directa sin invocar subagentes innecesarios.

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
