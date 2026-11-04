# PLAN MAESTRO DE EJECUCIÓN AUTÓNOMA NOCTURNA (23:00 A 06:00 AM)
### Auditoría Integral, Refactorización Quirúrgica, Diseño Stitch y Validación Multi-Dispositivo
**Lead Full-Stack Architect & Staff Engineer** · Sistema de Gestión de Tickets TeleOps

---

## 1. FICHA TÉCNICA Y GOBERNANZA DEL TURNO

- **Ventana Operativa:** 23:00 a 06:00 AM (7 horas de ejecución autónoma continua).
- **Entorno Técnico:** MX Linux · Node.js v24 · Clasp v3.4.1 · Google Apps Script (V8) · Google Chrome (puerto 9222 CDP).
- **Base de Datos:** Google Sheets (`1RIac2LzWUsBUYQSEQEzvqMgtB_TDO4oVHQwcjcLxSzM`) con 12 pestañas maestras.
- **Web App URL:** `https://script.google.com/macros/s/AKfycbyBY1nud0r6oTbKxFbMqVs4EboXmFZf5nkysQT1o07m/dev`.
- **Sistema de Diseño:** Stitch Design System (*TeleOps Command Interface*) · Paleta cromática corporativa, tipografía Inter, bordes redondeados y micro-interacciones de alta gama.

---

## 2. MATRIZ DE DISPOSITIVOS Y RESOLUCIONES RESPONSIVE

Se auditará y validará la interfaz en tres familias de dispositivos principales:

| Categoría | Resoluciones de Prueba | Aspectos Clave a Auditar |
|---|---|---|
| **Móvil** | `375x667` (iPhone SE)<br>`390x844` (iPhone 12/14/15)<br>`412x915` (Android / Pixel) | • Menú inferior móvil (`#mobileBottomNav`) y drawer lateral (`#drawerFacultades`).<br>• Tarjetas de ancho completo (100%) sin desbordamiento horizontal.<br>• Botones táctiles mínimos de 44x44 px.<br>• Modales con scroll vertical independiente y cierre accesible.<br>• Despliegue de teclado virtual sin ocultar botones de acción. |
| **Tablet** | `768x1024` (iPad Vertical)<br>`1024x768` (iPad Horizontal) | • Disposición en 2 columnas para tarjetas y dashboards Bento.<br>• Sidebar colapsable / modo riel.<br>• Modales centrados con 85-90% de ancho y formularios en 2 columnas simétricas.<br>• Tamaño óptimo del Mini-Mapa Leaflet (alto 240px). |
| **Laptop / Desktop** | `1280x800` (Laptop Compacta)<br>`1440x900` (Desktop Estándar)<br>`1920x1080` (FHD Monitor) | • Navegación lateral persistente con contadores reactivos.<br>• Tableros Bento y Kanban multilínea con alta densidad de información.<br>• Modales de edición simétricos 50/50.<br>• Estados `:hover`, `:focus` y `:active` con transiciones de 150 ms. |

---

## 3. DESGLOSE GRANULAR: VISTA POR VISTA, MÓDULO POR MÓDULO Y BOTÓN POR BOTÓN

```mermaid
flowchart TD
    V1["1. Mesa de Tickets\n(Filtros, Cards, +Nuevo, Detalle, Mapa)"] --> V2["2. Programación & Agenda\n(Bento/Kanban, Asignar, Fuera de Zona)"]
    V2 --> V3["3. SmartHub Cuadrillas\n(Despacho, Ruta, GPS, Cierre Horario)"]
    V3 --> V4["4. Auditoría & Cierres\n(Certificar Puntos, Rechazo con Retorno)"]
    V4 --> V5["5. Módulo Bodega\n(Despacho, Alerta Falta Material, Digest)"]
    V5 --> V6["6. Frecuencias & RF\n(Selector Nodo, Espectro 3 Colores, APs)"]
    V6 --> V7["7. Catálogos & CRUDs\n(Paginación 10 regs, 0ms Búsqueda, 7 Entidades)"]
    V7 --> V8["8. Notificaciones & Reportes\n(Campana, Bonificaciones, Drilldown)"]
```

### VISTA 1: MESA DE TICKETS (`Views_Dashboard_*.html` + `UI_TicketCard.html`)
- **Barra de Navegación y Filtros Superiores:**
  - Botones de estado: `Todos`, `Creado`, `Programado`, `Atendido`, `Auditar`, `Cerrado`, `Cancelado`.
  - Dropdown dinámico de Zonas, Prioridades (`URGENTE`, `ALTA`, `MEDIA`, `BAJA`) y Tipo de Entidad (`CLIENTE`, `ESCUELA`, `INFRAESTRUCTURA`, `INTERNO`).
  - Toggle de visualización: `'tarjetas'` (por defecto, obligatorio) vs `'tabla'`.
- **Botón `+ Nuevo Ticket` (Modal Unificado):**
  - Selector de Tipo de Entidad con renderizado condicional.
  - Buscador inteligente de Clientes/Escuelas/Infraestructura con formato `Nombre - Zona`.
  - Selector de Actividades filtrado estrictamente por tipo de entidad.
  - Carrito interactivo de Materiales con autocompletado y selección de cantidad.
  - Selector de Dotación Sugerida (`👤 1`, `👥 2`, `👥 3`, `👥 4+ Técnicos`).
  - Validaciones frontend y backend: bloqueo de duplicados activos y obligatoriedad de diagnóstico.
- **Tarjeta Universal (`UI_TicketCard.html`):**
  - Píldora con código del ticket (`OR-XXXX`, `INT-XXXX`).
  - Badges compactos de prioridad y tipo de entidad.
  - Botón in-app de Mini-Mapa Leaflet `📍 lat, lng 🗺️`.
  - Botón de copiado de teléfono con feedback toast instantáneo.
  - Menú contextual de tres puntos: `Ver Detalles`, `Editar Ticket`, `Asignar/Programar`, `Cancelar Ticket`.

### VISTA 2: PROGRAMACIÓN & AGENDA (`Views_Programacion_*.html`)
- **Alternador de Modos:** Bento Grid (agrupación visual por cuadrilla) y Kanban (columnas de flujo de trabajo).
- **Barra de Estado de Dotación:**
  - Indicadores reactivos: `⚪ 0 de Y (Pendiente)`, `🟢 Completa: Y de Y`, `🟡 Parcial: X de Y`, `🔵 Refuerzo: X de Y (+N)`.
- **Selector y Bandeja de Personal:**
  - Chips removibles de técnicos asignados `[👨‍🔧 NOMBRE (Zona) ✕]`.
  - Detección automática de **Técnico Fuera de Zona**: borde rojo intenso (`#dc3545`), alerta visual explicativa y advertencia registrada en bitácora.
  - Pestañas de filtrado: *Técnicos de la Zona*, *Otras Zonas*, *Todos*.
- **Modal de Programación:**
  - Balance en 2 columnas: Fechas y Observaciones (izquierda) + Asignación de técnicos (derecha).

### VISTA 3: SMARTHUB DE CUADRILLAS (`Views_SmartHub_*.html`)
- **KPIs Superiores:** Órdenes Totales, En Atención, Por Confirmar, Puntos Acumulados.
- **Ruta de Despacho y Tiempos de Atención:**
  - Botones de acción: `Iniciar Desplazamiento`, `Llegada a Sitio`, `Marcar como Atendido`.
  - Captura obligatoria de horarios: Fecha de actividad, hora de llegada (`HH:mm`) y hora de finalización (`HH:mm`).
  - Persistencia de rango horario en la hoja `Asignaciones`.
- **Modo Especial TECNICO (Solo Lectura):**
  - Ocultamiento de botones de cancelación/edición.
  - Banner sobrio de solo lectura con acceso a ficha técnica y Mini-Mapa.

### VISTA 4: AUDITORÍA & CIERRES (`Views_Auditoria_*.html`)
- **Bandeja de Tickets en Estado `Auditar`:**
  - Visualización del resumen de la visita, tiempos en sitio y técnicos que ejecutaron la labor.
- **Modal de Aprobación de Cierre:**
  - Puntos de bonificación certificados tomados automáticamente de `Actividades.valor` (campo bloqueado a edición manual).
  - Regla de cálculo estricto: FTTH solo bonifica instalaciones; tickets internos (`INT-`) otorgan 0 pts.
- **Modal de Rechazo Operativo:**
  - Justificación y evidencias fotográficas obligatorias.
  - Devolución automática al estado `Programado`, preservando técnicos y emitiendo evento `RECHAZO_AUDITORIA` con banner de advertencia.

### VISTA 5: MÓDULO DE BODEGA (`Views_Bodega_Vista.html` + `Consultas_Bodega.gs`)
- **Listado de Despacho de Materiales:**
  - DTO restringido: visualización exclusiva de materiales, referencias, cantidades y técnicos asignados (sin teléfonos personales ni coordenadas GPS).
- **Botón `Reportar Falta de Material`:**
  - Modal reactivo para registrar quiebre de stock.
  - Actualización a badge rojo `Falta Material` y emisión de evento en bitácora.
- **Configuraciones de Bodega:**
  - Toggle de preferencia personal de correos (`alerta_material_email`).
  - Panel de destinatarios de alertas para rol `ADMIN`.

### VISTA 6: FRECUENCIAS & ESPECTRO RF (`Views_Frecuencias_*.html` + `Modulo_Frecuencias.gs`)
- **Selector de Torre / Nodo:**
  - Selección de torre autosoportada o mástil con tarjeta informativa de altura y azimut.
- **Visualizador Gráfico de Espectro RF (Stitch 3 Colores):**
  - Franja verde: canales limpios recomendados.
  - Franja amarilla: canales en uso con separación aceptable.
  - Franja roja: solapamiento / conflicto de frecuencia detectado.
- **Modal de Adición de AP:**
  - Formulario para registrar nombre de AP, canal MHz, frecuencia central y referencia de radio.
  - Sincronización bidireccional con la hoja `Frecuencias_Nodos`.

### VISTA 7: ADMINISTRACIÓN DE CATÁLOGOS (`Views_Admin_*.html` + `Admin.gs`)
- **Pestañas por Entidad:** `Clientes`, `Escuelas`, `Infraestructura`, `Materiales`, `Actividades`, `Técnicos`, `Usuarios`.
- **Barra de Herramientas de Alta Velocidad:**
  - Paginación server-side (10 registros iniciales por defecto).
  - Búsqueda en memoria de 0 ms con `TextFinder`.
  - Filtros dinámicos por Zona, Municipio y Estado (`Activo / Inactivo`).
- **Modales CRUD Crear / Editar:**
  - Formulario con validación de esquemas backend.
  - En Clientes y Escuelas: selector flotante de nodos conectado en tiempo real a `Infraestructura`.
  - Invalidación inmediata de caché en `CacheService` al guardar.

### VISTA 8: CENTRO DE NOTIFICACIONES Y REPORTES
- **Campana de Notificaciones:**
  - Badge numérico reactivo y panel desplegable con alertas recientes de despacho y auditoría.
- **Reporte de Liquidación de Bonificaciones:**
  - Filtro por rango de fechas y técnico.
  - Desglose detallado de puntos otorgados por orden cerrada.

---

## 4. PLAN DE REFACTORIZACIÓN ARQUITECTÓNICA Y SANEAMIENTO

1. **Modularización Inmediata de [`Views_Frecuencias_Nodos.html`](file:///home/meac/Documentos/Carpeta%20nueva/SistemaGestionTickets/Views_Frecuencias_Nodos.html) (796L):**
   - Dividir en `Views_Frecuencias_Markup.html` (estructura HTML y SVG) y `Views_Frecuencias_Controller.js.html` (controladores JS).
   - Ajustar includes en [`Index.html`](file:///home/meac/Documentos/Carpeta%20nueva/SistemaGestionTickets/Index.html).
2. **Desacoplamiento Preventivo de [`Core.gs`](file:///home/meac/Documentos/Carpeta%20nueva/SistemaGestionTickets/Core.gs) (775L) y [`Views_Bodega_Vista.html`](file:///home/meac/Documentos/Carpeta%20nueva/SistemaGestionTickets/Views_Bodega_Vista.html) (770L):**
   - Extraer utilidades y formateadores a módulos auxiliares.
3. **Depuración de Código Muerto:**
   - Unificar funciones duplicadas (`copiarTelefono_`, `fallbackCopiar_`).
   - Mover estilos `<style>` inline dispersos a [`CSS_Components.html`](file:///home/meac/Documentos/Carpeta%20nueva/SistemaGestionTickets/CSS_Components.html).

---

## 5. CRONOGRAMA HORARIO DE EJECUCIÓN (23:00 A 06:00 AM)

- **23:00 - 00:00:** Modularización de archivos críticos (<800L), limpieza de código muerto y primer push de saneamiento.
- **00:00 - 01:15:** Auditoría de Backend: Concurrencia con `LockService`, ORM dinámico y verificación de la regla append-only en `Asignaciones`.
- **01:15 - 02:30:** Auditoría de Seguridad RBAC y DTOs: Verificación de `permitir_` y proyección de datos por rol para los 8 roles.
- **02:30 - 03:45:** Auditoría CRUD Botón por Botón y verificación en vivo en Google Sheets (`Tickets`, `Clientes`, etc.).
- **03:45 - 04:45:** Módulos Especiales: Bodega (quiebre de stock), Frecuencias RF (espectro 3 colores) y Notificaciones digest.
- **04:45 - 05:30:** Auditoría Responsive Multi-Dispositivo (Móvil 375px/390px, Tablet 768px, Desktop) y mejoras visuales Stitch.
- **05:30 - 06:00 AM:** Smoke Tests Transversales finales con 0 errores en consola, consolidación de `CHANGELOG.md`, `README.md` y entrega final.

---

## 6. PROTOCOLO DE REGISTRO HISTÓRICO Y EVIDENCIAS

- **`CHANGELOG.md`:** Documento con entradas fechadas por hora detallando cada intervención técnica.
- **`README.md`:** Manual integral del sistema actualizado con arquitectura, roles, entidades y flujo de despliegue.
- **Capturas de Pantalla:** Organizadas en carpetas temáticas numeradas (`capturas/91_...` en adelante) verificando cada estado y resolución de pantalla.
