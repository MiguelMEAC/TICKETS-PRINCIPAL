# Grafo Arquitectonico — SistemaGestionTickets PRINCIPAL (TeleOps)

> Generado automaticamente por `tools/generar_grafo.ps1` el 2026-12-21T07:07:42-05:00 en 1426 ms.
> Indice consultable en O(1) para agentes: [CODEBASE_GRAPH.json](CODEBASE_GRAPH.json)

## 1. Metricas Globales

| Metrica | Valor |
| :--- | ---: |
| Modulos Backend (.gs) | 9 |
| Modulos Frontend (.html) | 18 |
| Funciones indexadas | 786 |
| Endpoints en API_PUBLICA_ | 66 |
| Aristas Frontend -> Backend (RPC) | 66 |
| Aristas Backend -> Google Sheets | 194 |
| Aristas TeleOpsStore (SWR) | 42 |
| Hojas de BD referenciadas | 21 |

## 2. Grafo de Dependencias Frontend -> Backend (RPC)

```mermaid
flowchart LR
  App_Core_js_html["App_Core.js.html"] -->|"3 RPC"| Catalogos_Admin_gs["Catalogos_Admin.gs"]
  App_Core_js_html["App_Core.js.html"] -->|"1 RPC"| Core_gs["Core.gs"]
  App_Core_js_html["App_Core.js.html"] -->|"1 RPC"| Modulo_Combustible_gs["Modulo_Combustible.gs"]
  App_Core_js_html["App_Core.js.html"] -->|"6 RPC"| Tickets_Service_gs["Tickets_Service.gs"]
  FormKit_Core_js_html["FormKit_Core.js.html"] -->|"2 RPC"| Catalogos_Admin_gs["Catalogos_Admin.gs"]
  FormKit_Core_js_html["FormKit_Core.js.html"] -->|"3 RPC"| Tickets_Service_gs["Tickets_Service.gs"]
  UI_CentroNotificaciones_html["UI_CentroNotificaciones.html"] -->|"1 RPC"| Notificaciones_gs["Notificaciones.gs"]
  Views_Admin_html["Views_Admin.html"] -->|"3 RPC"| Catalogos_Admin_gs["Catalogos_Admin.gs"]
  Views_Admin_html["Views_Admin.html"] -->|"1 RPC"| Seguridad_Sesion_gs["Seguridad_Sesion.gs"]
  Views_Admin_html["Views_Admin.html"] -->|"3 RPC"| Tickets_Service_gs["Tickets_Service.gs"]
  Views_Auditoria_html["Views_Auditoria.html"] -->|"3 RPC"| Tickets_Service_gs["Tickets_Service.gs"]
  Views_Auth_Perfiles_html["Views_Auth_Perfiles.html"] -->|"3 RPC"| Seguridad_Sesion_gs["Seguridad_Sesion.gs"]
  Views_Bodega_html["Views_Bodega.html"] -->|"5 RPC"| Modulo_Bodega_gs["Modulo_Bodega.gs"]
  Views_Combustible_html["Views_Combustible.html"] -->|"13 RPC"| Modulo_Combustible_gs["Modulo_Combustible.gs"]
  Views_Dashboard_html["Views_Dashboard.html"] -->|"3 RPC"| Tickets_Service_gs["Tickets_Service.gs"]
  Views_Frecuencias_html["Views_Frecuencias.html"] -->|"1 RPC"| Catalogos_Admin_gs["Catalogos_Admin.gs"]
  Views_Frecuencias_html["Views_Frecuencias.html"] -->|"5 RPC"| Modulo_Frecuencias_gs["Modulo_Frecuencias.gs"]
  Views_Programacion_html["Views_Programacion.html"] -->|"1 RPC"| Catalogos_Admin_gs["Catalogos_Admin.gs"]
  Views_Programacion_html["Views_Programacion.html"] -->|"2 RPC"| Programacion_gs["Programacion.gs"]
  Views_Programacion_html["Views_Programacion.html"] -->|"1 RPC"| Tickets_Service_gs["Tickets_Service.gs"]
  Views_Reportes_html["Views_Reportes.html"] -->|"2 RPC"| Catalogos_Admin_gs["Catalogos_Admin.gs"]
  Views_SmartHub_html["Views_SmartHub.html"] -->|"1 RPC"| Programacion_gs["Programacion.gs"]
  Views_SmartHub_html["Views_SmartHub.html"] -->|"2 RPC"| Tickets_Service_gs["Tickets_Service.gs"]
```

## 3. Grafo Backend -> Hojas de Google Sheets

```mermaid
flowchart LR
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Actividades[("Actividades")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Asignaciones[("Asignaciones")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Asignaciones_Historico[("Asignaciones_Historico")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Auditoria[("Auditoria")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Clientes[("Clientes")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Escuelas[("Escuelas")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Frecuencias_Nodos[("Frecuencias_Nodos")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Infraestructura[("Infraestructura")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Liquidacion_Puntos[("Liquidacion_Puntos")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read+write"| SH_Registro_Cambios[("Registro_Cambios")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Tecnicos[("Tecnicos")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Tickets[("Tickets")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read"| SH_Tickets_Historico[("Tickets_Historico")]
  Catalogos_Admin_gs["Catalogos_Admin.gs"] -->|"read+write"| SH_Usuarios[("Usuarios")]
  Core_gs["Core.gs"] -->|"read"| SH_Auditoria[("Auditoria")]
  Core_gs["Core.gs"] -->|"read"| SH_Frecuencias_Nodos[("Frecuencias_Nodos")]
  Core_gs["Core.gs"] -->|"read"| SH_Registro_Cambios[("Registro_Cambios")]
  Core_gs["Core.gs"] -->|"read"| SH_Tickets[("Tickets")]
  Core_gs["Core.gs"] -->|"read"| SH_Usuarios[("Usuarios")]
  Modulo_Bodega_gs["Modulo_Bodega.gs"] -->|"read+write"| SH_Asignaciones[("Asignaciones")]
  Modulo_Bodega_gs["Modulo_Bodega.gs"] -->|"read+write"| SH_Config_Notificaciones[("Config_Notificaciones")]
  Modulo_Bodega_gs["Modulo_Bodega.gs"] -->|"read"| SH_Materiales[("Materiales")]
  Modulo_Bodega_gs["Modulo_Bodega.gs"] -->|"read+write"| SH_Tickets[("Tickets")]
  Modulo_Bodega_gs["Modulo_Bodega.gs"] -->|"read+write"| SH_Usuarios[("Usuarios")]
  Modulo_Combustible_gs["Modulo_Combustible.gs"] -->|"read+write"| SH_Control_Combustible[("Control_Combustible")]
  Modulo_Combustible_gs["Modulo_Combustible.gs"] -->|"read+write"| SH_Control_Kilometraje[("Control_Kilometraje")]
  Modulo_Combustible_gs["Modulo_Combustible.gs"] -->|"read"| SH_Tecnicos[("Tecnicos")]
  Modulo_Combustible_gs["Modulo_Combustible.gs"] -->|"read+write"| SH_Vehiculos[("Vehiculos")]
  Modulo_Frecuencias_gs["Modulo_Frecuencias.gs"] -->|"read+write"| SH_Frecuencias_Nodos[("Frecuencias_Nodos")]
  Modulo_Frecuencias_gs["Modulo_Frecuencias.gs"] -->|"read"| SH_Infraestructura[("Infraestructura")]
  Notificaciones_gs["Notificaciones.gs"] -->|"read"| SH_Asignaciones[("Asignaciones")]
  Notificaciones_gs["Notificaciones.gs"] -->|"read"| SH_Config_Notificaciones[("Config_Notificaciones")]
  Notificaciones_gs["Notificaciones.gs"] -->|"read"| SH_Notificaciones_Log[("Notificaciones_Log")]
  Notificaciones_gs["Notificaciones.gs"] -->|"read"| SH_Tickets[("Tickets")]
  Programacion_gs["Programacion.gs"] -->|"read"| SH_Actividades[("Actividades")]
  Programacion_gs["Programacion.gs"] -->|"read+write"| SH_Asignaciones[("Asignaciones")]
  Programacion_gs["Programacion.gs"] -->|"read"| SH_Tecnicos[("Tecnicos")]
  Programacion_gs["Programacion.gs"] -->|"read+write"| SH_Tickets[("Tickets")]
  Seguridad_Sesion_gs["Seguridad_Sesion.gs"] -->|"read+write"| SH_Registro_Cambios[("Registro_Cambios")]
  Seguridad_Sesion_gs["Seguridad_Sesion.gs"] -->|"read"| SH_Tecnicos[("Tecnicos")]
  Seguridad_Sesion_gs["Seguridad_Sesion.gs"] -->|"read"| SH_Usuarios[("Usuarios")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Actividades[("Actividades")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read+write"| SH_Asignaciones[("Asignaciones")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Asignaciones_Historico[("Asignaciones_Historico")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Auditoria[("Auditoria")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read+write"| SH_Clientes[("Clientes")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Escuelas[("Escuelas")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Infraestructura[("Infraestructura")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Materiales[("Materiales")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read+write"| SH_Notificaciones_Log[("Notificaciones_Log")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read+write"| SH_Registro_Cambios[("Registro_Cambios")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Registro_Cambios_Historico[("Registro_Cambios_Historico")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Tecnicos[("Tecnicos")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read+write"| SH_Tickets[("Tickets")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Tickets_Historico[("Tickets_Historico")]
  Tickets_Service_gs["Tickets_Service.gs"] -->|"read"| SH_Usuarios[("Usuarios")]
```

## 4. Inventario de Modulos (27 Runtime)

| Archivo | Capa | Lineas | KB | Funciones |
| :--- | :--- | ---: | ---: | ---: |
| `Views_Admin.html` | frontend-html | 2359 | 133 | 44 |
| `Views_Auditoria.html` | frontend-html | 2279 | 130 | 40 |
| `Views_Auth_Perfiles.html` | frontend-html | 408 | 18.4 | 7 |
| `UI_CentroNotificaciones.html` | frontend-html | 559 | 26.3 | 19 |
| `UI_MiniMapa.html` | frontend-html | 621 | 29.8 | 16 |
| `UI_TicketCard.html` | frontend-html | 536 | 42.7 | 5 |
| `Views_Bodega.html` | frontend-html | 1351 | 73 | 26 |
| `Views_Programacion.html` | frontend-html | 2966 | 172 | 35 |
| `Views_Reportes.html` | frontend-html | 1658 | 102.2 | 23 |
| `Views_SmartHub.html` | frontend-html | 1932 | 129.2 | 19 |
| `Views_Combustible.html` | frontend-html | 3342 | 194.7 | 78 |
| `Views_Dashboard.html` | frontend-html | 2263 | 125.1 | 46 |
| `Views_Frecuencias.html` | frontend-html | 1841 | 108.1 | 46 |
| `Index.html` | frontend-html | 407 | 27.6 | 3 |
| `Modulo_Combustible.gs` | backend-gas | 1531 | 62.3 | 42 |
| `Modulo_Frecuencias.gs` | backend-gas | 817 | 32 | 17 |
| `Notificaciones.gs` | backend-gas | 428 | 23.1 | 10 |
| `Catalogos_Admin.gs` | backend-gas | 2227 | 90.9 | 54 |
| `Core.gs` | backend-gas | 1302 | 55.2 | 40 |
| `Modulo_Bodega.gs` | backend-gas | 500 | 21.4 | 6 |
| `Programacion.gs` | backend-gas | 765 | 33 | 9 |
| `Brand_Assets.html` | frontend-html | 64 | 54.2 | 1 |
| `CSS_Bundle.html` | frontend-html | 8571 | 173.8 | 0 |
| `FormKit_Core.js.html` | frontend-html | 4805 | 263.9 | 53 |
| `Seguridad_Sesion.gs` | backend-gas | 848 | 31.4 | 26 |
| `Tickets_Service.gs` | backend-gas | 3552 | 163.1 | 54 |
| `App_Core.js.html` | frontend-html | 3113 | 154 | 67 |

## 5. Mapa de Dominios SWR (`TeleOpsStore`)

| Dominio | Archivos que leen/escriben/invalidan |
| :--- | :--- |
| `` | `App_Core.js.html` (invalidateDomain), `App_Core.js.html` (setDomain), `App_Core.js.html` (getDomain), `UI_CentroNotificaciones.html` (setDomain), `UI_CentroNotificaciones.html` (getDomain), `Views_Admin.html` (invalidateDomain), `Views_Auditoria.html` (getDomain), `Views_Auditoria.html` (setDomain), `Views_Bodega.html` (getDomain), `Views_Bodega.html` (setDomain), `Views_Combustible.html` (setDomain), `Views_Combustible.html` (getDomain), `Views_Frecuencias.html` (getDomain), `Views_Frecuencias.html` (setDomain), `Views_Frecuencias.html` (invalidateDomain), `Views_Programacion.html` (getDomain), `Views_Programacion.html` (setDomain), `Views_Reportes.html` (invalidateDomain), `Views_SmartHub.html` (getDomain), `Views_SmartHub.html` (setDomain) |

## 6. Como Regenerar y Consultar

```powershell
# Regenerar tras cambios:
.\tools\generar_grafo.ps1

# Consultar donde vive una funcion y sus lineas exactas:
(Get-Content .\docs\CODEBASE_GRAPH.json | ConvertFrom-Json).functions | Where-Object name -match "aprobarTicket"

# Ver quien llama a un endpoint RPC:
(Get-Content .\docs\CODEBASE_GRAPH.json | ConvertFrom-Json).rpcEdges | Where-Object endpoint -eq "listarTicketsPaginado"
```
