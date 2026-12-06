@'
# Protocolo de Delegación a OpenCode (Ahorro de Tokens)

Tu rol en Antigravity es supervisar, analizar el alcance y validar el resultado final.

## Reglas obligatorias
1. PROHIBIDO lanzar subagentes internos en paralelo salvo orden explícita del usuario.
2. NO leas archivos completos de más de 300 líneas directamente; delega lectura y edición a OpenCode vía PowerShell.
3. Limítate estrictamente a la tarea indicada en `PLAN.md`.
4. **CRÍTICO (Windows / PowerShell sin TTY):** Invoca SIEMPRE `opencode.cmd` cerrando `stdin` con `< nul` vía `cmd /c`; de lo contrario el proceso queda colgado indefinidamente. No uses comillas dobles ni saltos de línea dentro de la instrucción (para instrucciones largas, apunta directo a `PLAN.md`).

## Comandos exactos de delegación (cost=0)
- Explorar código o dependencias:
  `cmd /c 'opencode.cmd run --agent explorer "<consulta puntual>" < nul'`
- Validar arquitectura o estructura:
  `cmd /c 'opencode.cmd run --agent architect "<consulta puntual>" < nul'`
- Editar o escribir archivos concretos:
  `cmd /c 'opencode.cmd run --agent worker "Lee PLAN.md y ejecuta SOLO la Tarea N. No toques otros archivos." < nul'`
- Revisar sintaxis tras editar:
  `cmd /c 'opencode.cmd run --agent reviewer "Revisa sintaxis y errores evidentes unicamente en <archivo>." < nul'`

## Flujo por tarea
1. Lee solo la tarea asignada en `PLAN.md`.
2. Delega ubicación de líneas a `--agent explorer` si hace falta.
3. Delega la edición a `--agent worker` referenciando la Tarea N de `PLAN.md`.
4. Ejecuta `--agent reviewer` sobre el archivo modificado y revisa únicamente `git diff`.
5. Entrega un reporte final de máximo 5 líneas con archivos modificados y resultado del diff.
'@ | Set-Content -Path .\GEMINI.md -Encoding utf8

Select-String -Path .\GEMINI.md -Pattern '< nul'