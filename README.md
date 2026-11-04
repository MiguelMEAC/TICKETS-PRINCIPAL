# Sistema de Gestión de Tickets — TeleOps Command Interface

Plataforma empresarial de misión crítica para la gestión operativa, despacho de cuadrillas, auditoría de calidad y control de radiofrecuencia (RF), construida sobre **Google Apps Script (V8 Engine)**, **Google Sheets** como base de datos relacional y el sistema de diseño **Stitch Design System** (*TeleOps Command Interface*).

---

## 1. ARQUITECTURA Y STACK TECNOLÓGICO

```mermaid
flowchart TD
    subgraph Frontend["Frontend (Cliente Web)"]
        UI["SPA Reactiva (HTML5 / ES6+)"]
        CSS["Stitch Design System + Tailwind CSS"]
        MAPS["Leaflet Mini-Mapas In-App"]
        ALERTS["SweetAlert2 + Toasts Reactivos"]
        RAM["Caché en RAM SWR (0 ms)"]
    end

    subgraph Backend["Backend (Google Apps Script V8)"]
        ROUTER["Entrypoint: doGet / ejecutarApi"]
        LOCK["Candado de Concurrencia (LockService 30s)"]
        RBAC["Control de Acceso por Roles (permitir_)"]
        ORM["Micro-ORM Dinámico (rows_, append_, update_)"]
        MEM["Memoización Transaccional (_memRowsCache_)"]
    end

    subgraph Database["Base de Datos (Google Sheets: BD TICKETS)"]
        TICKETS["Tickets (Estado, SLA, Puntos)"]
        ASIG["Asignaciones (Inmutable Append-Only)"]
        AUDIT["Registro_Cambios (Trazabilidad)"]
        CATS["7 Catálogos Maestros (Clientes, Escuelas, etc.)"]
        RF["Frecuencias_Nodos (399 Nodos RF)"]
    end

    UI <--> ROUTER
    ROUTER --> LOCK
    LOCK --> RBAC
    RBAC --> ORM
    ORM <--> Database
```

- **Backend:** Google Apps Script (Runtime V8).
- **Base de Datos:** Google Sheets (`1RIac2LzWUsBUYQSEQEzvqMgtB_TDO4oVHQwcjcLxSzM`) estructurada en 12 pestañas relacionales.
- **Frontend:** SPA modularizada incluida dinámicamente mediante `<?!= include(...) ?>`.
- **Diseño & UI:** Stitch Design System, Material Symbols, Leaflet 1.9.4, SweetAlert2.
- **Control de Versiones y Despliegue:** `@google/clasp` v3.4.1 y Git.

---

## 2. MATRIZ DE ROLES Y PERMISOS (RBAC)

El sistema cuenta con un modelo estricto de control de acceso basado en 8 roles organizacionales:

| Rol | Alcance Operativo | Permisos Clave |
|---|---|---|
| `ADMIN` | Control total del sistema | CRUDs de infraestructura/usuarios, edición, cancelación, reasignación, auditoría y simulación de roles. |
| `JEFE_SOPORTE` | Supervisión de soporte técnico | Despacho, reasignación, aprobación/rechazo de auditorías, gestión de cuadrillas. |
| `JEFE_NOC` | Supervisión de infraestructura & NOC | Control de frecuencias RF, nodos troncales, auditoría y reasignación técnica. |
| `PROGRAMACION` | Despacho y asignación horaria | Programar tickets, asignar técnicos, alertas fuera de zona, auditoría de campo. |
| `SOPORTE` | Operación de mesa de ayuda | Creación y tipificación de tickets, consulta de estados, diagnóstico inicial. |
| `NOC` | Operación de red | Apertura de incidentes de infraestructura, enlaces RF y conmutación de radios. |
| `TECNICO` | Cuadrillas en campo (Modo Reducido) | SmartHub: Visualización de ruta, marcar en ruta, llegada y reporte atendido en sitio. |
| `BODEGA` | Alistamiento de materiales | Despacho de insumos, reporte de falta de material (DTO con coordenadas GPS y teléfonos suprimidos). |

---

## 3. ESTRUCTURA DE LA BASE DE DATOS (`BD TICKETS`)

1. **`Tickets`**: Registro maestro de órdenes de servicio (`OR-XXXX`) y tickets internos (`INT-XXXX`). Control de estados: `Creado`, `Programado`, `Pendiente`, `Auditar`, `Cerrado`, `Cancelado`, `PENDIENTE_REPROGRAMACION`.
2. **`Asignaciones`** *(Regla Inmutable Append-Only)*: Historial cronológico de programación y reasignación de cuadrillas. **PROHIBIDO** editar o eliminar filas; cada evento genera una nueva inserción.
3. **`Registro_Cambios`**: Bitácora pericial de auditoría de todas las transiciones operativas.
4. **`Usuarios`**: Directorio de cuentas, roles, estado activo/inactivo y preferencias de notificación.
5. **`Clientes`**: Catálogo comercial (1,274 registros) con datos de contacto, coordenadas y zona.
6. **`Escuelas`**: Catálogo de sedes educativas (1,593 registros) conectadas a la red.
7. **`Infraestructura`**: Nodos, torres y POPs (410 registros) georreferenciados.
8. **`Materiales`**: Maestro de referencias e insumos de ferretería y fibra óptica (531 registros).
9. **`Actividades`**: Tipificación oficial con ponderación de bonificación en puntos (27 registros).
10. **`Tecnicos`**: Directorio de personal operativo de campo y zona de adscripción (12 técnicos).
11. **`Frecuencias_Nodos`**: Base de datos de canales y puntos de acceso RF (399 torres).
12. **`Config_Notificaciones`**: Parámetros de envío de digests y correos de alerta.

---

## 4. ESTÁNDARES Y REGLAS DE ORO DE DESARROLLO

### 📏 1. Límite Estricto de Líneas (<800L por archivo)
- NINGÚN archivo (`.gs` o `.html`) puede exceder las 800 líneas. Si un componente crece, debe modularizarse aplicando el Principio de Responsabilidad Única (SRP), separando markup declarativo de controladores JS.

### 🎴 2. Tarjeta Sencilla Universal de Alta Densidad
- `UI_TicketCard.html` es la **única fuente de verdad** para la visualización de órdenes en todas las vistas (Mesa, Programación Bento/Kanban, SmartHub y Auditoría).
- En la Mesa de Tickets, la vista por defecto **DEBE SER SIEMPRE `'tarjetas'`** persistiendo en `localStorage`.

### 🔒 3. Concurrencia con `LockService`
- Todas las operaciones de mutación (`append_`, `update_`) deben ejecutarse encapsuladas dentro de `conLock_(() => { ... })` con un timeout de 30 segundos (`l.tryLock(30000)`) y liberación garantizada en bloque `finally`.

### 🛡️ 4. Anti-Colisión Global en GAS
- Debido a que todos los `<script>` incluidos en GAS comparten el objeto global `window`, está terminantemente prohibido declarar variables o constantes con nombres que colisionen con funciones globales.

### 🚫 5. Prohibición de Scripts `.cjs`
- Prohibido crear o ejecutar archivos `.cjs` o scripts Node temporales sueltos en el workspace.

---

## 5. FLUJO DE TRABAJO Y SINCRONIZACIÓN

```bash
# 1. Empujar cambios a Google Apps Script
npx @google/clasp push --force

# 2. Crear una nueva versión de despliegue
npx @google/clasp deploy --description "Release V4.x"

# 3. Inspección en navegador (Edge / Chrome CDP en puerto 9222)
# Verificar siempre CERO errores en consola (SyntaxError, TypeError, ReferenceError)
```

---
*Documentación consolidada por Lead Full-Stack Architect durante el Turno Nocturno Autónomo.*
