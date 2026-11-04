# Regla Obligatoria: Verificación y Pruebas en Navegador tras Cada Cambio

**MANDATO DEL USUARIO (GUARDADO PERMANENTE EN MEMORIA):**
Con la función y capacidad activa de acceder al navegador web mediante `chrome-devtools`:
**CADA CAMBIO O MODIFICACIÓN** que se realice en el código (frontend o backend) TIENE OBLIGATORIAMENTE que ingresar al navegador y realizar pruebas funcionales completas.

---

### Protocolo Obligatorio para Cada Modificación

1. **Despliegue a GAS (`clasp push`):**
   - Siempre que se edite un archivo `.gs` o `.html`, sincronizar inmediatamente con `npx @google/clasp push`.

2. **Ingreso Inmediato al Navegador:**
   - Usar `chrome-devtools` para acceder a la URL de desarrollo de la Web App:
     `https://script.google.com/macros/s/AKfycbyBY1nud0r6oTbKxFbMqVs4EboXmFZf5nkysQT1o07m/dev`
   - Si la página ya está abierta, recargar la página (`navigate_page` o `evaluate_script` con `location.reload()`) para tomar la versión actualizada.

3. **Pruebas Funcionales Paso a Paso:**
   - Interactuar con la vista afectada (botones, modales, filtros, formularios, tablas, kanban, bento).
   - Simular el flujo real del usuario (clic en botones, apertura de modales, confirmación de acciones).
   - Inspeccionar los mensajes de consola (`list_console_messages`) para garantizar que no existan excepciones (`Uncaught TypeError`, `ReferenceError`, etc.).

4. **Captura y Registro de Evidencia Organizado por Carpetas:**
   - Tomar captura de pantalla de la interfaz con `take_screenshot`.
   - **OBLIGATORIO:** Las capturas NUNCA se guardan sueltas en la raíz de `capturas/`. CADA CAMBIO O TAREA DEBE TENER SU PROPIA SUBCARPETA numerada y temática dentro de `capturas/` (ej: `capturas/01_auditoria_integral/`, `capturas/02_traza_bitacora_programacion/`, `capturas/03_estados_visitas_confirmacion/`, etc.) para permitir una auditoría visual ordenada paso a paso.

5. **Cero Suposiciones:**
   - Ninguna tarea se reporta como finalizada sin haber sido verificada visual y funcionalmente en el navegador en vivo.
