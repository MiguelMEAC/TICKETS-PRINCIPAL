# Roadmap Operativo y Backlog de Mejoras Futuras
### Sistema de Gestión de Tickets · TeleOps OCA TICS
**Última actualización:** Noviembre 2026 (Tanda 172)

---

## 1. Estado Actual del Sistema (Hitos Completados)

El sistema se encuentra en un estado robusto, seguro y altamente optimizado tras la ejecución del plan integral en 5 fases:

- [x] **Seguridad P0:** Desacoplamiento total de `eval()`, protección por whitelist `API_PUBLICA_`, validación obligatoria de HMAC y eliminación de passwords hardcodeados o bypasses.
- [x] **RBAC & Fugas de Datos:** Aislamiento estricto de vistas y DTOs de Bodega (direcciones, GPS y teléfonos ofuscados).
- [x] **Integridad y Cascada de Datos:** Modelo relacional normalizado. Cascada automática de nombres de nodos en `Infraestructura` hacia `Clientes`, `Escuelas` y `Frecuencias_Nodos`.
- [x] **Fluidez Cero-Jank:** Debouncing (200ms) en todos los inputs de búsqueda reactiva, invalidación de caché granular por dominio (`prog_`, `tk_mesa_`, `flota_`), y persistencia de vista de tarjetas.
- [x] **Modularización Estricta (<800L):** 100% de los archivos `.gs` y `.html` cumplen la regla estricta de mantenibilidad (< 800 líneas por archivo).
- [x] **Módulo Integral de Flota & Combustible:** Gestión interactiva de tarjetas por vehículo, odómetros de salida/llegada, tanqueos y cálculo de rendimiento consolidado.
- [x] **Aislamiento Offline Multi-Usuario:** Separación estricta de cachés locales en `localStorage` para prevenir contaminación de datos entre técnicos y administradores que compartan navegador.

---

## 2. Backlog de Mejoras Futuras (Fase Evolutiva Opcional)

Las siguientes iniciativas representan oportunidades de evolución técnica y operativa para futuras iteraciones:

### 2.1. Conectividad & Offline Avanzado (PWA)
- [ ] **Service Worker Nativo para PWA:** Explorar la conversión a Progressive Web App instalable en Android con soporte de sincronización en segundo plano (`Background Sync API`) para zonas de sombra de cobertura móvil.
- [ ] **Compresión de Imágenes en Cliente:** Optimizar el tamaño de las evidencias fotográficas antes de enviarlas al backend mediante `HTMLCanvasElement.toBlob()` para reducir el consumo de datos 4G de las cuadrillas.

### 2.2. Telemática & Rutas (SmartHub Cuadrillas)
- [ ] **Optimización de Ruta Geográfica:** Integración de algoritmos de optimización de ruta diaria (Travelling Salesperson Problem / TSP) para ordenar los tickets programados según la proximidad geográfica entre nodos o clientes.
- [ ] **Alertas de Desvío Geográfico:** Notificación automática en el SmartHub cuando un técnico registre inicio de servicio a más de 500 metros de las coordenadas registradas de la entidad.

### 2.3. Notificaciones Push & Mensajería
- [ ] **Integración WhatsApp Business API:** Envío automático de confirmación de agendamiento y notificación de técnico en camino al cliente final mediante plantilla de WhatsApp.
- [ ] **Web Push Notifications:** Notificaciones push nativas en el navegador para despachos prioritarios o cancelaciones de última hora.

---

## 3. Protocolo de Despliegue y Mantenimiento

Para realizar cualquier nuevo cambio en el código:
1. **Comprobar Regla de Líneas:** Verificar que ningún archivo modificado supere las 800 líneas.
2. **Despliegue a Apps Script:** Ejecutar `npx.cmd @google/clasp push --force`.
3. **Verificación en Vivo (CDP):** Realizar recarga forzada en Chrome y validar con `list_console_messages` que existan 0 errores JavaScript de consola.
