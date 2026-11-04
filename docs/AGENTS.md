# AGENTS.md — Orquesta Óptima de Refactorización y Guía de IA
# Proyecto: Sistema de Gestión de Tickets (Apps Script + Sheets)

## ⚡ REGLA ABSOLUTA DE LA ORQUESTA (Guardar siempre en memoria)
0. **REGLA SUPREMA: PRUEBAS EN NAVEGADOR OBLIGATORIAS TRAS CADA CAMBIO O MODIFICACIÓN:**
   Ahora que se cuenta con acceso al navegador web (`chrome-devtools` / subagentes de navegación), para **CADA CAMBIO O MODIFICACIÓN** que se realice en el código (frontend o backend):
   - Sincronizar inmediatamente a GAS con `clasp push --force`.
   - Ingresar a la Web App en el navegador (`https://script.google.com/macros/s/AKfycbyBY1nud0r6oTbKxFbMqVs4EboXmFZf5nkysQT1o07m/dev`).
   - **Smoke Test Transversal Obligatorio:** PROHIBIDO probar únicamente el componente tocado. Se deben recorrer transversalmente las 4 vistas principales: Mesa de Tickets, Programación, SmartHub y Auditoría.
   - **Tarjetas Sencillas Universal:** El estándar único de tarjeta es el diseño sencillo de alta densidad (código, badges compactos, Mini-Mapa in-app, copiado de teléfono, acciones). Prohibido sobrediseñar con pods gigantes. UI_TicketCard.html es la fuente de verdad.
   - **Persistencia de Vista:** El modo predeterminado es siempre `'tarjetas'`. Obligatorio inicializar leyendo `localStorage.getItem(...) || 'tarjetas'`.
   - **Anti-Colisión Global:** Prohibido declarar `const`/`let` con nombres de funciones globales en la raíz de `<script>`.
   - Tomar capturas de pantalla de evidencia en subcarpetas temáticas numeradas (`capturas/XX_.../`).
   - Jamás dar por finalizado un cambio sin haberlo probado en vivo en el navegador. Exigir 0 errores en consola.
1. **CEREBRO ÚNICO = AGY LOCAL (Antigravity):** toda consulta al cerebro se hace SOLO con `tools/antigravity.ps1` → `C:\Users\Lenovo\.gemini\bin\agy.exe` (local). Prohibido usar el `gemini` CLI de npm (no autenticado) y prohibido usar los modelos `google/gemini-*` de OpenCode como cerebro. El CLI `gemini` NO se usa.
1. **Gemini 3.8 Flash High PIENSA, LEE y ESPECIFICA:** es el único cerebro. Tiene acceso de LECTURA sobre el código línea por línea. Analiza, decide el cambio que toca y **escribe textualmente QUÉ tiene que escribirse** (bloque de código exacto, archivo y ubicación). **Nunca toca los archivos ni ejecuta comandos: solo dicta.** Su herramienta RunCommand está denegada: solo puede usar lectura de archivos.
2. **OpenCode COORDINA:** solo habla, envía el contexto y el código a revisar a Gemini (`tools/antigravity.ps1 -Model "gemini-3.8-flash-high"`), recibe las indicaciones exactas y **las reparte a los subagentes** para que trabajen. No piensa, no decide ni edita nada propio.
3. **TODA decisión y TODO código a escribir lo dicta Gemini 3.8 Flash High.** Los subagentes (explorer, architect, worker, reviewer) SOLO ejecutan y transcriben lo que el cerebro determina, sin interpretar, corregir ni improvisar.

### Reglas técnicas del wrapper (evitar fallos conocidos)
- El prompt NO debe contener comillas dobles `"`: PowerShell 5.1 las rompe al invocar `agy.exe` y el argumento llega cortado. Usar comillas simples o texto sin comillas.
- Si `agy` devuelve `denied_actions: RunCommand` y respuesta vacía: el modelo intentó ejecutar un comando. Reenviar el prompt instruyendo que use SOLO la herramienta de lectura de archivos.
- Ante `503 UNAVAILABLE` (saturación de Google): máximo 1 reintento en el mismo modelo; si vuelve a fallar, saltar INMEDIATAMENTE al siguiente de la **Cadena de Respaldo del Cerebro** (abajo). Nunca reintentar en bucle el mismo modelo caído.

### 🧠 Cadena de Respaldo del CEREBRO (modelos pagos de alto nivel en `agy`)
Orden de fallo → siguiente. Declarar explícitamente el cambio de modelo antes de continuar.
1. `gemini-3.8-flash-high` ← PRINCIPAL (Gemini 3.8 Flash High)
2. `gemini-3.8-flash-medium`
3. `claude-opus-5-5-high`
4. `claude-opus-5-5-medium`
5. `claude-sonnet-5-5-high`
6. `claude-sonnet-5-5-medium`
7. `claude-opus-5-5-low`
8. `claude-sonnet-5-5-low`
9. `gemini-3.8-flash-low`
10. `gpt-oss-120b-medium` ← último recurso

Si TODOS fallan → detenerse y reportar el bloqueo al usuario (no inventar resultados).

## Meta Suprema
Modularizar la aplicación monolítica actual (`Code.gs`, `JS.html`) en archivos orientados a dominio, sin romper el despliegue ni la interfaz web, manteniendo el costo de tokens de pago al mínimo y garantizando la robustez operacional.

---

## 1. Reglas de Negocio INMUTABLES
1. **LockService:** Absolutamente toda escritura o actualización en Sheets DEBE envolverse en `LockService.getScriptLock()` con su respectivo `try/catch/finally` y `lock.releaseLock()`.
2. **Historial Inmutable:** La hoja `Asignaciones` es de tipo *append-only*. Jamás se deben crear funciones que actualicen o eliminen registros históricos.
3. **Serialización:** Todo envío de datos que contenga fechas desde Sheets hacia el frontend (`JS.html`) debe pasar obligatoriamente por la función `serializarParaCliente_()`.
4. **Despliegue:** En Apps Script no existen los imports/exports de ES6. Toda función en los nuevos archivos `.gs` estará en el ámbito global. El frontend debe unificarse en el contenedor principal usando `<?!= include('NOMBRE_ARCHIVO'); ?>`.
5. **Privacidad de Datos:** Nunca enviar IDs de hojas de cálculo de producción, tokens o claves API a los modelos externos.
6. **Puntos Oficiales Certificados en Auditoría:** En los modales de aprobación de auditoría (`Views_Auditoria.html`), los puntos jamás deben ser un input libre o modificable. Se heredan automáticamente de la tipificación oficial (`Actividades.valor`).
7. **Rechazo Operativo con Devolución a Programación:** Todo rechazo en auditoría (`rechazarTicketJefe`) debe regresar el ticket al estado `Programado`, registrar obligatoriamente motivo y evidencias con evento `RECHAZO_AUDITORIA`, preservar los técnicos asignados y desplegar el banner de advertencia en el tablero de Programación.
8. **Renderizado de Materiales:** La visualización de materiales nunca debe truncar descripciones con `.truncate` de una sola línea; debe permitir multi-línea con `flex-wrap: wrap` y admitir tanto arreglos JSON estructurados como texto plano separado por comas (`materialesHtml`).

---

## 2. Arquitectura de Orquestación (Antigravity + OpenCode)

La orquesta opera bajo un patrón **Hub-and-Spoke / Cerebro-Broker**:

```text
   ┌──────────┐
   │  USUARIO │  Entrega la solicitud / requerimiento
   └────┬─────┘
        │
        ▼
   ┌───────────────────────┐
   │  OpenCode (BROKER)    │  Recibe la tarea, la envía al cerebro
   │  / ejecutor           │  y despacha subagentes según el plan
   └────┬──────────────────┘
        │  tools/antigravity.ps1 -Prompt "..." -Model gemini-3.8-flash-high
        ▼
   ┌──────────────────────────────────────────────┐
   │  Antigravity — gemini-3.8-flash-high (CEREBRO) │
   │  Planifica, descompone y retorna PLAN JSON   │
   └────┬─────────────────────────────────────────┘
        │  OpenCode interpreta el plan y reparte el trabajo
        ▼
   ┌──────────────────────────────────────────────┐
   │  SUBAGENTES / WORKERS (OpenCode)              │
   │  explorer  → Mapea dependencias y código      │
   │  architect → Diseña estructura y concurrencia │
   │  worker    → Aplica modificaciones de código  │
   │  reviewer  → Valida sintaxis y reglas         │
   └────┬─────────────────────────────────────────┘
        │  Consolidación de resultados
        ▼
   ┌──────────┐
   │  USUARIO │  Recibe el resultado verificado
   └──────────┘
```

### Separación de Responsabilidades:
1. **El Cerebro decide:** Antigravity (`gemini-3.8-flash-high`) planifica y estructura. Es estrictamente de **SOLO LECTURA**. Nunca edita archivos ni ejecuta comandos directamente. Todo prompt hacia el cerebro debe incluir: *"NO ejecutes ningún comando, ni uses tools, ni llames a RunCommand. Solo RESPONDE con TEXTO."*
2. **El Broker despacha:** OpenCode coordina el flujo, invoca herramientas y gestiona subagentes.
3. **Los Workers ejecutan:** Aplican cambios de forma disjunta (un archivo por worker a la vez) respetando las reglas inmutables.

---

## 3. Roles de Agentes y Criterio de Asignación

| Agente | Modelo Primario | Modo | Responsabilidad |
| :--- | :--- | :--- | :--- |
| **`orchestrator`** | `kimi-code-plan-global/kimi-for-coding` | Primario | Dueño del plan general, comunicación con el usuario y control de calidad final. |
| **`explorer`** | `opencode/longcat-2.5-preview-free` | Subagente | Inspección y mapeo de dependencias, firmas y flujos (solo lectura). |
| **`architect`** | `opencode/nemotron-3.5-lightning-free` | Subagente | Diseño estructural de nuevos módulos y auditoría de riesgos de concurrencia. |
| **`worker`** | `opencode/mimo-v2.6-flash-free` | Subagente | Implementación de código y pruebas sintácticas (único con permiso de escritura). |
| **`reviewer`** | `opencode/ling-3.1-flash-free` | Subagente | Verificación independiente de sintaxis y cumplimiento de reglas inmutables. |

### Árbol de Decisión:
* ¿Es descubrimiento o búsqueda de referencias? → `explorer`.
* ¿Es diseño estructural o plan físico previo a codificar? → `architect`.
* ¿Es creación o edición de código? → `worker`.
* ¿Es control de calidad y revisión de reglas? → `reviewer`.
* La coordinación y consolidación nunca se delega: la realiza el `orchestrator`.

---

## 4. Política de Failover de Modelos

El Orquestador NUNCA debe quedarse en bucle reintentando un modelo cuyo endpoint está caído, saturado o inaccesible. Ante errores de este tipo, actúa con autonomía: **descarta temporalmente ese modelo y reasigna la tarea al siguiente modelo del pool**.

### Disparadores de failover
Considera "modelo no disponible" ante cualquiera de estos:
- `Upstream request failed: Endpoint is unavailable`
- Errores 5xx / 429 / timeouts de proveedor o lentitud excesiva del subagente.
- `Error from provider (Console)` o restricciones del proveedor.
- "Subagent failed" sin causa imputable a los archivos del proyecto.

### Regla de reintentos
- **Máximo 1 reintento** en el MISMO modelo. Si vuelve a fallar o se cancela por lentitud, marcar ese modelo como **no disponible para esta sesión** y saltar al siguiente del pool.
- Antes de reanudar tras una cancelación, verificar el estado real de los archivos con búsqueda (`grep`) para no repetir tareas.
- Nunca reintentar en bucle con el mismo endpoint caído.
- Declarar explícitamente el cambio de modelo antes de continuar.
- Si TODOS los modelos del pool fallan, detener y reportar el bloqueo al usuario (no inventar resultados).

### Cadenas de Respaldo por Rol
- **orchestrator**: `kimi-for-coding` → `opencode/exo-free` → `deepseek/deepseek-v4-pro` → `google/gemini-3.8-flash` → `opencode/big-pickle`
- **architect**: `nemotron-3.5-lightning-free` → `opencode/exo-free` → `deepseek/deepseek-v4-pro` → `google/gemini-3.8-flash` → `opencode/big-pickle`
- **explorer**: `longcat-2.5-preview-free` → `opencode/exo-free` → `google/gemini-flash-lite-latest` → `opencode/space-bunny-free`
- **worker**: `mimo-v2.6-flash-free` → `opencode/exo-free` → `deepseek/deepseek-v4-pro` → `google/gemini-3.8-flash` → `opencode/space-bunny-free`
- **reviewer**: `ling-3.1-flash-free` → `opencode/exo-free` → `opencode/space-bunny-free` → `google/gemini-flash-lite-latest`

### Pool completo verificado
`opencode/exo-free`, `opencode/space-bunny-free`, `opencode/big-pickle`, `opencode/muse-spark-1.3-contributor-free`, `deepseek/deepseek-v4-pro`, `deepseek/deepseek-flash`, `google/gemini-3.8-flash`, `google/gemini-flash-lite-latest`, `google/gemma-4-31b-it`, `kimi-code-plan-global/k3-256k`.

---

## 5. Wrapper Headless de Antigravity (`tools/antigravity.ps1`)

Invocación desde OpenCode para consultar al cerebro:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/antigravity.ps1 `
  -Prompt "<consulta o tarea>" -Model gemini-3.8-flash-high -Format json -Timeout 300s
```
* Ejecutable: `C:\Users\Lenovo\.gemini\bin\agy.exe` (o `agy` si está en PATH).
* El cerebro **nunca se ejecuta con `-SkipPermissions`**. Se le pide responder solo en texto estructurado.
* Si `agy` no responde en el timeout, el wrapper devuelve `{"status":"TIMEOUT"}`; en ese caso, continuar con los subagentes normales y avisar al usuario.

---

## 6. Gate de Validación y Regla de Paralelismo

### Gate de Validación antes de `clasp push`:
```
@worker (implementa) → @reviewer (reglas + sintaxis) → 🧠 GEMINI (veredicto final)
        → APROBACIÓN DEL USUARIO → clasp push → documentación
```
* Cualquier hallazgo **CRÍTICO** bloquea el despliegue hasta corregirse.
* 🧠 Gemini valida que R1-R5 se cumplan y emite su `VEREDICTO`.

### Regla de Paralelismo de Workers:
* Lanzar N workers en paralelo **SOLO cuando sus conjuntos de archivos sean estrictamente disjuntos**:
  - `W1 · BACKEND`: archivos `*.gs`
  - `W2 · FRONTEND`: archivos `*.html` de vista (`Admin.js.html`, `Operaciones.js.html`, etc.)
  - `W3 · COMPONENTES`: módulos aislados (`TicketForm.js.html`, `FormKit.js.html`)
* Si dos workers comparten **un solo archivo**, deben ejecutarse estrictamente **en serie**.

---

## 7. Regla de Cierre de Tanda
Al terminar CUALquier tanda de cambios de código, el Orquestador debe:
1. Ejecutar `clasp push` para subir los archivos al proyecto de Apps Script (para que el usuario pueda probar).
2. Documentar los cambios (actualizar `README.md` y `docs/PENDIENTES.md`).
No se da por cerrada una tanda hasta cumplir ambos pasos.

---

## 8. 🔄 FLUJO OBLIGATORIO POR FASE (aprobado por el usuario)
Cada fase sigue SIEMPRE este ciclo completo, sin saltar pasos:

```
WORKERS ejecutan (transcriben lo dictado)
   → REVIEWER audita (solo lectura, hallazgos CRÍTICO/MEDIO/BAJO)
   → 🧠 GEMINI AUDITA LOS CAMBIOS (tools/antigravity.ps1)
        · Revisa el código REAL escrito en disco
        · Indica SI TODO QUEDÓ BIEN  → VEREDICTO: APTO
        · Si ALGO QUEDÓ MAL → dicta la CORRECCIÓN EXACTA
              → worker aplica corrección → reviewer re-audita
              → 🧠 Gemini re-audita hasta que todo quede BIEN
   → APROBACIÓN DEL USUARIO
   → ✅ FASE CERRADA → SE CONTINÚA CON LA SIGUIENTE FASE (permiso total)
   → clasp push + documentación (cierre de tanda)
```

Reglas clave de este flujo:
- **Gemini es el único que da el veredicto final de cada fase.** Ni OpenCode ni el reviewer lo aprueban: solo informan a Gemini.
- **Si Gemini detecta algo mal, NO se avanza de fase.** Se corrige lo que él dicte y se re-audita hasta `APTO`.
- **Ninguna fase inicia sin que la anterior esté cerrada con aprobación** (Gemini + usuario).
- El usuario otorgó **PERMISO TOTAL** para continuar automáticamente de una fase a la siguiente una vez cerrada la anterior.
- Ante el fin de cada fase, el Orquestador envía a Gemini el resumen de archivos tocados + su contenido para la auditoría.

---

## 9. 📚 LECCIONES APRENDIDAS (incidentes reales y sus soluciones)

### L-1 · `503 UNAVAILABLE` (saturación de Google)
Máximo **1 reintento** en el mismo modelo. Si vuelve a fallar → saltar a la Cadena de Respaldo.

### L-2 · `denied_actions: RunCommand`
El modelo intentó ejecutar un comando. **Reenviar** el prompt reforzando que solo tiene
herramienta de **lectura de archivos** y que NO debe ejecutar nada.

### L-3 · Codificación del stdout en CP850
El `response` de `agy` llega corrompido. Revertir con:
```powershell
$b = [System.Text.Encoding]::GetEncoding(850).GetBytes($j.response)
$fixed = [System.Text.UTF8Encoding]::new($false).GetString($b)
```

### L-4 · Comillas dobles rompen los argumentos (PowerShell 5.1)
`agy.exe` recibe el prompt cortado si contiene `"`. **Los prompts van SIN comillas dobles.**

**⚠️ ATENCIÓN:** esto aplica **TAMBIÉN cuando describes código** dentro del prompt. Si vas a
mencionar un atributo HTML o un string JS, **NO lo cites textualmente con comillas dobles**:
```powershell
# MAL — la " parte el argumento y agy.exe devuelve:
#   status: ERROR, "raw": "... unexpected argument ..."
onclick="confirmarVisitaUI('${x}', '${y}')"
# BIEN — descríbelo con palabras y comillas simples
el atributo onclick del boton llama a confirmarVisitaUI pasando el valor interpolado
```
**Cómo verificar antes de invocar** (chequeo obligatorio si el prompt es largo):
```powershell
$lines = [System.IO.File]::ReadAllLines($rutaScript, [System.Text.Encoding]::UTF8)
$inPrompt = $false
for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match "^\`$prompt = @'") { $inPrompt = $true; continue }
    if ($lines[$i] -match "^'@") { $inPrompt = $false; continue }
    if ($inPrompt -and $lines[$i].Contains('"')) { "L$($i+1): $($lines[$i].Trim())" }
}
```
Si imprime algo, **el prompt fallará**. Corrígelo antes de lanzar.
El síntoma en el JSON crudo es `{"status":"ERROR","raw":"... unexpected argument ..."}`
(con `status: ERROR`, no `SUCCESS`), y el error corta el prompt justo en la comilla doble.

### L-5 · ⚠️ `status: SUCCESS` con `response: ""` por agotamiento de presupuesto de salida
**Síntoma:** `STATUS: SUCCESS`, `response: ""`, `num_turns: 1`, pero `output_tokens` alto
y `thinking_tokens` casi igual al total (ej.: `out=15552` con `think=13958` → solo ~1.5K
tokens de respuesta real, insuficiente).
**Causa:** la petición pide dictar demasiados archivos de golpe. El modelo se queda
**pensando** y se le acaba el presupuesto antes de emitir el dictado.
**Solución:**
1. Subir el `-Timeout` (de 600s a 900s) — el tiempo no es el problema, el presupuesto sí.
2. Añadir al prompt: *"tu ultima ejecucion emitio N tokens pero response quedo VACIA;
   esta vez SER BREVE Y DIRECTO. NO razones de mas. Ve al grano y entrega el codigo."*
3. **Repartir la petición en partes más pequeñas** (2-3 archivos por invocación, no 4+).

### L-6 · 🪓 No pedir al cerebro que dicte código que YA existe en disco
**Regla de oro para archivos grandes.** Si hay que modificar un archivo existente grande
(p. ej. `Operaciones.js.html`, 53KB), **NUNCA** pedirle al cerebro que lo dicte entero:
duplica el tamaño de salida y provoca el fallo L-5.
En su lugar, que dicta **SOLO los archivos nuevos/completos** y **liste los NOMBRES** de
las funciones a eliminar. El Orquestador las **excisa determinísticamente por nombre con
conteo de llaves**, de modo que el resto del archivo quede **byte idéntico al original**.
Esto elimina el riesgo de corromper el código sobrante y reduce el consumo del cerebro.
**Ventaja añadida:** el reviewer solo debe verificar paridad de funciones + integridad
sintáctica de los archivos nuevos; el archivo excisado queda intacto por construcción.

### L-7 · 🐛 Doble bug del excisor de llaves (incidente Fase 3, 2 hallazgos del reviewer)
Al aplicar L-6, el excisor v1 falló y **el reviewer lo atrapó** (3 CRÍTICOS). Dos bugs
encadenados, ambos míos:

**(a) El regex no contemplaba `async function`.**
```powershell
# MAL  — solo coincide con "function X(" a inicio de línea
[regex]"(?m)^([ \t]*)function[ \t]+$([regex]::Escape($name))[ \t]*\("
# BIEN — contempla el modificador async opcional
[regex]"(?m)^([ \t]*(?:async[ \t]+)?function[ \t]+)$([regex]::Escape($name))[ \t]*\("
```
Consecuencia: excisó solo **2 de 9** (las síncronas) y dejó **7 duplicados en ámbito global**.
Como `Operaciones.js` se incluía DESPUÉS de los módulos nuevos, **gana la versión vieja**
→ regresión funcional visible: la vista "Tickets" quedaba **vacía** (la `renderizarFilasTickets`
nueva genera `<tr>` pero la `vistaConsultar` vieja los metía en un `<div class="admin-cards-grid">`).

**(b) El scanner de llaves no distingue literales regex de división.**
```js
.replace(/'/g, '%27')   // ← el scanner veía la ' dentro de la regex,
                         //   entraba en modo string y nunca cerraba
                         //   → "LLAVES NO BALANCEADAS" y NO excisaba
```
**Solución v2:** detectar literales regex **por contexto**. El `/` inicia regex si el token
anterior es un operador/puntuación (`(,=:[!&|?{};+-*%^~<>`), el inicio de expresión, o una
palabra clave (`return typeof new in of delete void case do else yield await instanceof`);
si el anterior es un operando (identificador, número, `]`, `)`) es **división**. Además el
literal regex necesita su propio estado, incluido el de **clase de caracteres** `[...]`
porque contiene `/` que NO cierra la regex.

**Lección de proceso:** después de corregir, **re-ejecutar la verificación de paridad**
y validar con `node --check`. Aquí el reviewer predijo correctamente *"tras la corrección
deben quedar 13 funciones"* y se cumplió exactamente (22 − 9 = 13).

### L-9 · 🚨 Falsas alarmas por parsing de salida de consola (2 veces en una misma sesión)
**Nunca deduzcas un hallazgo de un parseo fallido.** En la Fase 4 hice dos veces un
`clasp status | regex` para listar los archivos *tracked*, y **dos veces el parseo devolvió 0**
porque el carácter de caja `└─` llega mal codificado a PowerShell. Estuve a punto de reportar
como **CRÍTICO** que `Saneamiento.gs` no se iba a desplegar. Era **falso**: sí está trackeado.

**Regla:** si un parseo te da un resultado "imposible" o vacío donde esperabas datos,
**NO lo conviertas en un hallazgo**. Verifica con el método más simple posible — aquí:
```powershell
clasp status 2>&1 | Out-File -Encoding utf8 $tmp
Select-String -Path $tmp -Pattern 'Saneamiento'   # ← búsqueda literal, sin regex de caja
```
**Señales de alerta de que el parseo falló:** regex anidada con grupos `(?.s)...(...)` sobre
salida multilínea, caracteres Unicode de dibujo de caja, o un recuento que devuelve exactamente `0`.

### L-10 · 📦 `clasp status` debe ejecutarse con `workdir` en la raíz del proyecto
`clasp` resuelve el proyecto desde el directorio de trabajo. Ejecutado desde otro sitio da
`Project settings not found` y sale con código 1 — que **se parece a un error de autenticación
pero no lo es**. Siempre pasar `-WorkDir` (o `workdir:`) apuntando a la carpeta que contiene
`.clasp.json`.

### L-8 · 🔍 Reportar los números EXACTOS al reviewer
Cuando se corrige algo, el orquestador debe dar al reviewer la **cifra esperada**
(p. ej. "quedan 13 funciones", "se eliminan 393 líneas"). Así el reviewer puede
**confirmar o falsar** la corrección de un vistazo en vez de solo constatarla.
En Fase 3 esto detectó el duplicado residual de `vistaProgramar` de inmediato.

### L-12 · 🚦 Nunca verificar un archivo en PARALELO con quien lo escribe
En la Fase 5 lancé **en el mismo bloque** un worker que sobrescribía `Admin.js.html` (de 28
funciones a 0) y un chequeo propio que leía ese mismo archivo. Mi script leyó la **versión
vieja** y me devolvió `definida=1` para 10 constantes, lo que parecía un **CRÍTICO** (constantes
duplicadas en ámbito global = `SyntaxError` en tiempo de carga). Era **falso**: era el archivo
pre-escritura.

**Regla:** toda verificación de un archivo debe ejecutarse **DESPUÉS** de confirmar la escritura,
nunca en el mismo lote. Un subagente y un `shell` lanzados a la vez **sí compiten** — no son
disjuntos solo porque toquen "archivos distintos": el chequeo lee el que el worker escribe.
Esto **amplía la regla de paralelismo**: además de archivos disjuntos, se necesita que
**ninguna verificación lea lo que otro paso está escribiendo**.

### L-11 · 🚫 No inventes rutas de archivos en los prompts (ni nombres de carpetas)
Antes de darle al cerebro una ruta de referencia (mockups, ejemplos, docs), **verifícala en
disco**. En la Fase 5 escribí de memoria `admin_catalogos_maestros` y
`despacho_de_cuadrillas_movil` — **ninguna de las dos existe**. El cerebro pierde tiempo
buscando, o peor, inventa contenido basándose en algo que nunca leyó.

Peor aún: los nombres reales de las carpetas del showcase tienen **guiones bajos donde van
tildes** (`auditor_a_de_cierres_liquidaci_n_de_bonificaciones`), porque la codificación perdió
los caracteres acentuados al crearse. **No se pueden adivinar: hay que listarlos.**

```powershell
$nested = '...\stitch_responsive_pro_design_showcase\stitch_responsive_pro_design_showcase'
$dirs = [System.IO.Directory]::GetDirectories($nested)
foreach ($d in $dirs) {
    $name = [System.IO.Path]::GetFileName($d)
    $code = [System.IO.Path]::GetFileName([System.IO.Path]::Combine($d, 'code.html'))
    '{0} | code.html={1}' -f $name, [System.IO.File]::Exists([System.IO.Path]::Combine($d, 'code.html'))
}
```
Usar `System.IO.Directory`/`System.IO.File` en vez de `Get-ChildItem` cuando el nombre del
archivo es sospechoso: evita el artefacto de codificación de la consola (ver `L-9`).
Y añadir siempre al prompt la advertencia: *"si una ruta no existe, ignorala y sigue"*.



