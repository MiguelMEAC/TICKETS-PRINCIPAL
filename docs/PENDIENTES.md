# Roadmap Operativo y Backlog de Mejoras Futuras
### Sistema de Gestión de Tickets · TeleOps OCA TICS
**Última actualización:** Diciembre 2026 (Wave 19 Completada · Optimización Auditoría/Flota/Puntos · v195 / @195)

---

## 1. Estado Actual del Sistema (Hitos Completados)

El sistema se encuentra en un estado robusto, seguro y altamente optimizado tras la ejecución integral de consolidación, motor reactivo, eliminación de escaneos lineales O(N) y blindaje operativo:

- [x] **Seguridad P0:** Desacoplamiento total de `eval()`, protección por whitelist `API_PUBLICA_`, validación obligatoria de HMAC y eliminación de passwords hardcodeados o bypasses.
- [x] **RBAC & Fugas de Datos:** Aislamiento estricto de vistas y DTOs de `BODEGA` (`sanitizarTicketPorRol_`/`proyectarTicketsPorRol_`, incluyendo tickets de retiro con dirección reservada y GPS/teléfonos ofuscados) y `TECNICO` (solo lectura de sus asignaciones). Rol `PROGRAMACION` habilitado con permisos completos en Auditoría (aprobar y rechazar) y gestión de Flota & Combustible.
- [x] **Integridad y Cascada de Datos:** Modelo relacional normalizado. Cascada automática de nombres de nodos en `Infraestructura` hacia `Clientes`, `Escuelas` y `Frecuencias_Nodos`. Homologación canónica de unidades (`UND`/`MTS`/`KIT`) y zonas (`EL CARMEN DE CHUCURI`).
- [x] **Fluidez Extrema (`~1ms` UI + O(1) Backend):** Motor `window.TeleOpsStore` multi-dominio con lectura RAM O(1), hidratación `localStorage` SWR (Tickets, Programación, SmartHub, Auditoría, Bodega, Combustible, Frecuencias, Admin, Reportes), Optimistic UI con rollback, `obtenerBootstrapInicial` + `obtenerDeltaSync`, índice de filas O(1) en `Core.gs` (`leerFilaPorIdO1_`, `tableCachedO1_`), **0 llamadas** `readTable_(` / `getDataRange(` en los 9 `.gs` y liberación micro-atómica de `conLock_()`.
- [x] **Consolidación Arquitectónica (62 -> 27 Módulos de Runtime):** Arquitectura unificada en **9 `.gs` + 18 `.html`** con 17 `include()` en `Index.html` (`Migraciones_Historicas.gs` archivado en `tools/migraciones/`, fuera de la raíz de Clasp).
- [x] **Pulido Mobile First, Paleta OCA TICS & Paridad 100% CSSOM:** Cero scrollbars horizontales (`overflow-x: hidden !important`), `0` clases responsivas/arbitrarias/`shadow-[]`/pseudo-clases faltantes en `CSS_Bundle.html`, objetivos táctiles `min-h-[44px]` en móvil, paleta corporativa estricta (`#0B132B`, `#FF5E14`, `#00A8E8`, `#10b981` con `0` `purple`/`violet`/`fuchsia`/`indigo`), **KPIs 100% reales en Dashboard** (`hoy`, `activas`, `cobertura_ruta`, `criticos`, `tasa_cierre`, `auditar`, sparklines sin día sintético falso, contador `#badgeNavSmart` sincronizado a `programados`), anti-truncado `sintetizarNombreActividadDB_` en FormKit (`Mantenimiento Fibra Óptica FTTH` completo), DTO `TECNICO` con `prioridad`/`fecha_creacion`, tabs SmartHub móvil `44px` en 1 línea, preservación `#svgMountRF`/`#selectionMarqueeRF` en Frecuencias RF, certificación CDP **8/8 roles + modales interactivos FormKit / Despacho / Reporte Flota** y suite **`46/46 PASS`**.
- [x] **Módulo Integral de Flota & Combustible:** Gestión interactiva de tarjetas por vehículo, odómetros de salida/llegada, tanqueos y cálculo de rendimiento consolidado.
- [x] **Aislamiento Offline Multi-Usuario:** Separación estricta de cachés locales en `localStorage` para prevenir contaminación de datos entre técnicos y administradores que compartan navegador.

- [x] **Wave 19 & Optimizaciones `@191`–`@195`:** Prioridad normalizada en modal Despachar Orden (`Views_Programacion.html`), `formatearEstadoLegible_` unificado en todas las vistas/notificaciones/tarjetas, blindaje de `UI_CentroNotificaciones.html` y `UI_MiniMapa.html`, Auditoría en 1 solo RPC + dominio SWR `'auditoria'` con invalidación automática, caché consolidada de Flota (`180s` servidor / `120s` cliente), fast-path O(1) de fechas/mes en `Liquidacion_Puntos`, precarga silenciosa por rol en arranque, reset de validación en `FormKit_Core.js.html` y bloqueo anti-doble-clic en bajas/reactivaciones de `Views_Admin.html`.

---

## 2. Backlog de Mejoras Futuras y Siguientes Pasadas Kaizen (Wave 20+)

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
1. **Validar Sintaxis y Cohesión:** Verificar 0 errores sintácticos y 0 colisiones globales de identificadores (`const`/`let` en `window`) en los **27 módulos de runtime consolidados (9 `.gs` + 18 `.html`)**.
2. **Despliegue a Apps Script:** Ejecutar `clasp.cmd push --force` y actualizar versiones/deployments activos.
3. **Verificación de Runtime / Navegador:** Validar métricas `TeleOpsPerf.stats()`, pruebas funcionales por rol y consola limpia (`0` errores JS).
