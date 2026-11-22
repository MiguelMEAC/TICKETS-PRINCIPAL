# DISENO_Y_SANEAMIENTO_BASE_DE_DATOS.md — Bitácora Maestra de Análisis y Estructuración de Datos

> **Documento Vivo de Trazabilidad y Arquitectura de Datos**  
> **Proyecto:** Sistema de Gestión de Tickets (TeleOps / OCA TICS)  
> **Fecha de Inicio:** Noviembre 2026  
> **Rol:** Analista y Arquitecto de Datos (Sin programación directa de código)

---

## 1. OBJETIVO GENERAL
Estructurar, sanear, normalizar y elevar a estándar de producción las bases de datos maestras de la empresa:
1. **Infraestructura** (Nodos, Torres, POPs, Enlaces).
2. **Clientes** (Particulares, Corporativos, Puntos de Servicio).
3. **Escuelas** (Sedes Educativas Públicas y Rurales).
4. **Materiales** (Insumos, Equipos de Red, Fibra y Radio).

*(Las tablas de `Tecnicos` y `Usuarios` se mantienen intactas según directriz).*

---

## 2. DIAGNÓSTICO DE ACCESO A DATOS
- **Base de Datos en Producción (Cloud):** Google Sheets (`1RIac2LzWUsBUYQSEQEzvqMgtB_TDO4oVHQwcjcLxSzM`). Al estar en la nube, el entorno local no tiene conexión directa de lectura de celdas salvo que se importen archivos locales o se ejecuten servicios autorizados.
- **Bases de Datos de la Empresa (Fuente Original):** El usuario dispone de los archivos maestros de la empresa (Excel / CSV) para ser analizados, saneados y posteriormente cargados (*push* limpio).

---

## 3. MAPA RELACIONAL CONCEPTUAL (ENTIDAD - RELACIÓN)

```mermaid
erDiagram
    INFRAESTRUCTURA ||--o{ INFRAESTRUCTURA : "depende_de (Jerarquía)"
    INFRAESTRUCTURA ||--o{ FRECUENCIAS_NODOS : "aloja (APs/Sectores)"
    INFRAESTRUCTURA ||--o{ CLIENTES : "sirve_a (Nodo/POP)"
    INFRAESTRUCTURA ||--o{ ESCUELAS : "sirve_a (Nodo/Torre)"
    
    CLIENTES ||--o{ TICKETS : "genera (OR-XXXX)"
    ESCUELAS ||--o{ TICKETS : "genera (OR-XXXX)"
    INFRAESTRUCTURA ||--o{ TICKETS : "genera (INT-XXXX)"
    
    ACTIVIDADES ||--o{ TICKETS : "tipifica (Puntos/SLA)"
    TICKETS ||--o{ ASIGNACIONES : "despacha (Append-Only)"
    TECNICOS ||--o{ ASIGNACIONES : "atiende"
    TICKETS ||--o{ REGISTRO_CAMBIOS : "audita (Trazabilidad)"
```

---

## 4. MATRIZ DE INTEGRIDAD Y REGLAS DE SANEAMIENTO

| Entidad | Campo Clave | Regla de Oro de Integridad | Riesgo si está sucio |
| :--- | :--- | :--- | :--- |
| **Infraestructura** | `infra_id` (`INF-xxxx`) | Coordenadas GPS válidas (`latitud`, `longitud`), `zona` normalizada, `depende_de` referenciado. | Nodos flotantes en el mapa, imposibilidad de cálculo de azimut o caída masiva en cadena no detectable. |
| **Clientes** | `cliente_id` (`CLI-xxxx`) | `zona` idéntica a catálogo de Técnicos, `nodo` existente en Infraestructura, `telefono` con formato numérico saneado. | Cuadrillas fuera de zona, despacho ciego, Mini-Mapa no carga ubicación. |
| **Escuelas** | `escuela_id` (`ESC-xxxx`) | `codigo_dane` único y estandarizado, `establecimiento` vs `sede` claros, `contacto_docente` y `telefono`. | Desorientación en visitas técnicas a zonas rurales, tickets duplicados por sede. |
| **Materiales** | `material_id` (`MAT-xxxx`) | `nombre` estandarizado, `unidad` (m, und, kit), `tecnologia` (FTTH, RF, Pasivo, Eléctrico). | Bodega despacha insumos incompatibles, error en liquidación de materiales por ticket. |

---

## 5. AUDITORÍA FORENSE INICIAL (`BD TICKETS.xlsx`)

- **Escuelas (1,594 sedes):** 100% Código DANE, 99.8% Contacto Docente, 98.8% GPS válido. Salud: Excelente.
- **Infraestructura (410 registros):** 97.3% con jerarquía `depende_de`, 95.9% con GPS. Salud: Muy buena.
- **Clientes (1,308 registros):** 97.9% sin tecnología, 54.9% sin teléfono, 53.7% sin nodo, 26.3% sin GPS. Salud: Crítica (Foco principal de saneamiento).
- **Materiales (535 registros):** Inconsistencias tipográficas y duplicidad de unidades (UND vs Unidad, MTS vs CMS).

---

## 6. ACUERDOS Y REGLAS DE SANEAMIENTO CONFIRMADAS

1. **Unificación Geográfica de 'El Carmen de Chucurí':**
   - Se homologa en toda la base de datos (especialmente en `Escuelas`) el nombre oficial canónico: **`EL CARMEN DE CHUCURI`** (reemplazando `'EL CARMEN'`).
   - Las 9 zonas canónicas oficiales son: `BARBOSA`, `SAN GIL`, `BUCARAMANGA`, `PIEDECUESTA`, `FLORIDABLANCA`, `EL CARMEN DE CHUCURI`, `CIMITARRA`, `MALAGA`, `SABANA DE TORRES`.

2. **Inferencia y Cruce de Tecnología en Clientes:**
   - Regla geográfica base: Clientes de `PIEDECUESTA` y `BUCARAMANGA` son prioritariamente `FIBRAOPTICA` / `FTTH`. Clientes de `CIMITARRA`, `SABANA DE TORRES`, `EL CARMEN DE CHUCURI`, `SAN GIL`, `MALAGA`, `BARBOSA` son `RADIOENLACE`.
   - Se contrastará con la base original o planes contratados para asignación al 100%.

3. **Cruce de Nodos e IPs con The Dude (MikroTik):**
   - Para resolver los 703 clientes sin nodo, se utilizará el archivo/export de *The Dude* cruzando submapas, IPs o nombres de dispositivos para amarrar cada cliente a su torre/salto/nodo exacto.

4. **Estandarización de Materiales:**
   - Las unidades de medida quedan estrictamente restringidas a: **`UND`**, **`MTS`** y **`KIT`**.
   - Los tipos de material se normalizan a: `EQUIPO`, `CONSUMIBLE`, `HERRAMIENTA`.

---

## 7. PROTOCOLO DE RECEPCIÓN Y CRUCE DE BASES ORIGINALES

Los archivos originales de la empresa se depositan en el directorio:
📁 `data/originales/`

- `BD GLOBAL DE LA EMPRESA (PRINCIPAL DE CLIENTES).xlsx` (3,113 registros)
- `CSV DEL DUDE.csv` (5,940 dispositivos de red)
- `BD ESCUELAS 2.xlsx` (2,585 sedes educativas)
- `BD ESCUELAS 1.xlsx` (1,208 sedes beneficiadas)
- `BD INFRAESTRUCTURA.xlsx` (557 nodos en 'BASE DE DATOS INFRAESTRUCTURA')
- `BD DE MATERIALES.xlsx` (539 materiales válidos)

---

## 8. ANÁLISIS CLÍNICO FORENSE DE ARCHIVOS ORIGINALES

### 8.1. `BD GLOBAL DE LA EMPRESA (PRINCIPAL DE CLIENTES).xlsx`
- **Volumen:** 3,113 registros, 28 columnas.
- **Descubrimiento Clave (`Grupo Afinidad`):** Es la llave maestra para segregar la base de datos:
  - `SEDE EDUCATIVA`: 1,591 registros (Escuelas públicas mezcladas en el facturador).
  - `INFRAESTRUCTURA`: 346 registros (Torres y rebotes).
  - `ANULADO`: 237 registros (Descarte total).
  - `CLIENTES RETIRADOS`: 72 registros (Cargados con `activo = FALSE`).
  - `CLIENTES REALES PARTICULARES`: ~846 registros (`CLIENTES RADIO 2 - MESA DE LOS`, `CLIENTES RADIO`, `CORPORATIVOS SAE`, `FLORA CLUB`, etc.).
- **Datos Rescatados:** 98.8% con número telefónico real (3,076 registros) y 63.4% con MAC.
- **Arquitectura de Identificadores de Cliente:**
  - `cliente_id`: ID único auto-generado por el sistema de tickets (`CLI-xxxx`).
  - `numero_abonado`: Código en SAE Plus (opcional para permitir viabilidades).
  - `cedula` / `documento`: Documento de identidad del titular.

### 8.2. `CSV DEL DUDE.csv`
- **Volumen:** 5,940 dispositivos, 8 columnas (`Flag`, `Name`, `Addresses`, `MAC`, `Type`, `Maps`).
- **Nodos Identificados:** 445 submapas (`Maps`), como `TORRE PLAYON`, `TORRE ANDES`, `NODO TORRE LEBRIJA`, `NODO NATURA BUCARAMANGA`.
- **Utilidad:** Amarra equipos de clientes y escuelas al submapa/nodo correspondiente mediante IP o nomenclatura del equipo (`ID - ST - NOMBRE`).

### 8.3. `BD ESCUELAS 3.xlsx` (La Base Maestra de Monitoreo Activo) y BD 1 & 2
- **Volumen Real Activo:** **1,592 sedes educativas activas** (las de `BD ESCUELAS 3.xlsx` y `BD 1`). Las 2,585 de `BD 2` contienen sedes históricas o no contratadas que no se cargarán.
- **Jerarquía de Contactos Confirmada:**
  - `contacto_docente` (Principal para visitas técnicas de cuadrillas).
  - `contacto_rector` (Secundario / institucional de respaldo, extraído de BD 2).
  - Teléfonos docentes: 98.6% de cobertura (1,569 sedes con celular al día).
- **Mapeo de Proveedores y Terceros (`CUAL PROVEEDOR`):**
  - Red Propia OCA TICS: 1,189 sedes (`RED OCA`).
  - Aliado ATENEA: 159 sedes.
  - Satelital STARLINK: 139 sedes remotas.
  - Otros Terceros (Fibra/Radio): Fiber System (17), Mega Store (15), Don Ulises (9), Reyto (9), Easy Tec (7), etc.
- **Normalización de Zonas Requerida en Escuelas:**
  - `SABANA` ➔ `SABANA DE TORRES`.
  - `EL CARMEN` ➔ `EL CARMEN DE CHUCURI`.
  - `SANGIL` ➔ `SAN GIL`.

### 8.4. `BD INFRAESTRUCTURA.xlsx`
- **Volumen:** 557 filas reales en 'BASE DE DATOS INFRAESTRUCTURA'.
- **Jerarquía:** 399 con `depende_de` registrado. Coordenadas, altura, tipo (`REBOTE`, `SALTO`, `TORRE`), contratista, propietario y contacto.

### 8.5. `BD DE MATERIALES.xlsx`
- **Volumen:** 539 ítems válidos.
- **Estandarización requerida:** Tipos (`EQUIPO`, `CONSUMIBLE`, `HERRAMIENTA`), marcas reconocidas (`UBIQUITI`, `MIKROTIK`, `MIMOSA`, etc.), y unidades homologadas estrictamente a `UND`, `MTS` y `KIT`.
- **Blindaje en Formularios CRUD:** Se restringen los selectores en `FormKit_Core.js.html` y filtros en `Views_Admin.html` (respaldado por homologación automática en `Catalogos_Admin.gs:guardarEntidadAdmin`) para impedir unidades obsoletas (`Unidad`, `CMS`, `KM`).

---

## 9. ACUERDOS Y REGLAS DE SANEAMIENTO RATIFICADAS (NOVIEMBRE 2026)

1. **Tabla Escuelas:**
   - **Proveedor de Red:** Se ratifica la incorporación del campo `proveedor_red` (`RED OCA`, `ATENEA`, `STARLINK`, `TERCERO`) para distinguir incidencias de red propia vs satelital/aliados.
   - **Zonas Oficiales Homologadas:** `'SABANA'` ➔ `'SABANA DE TORRES'`, `'EL CARMEN'` ➔ `'EL CARMEN DE CHUCURI'`, `'SANGIL'` ➔ `'SAN GIL'`.
   - **Jerarquía de Contactos:** Primario = `contacto_docente` (para cuadrillas en campo); Secundario = `contacto_rector` (institucional).

2. **Tabla Infraestructura (Nodos):**
   - **Volumen Canónico:** Se mantienen estrictamente los **410 nodos** existentes en `BD TICKETS`.
   - **Conversión de Coordenadas:** Conversión matemática del 100% de las 206 coordenadas en formato DMS (Grados, Minutos, Segundos) a decimal estricto (`latitud`, `longitud`).
   - **Rescate de Coordenadas Vacías:** De los 17 nodos vacíos, 10 corresponden a *Rebotes en Escuelas Rurales* (`REBOTE ABISINIA`, `REBOTE E.R. POPOA NORTE`, `REBOTE E.R. SABANA LARGA`, `REBOTE BETANIA`, `REBOTE PALMAS`, `REBOTE MONJAS`, `REBOTE MIRAFLORES`, `REBOTE E.R CHOROLO MEDIO`, `REBOTE E.R SITIO NUEVO`, `REBOTE GUAVATA`), cuyas coordenadas se rescatan de la tabla `Escuelas`. Más 3 rescatadas de `BD INFRAESTRUCTURA` (`REBOTE EL PUERTO`, `REBOTE E.R. LA ESPUMA`, `NODO FO ENS FRANCISCO PAULA SANTANDER`), logrando un 99.3% de cobertura GPS.
   - **Enriquecimiento:** Se inyectan `propietario` del predio y `telefono_contacto` desde `BD INFRAESTRUCTURA.xlsx`.

3. **Tabla Materiales:**
   - Se reemplaza el catálogo actual por los **539 materiales oficiales**.
   - Unidades permitidas: estrictamente `UND`, `MTS`, `KIT`.
   - Tipos permitidos: estrictamente `EQUIPO`, `CONSUMIBLE`, `HERRAMIENTA`.
   - Modificación implementada en frontend/backend: `FormKit_Core.js.html` y `Catalogos_Admin.gs` homologan unidades estrictamente a `UND`, `MTS`, `KIT` y normalizan zonas (`EL CARMEN DE CHUCURI`).
- **Motor de Acceso O(1) y Delta Sync (v89):** `Core.gs` implementa índices `{ [id]: rowNumber }` en `CacheService` (`obtenerIndiceFilasO1_`, `leerFilaPorIdO1_`, `updatePorIdO1_`) y `Tickets_Service.gs` implementa `obtenerBootstrapInicial` y `obtenerDeltaSync(clientVersion)` para eliminar escaneos lineales completos en mutaciones.

---

## 10. RESOLUCIÓN DE HALLAZGOS EN CLIENTES E INFRAESTRUCTURA (RATIFICADA)

1. **Depuración de Tareas Operativas Ficticias (52 registros):**
   - Se eliminan de la tabla `Clientes`.
   - Se incorporan como Actividades Operativas en el catálogo `Actividades` (`tipo_entidad = 'INTERNO'`) para soportar tickets de gestión interna (`INT-xxxx`):
     - Mantenimiento Preventivo / Correctivo de Vehículo (Moto / Carro).
     - Logística y Envío / Recogida de Encomiendas.
     - Diligencias Administrativas y Corresponsal Bancario.
     - Estudio de Factibilidad / Viabilidad Técnica en Sitio.

2. **Abonados de Infraestructura / Dueños de Predios y Saltos (164 registros):**
   - Se conservan en la tabla `Clientes` asignándoles tecnología `RADIOENLACE` y su zona oficial.
   - Normalización de nombres: se extrae el nombre limpio del titular y se preserva el salto/finca amarrado en el campo `nodo` y en la `direccion` (ej: `RAUL ALVARADO`, nodo: `SALTO ALBANIA`, dir: `CASA SALTO ALBANIA`).

3. **Estandarización de Clientes Multi-Sede (Ej: CAJASAN - 17 sedes):**
   - Se conservan como entidades individuales con su municipio, coordenadas GPS y zona oficial.
   - Nomenclatura canónica unificada: `EMPRESA - [SEDE / ESTABLECIMIENTO]` (ej: `CAJASAN - SEDE SOTOMAYOR`, `CAJASAN - SEDE TOPOCORO`, `CAJASAN - HOTEL GUARIGUA SAN GIL`).

4. **Sufijos en Nombres y Celulares Científicos:**
   - Se eliminan sufijos como `-BOLIVAR`, `-BARBOSA`, `-BERLIN` del nombre del cliente, ubicando el municipio respectivo y asociando la zona oficial correspondiente (ej: `BOLIVAR` ➔ `BARBOSA`, `RUITOQUE` ➔ `PIEDECUESTA`).
   - Se convierten todos los números en notación científica (`3.115283215E9`) a números celulares limpios de 10 dígitos (`3115283215`).

5. **Nodos Atípicos en Infraestructura:**
   - `INF109 (REBOTES DE TERCEROS)`: Se conserva como comodín de infraestructura sin coordenadas.
   - `INF396 (CLIENTE FIBRA DIAMANTE)`: Se retira de `Infraestructura` y se clasifica en `Clientes` como `CLIENTE CORPORATIVO FIBRA DIAMANTE - URBAMARES` (Tecnología: `FIBRAOPTICA`, Nodo: `URBAMARES`, Zona: `BUCARAMANGA`).
   - Se inyectan las 13 coordenadas rescatadas a los rebotes en escuelas y nodos.

---

## 11. ANÁLISIS FORENSE DE TELÉFONOS MÚLTIPLES Y NOTAS EN LA MISMA CELDA

### 11.1. Conteo Forense de Casos Detectados:
- **Escuelas (`BD TICKETS`):** **128 sedes** contienen 2 o más números de teléfono en la misma celda (principalmente en `telefono_respaldo` y `contacto_docente`).
  - Además, **29 sedes** tienen notas de texto mezcladas con el número (ej: `"PROFESOR 3134097385 //// 3158337513"`, `"315 7355956 // profe daniella 3118512499"`, `"Rector 3158313294"`, `"312 7182343(MANIPULADORA DE ALIMENTOS)"`).
- **Infraestructura (`BD TICKETS`):** **112 nodos** presentan números múltiples en `telefono_contacto` separados por `/`, `-`, `,`, `y` o saltos de línea (ej: `"3046541963 - 3144867183"`, `"315 7391226 - 3118092746 - 316 6298514"`, `"3207011908 - 3144052605 -- viviente 3144052605"`, `"3022165453 / 3187403287 / 315 8531003 / 3174251004"` con hasta 4 números).
- **Archivos Originales:**
  - En `BD ESCUELAS 2.xlsx`: **708 registros** con teléfonos múltiples en la columna `TELEFONO`.
  - En `BD INFRAESTRUCTURA.xlsx`: **136 registros** con teléfonos múltiples.

### 11.2. Protocolo de Desagregación y Asignación Limpia:
Dado que el esquema del sistema ya cuenta con los campos `telefono`, `telefono_respaldo`, `contacto_respaldo_nombre` y `contacto_respaldo_cargo`:
1. **Teléfono 1 (Principal):** Se extrae el primer número celular válido de 10 dígitos y se aloja en `telefono` (o `telefono_contacto`).
2. **Teléfono 2 (Respaldo):** Se extrae el segundo número celular y se aloja en `telefono_respaldo`.
3. **Rescate de Nombres y Cargos Ocultos:** Cuando la celda contenga texto descriptivo (ej: `Rector`, `Profe Daniella`, `Viviente`), el nombre se traslada a `contacto_respaldo_nombre` y el rol a `contacto_respaldo_cargo`.
4. **Teléfonos 3 o Superiores (Extras):** Si hay 3 o más teléfonos (ej: los 4 números del nodo Sabana de Torres), se conservan limpios separados por coma en `telefono_respaldo` (`3187403287, 3158531003`).

---

## 12. RATIFICACIÓN DE REGLAS GLOBALES FINALES (NOVIEMBRE 2026)

1. **Saneamiento de Cédulas y Teléfonos en Usuarios y Técnicos:**
   - Se eliminan todos los formatos en notación científica (`1.005461334E9`).
   - Se convierten a cadenas numéricas limpias de 10 dígitos (`1005461334`) para blindar el módulo de **Login con Cédula** y garantizar coincidencia exacta de strings en autenticación.

2. **Corrección Ortográfica de Actividades (Garantía de Puntos SLA):**
   - Se corrigen los nombres de actividades oficiales para asegurar compatibilidad con el motor de cálculo en `Core.gs` (`calcularPuntosTipologia_`):
     - `ACT-0010`: `'INTALACION CLIENTE FIBRA OPTICA'` ➔ `'INSTALACION CLIENTE FIBRA OPTICA'`
     - `ACT-0008`: `'MATENIMIENTO PREVENTIVO CLIENTE FRIBA OPTICA'` ➔ `'MANTENIMIENTO PREVENTIVO CLIENTE FIBRA OPTICA'`
     - `ACT-0007`: `'MATENIMIENTO CORECTIVO CLIENTE FIBRA OPTICA'` ➔ `'MANTENIMIENTO CORRECTIVO CLIENTE FIBRA OPTICA'`
     - `ACT-0012`: `'INSTALACION CLEINTES RADIO REFERIDO'` ➔ `'INSTALACION CLIENTES RADIO REFERIDO'`
     - `ACT-0013`: `'INSTALAR CLIENTE COORPORATIVO'` ➔ `'INSTALACION CLIENTE CORPORATIVO'`
     - `ACT-0019`: `'DESINSTALACION CLIENTE COOPORATIVO'` ➔ `'DESINSTALACION CLIENTE CORPORATIVO'`
     - `ACT-0020`: `'DESISNTALACION INFRAESTRUCTURA'` ➔ `'DESINSTALACION INFRAESTRUCTURA'`
     - `ACT-0028`: `'MT PRTV ESCUELA'` ➔ `'MANTENIMIENTO PREVENTIVO ESCUELA'`
   - Se añaden las 4 actividades operativas internas (`tipo_entidad = 'INTERNO'`) para soportar los tickets internos sin clientes ficticios.

3. **Homologación de Nodos en `Frecuencias_Nodos`:**
   - Se garantiza que el 100% de los nodos en `Frecuencias_Nodos` correspondan exactamente a un nombre en `Infraestructura`:
     - `'SALTO BUENOS AIRES'` ➔ `'NODO TORRE BUENOS AIRES'`
     - `'TORRE CURITI'` ➔ `'NODO TORRE CURITI'`
   - Esto habilita el 100% de los espectros de radiofrecuencia (AirView) en la interfaz.

4. **Preservación Inmutable de IDs (`cliente_id`):**
   - Los clientes activos actuales conservan de forma inmutable su `cliente_id` original para salvaguardar la integridad referencial con los tickets históricos (`OR-0001`, `OR-0004`, etc.).
   - Los nuevos clientes incorporados de `BD GLOBAL` se indexarán al final de la tabla continuando el consecutivo (`CLI-1309`, `CLI-1310`...).

5. **Conversión Universal de Fechas Seriales de Excel (`46323.566...`):**
   - En Excel y Google Sheets, las fechas se almacenan internamente como un número serial de días transcurridos desde el 30 de diciembre de 1899 (ej: `46323.56647284722` ➔ `2026-10-28 13:35:43`).
   - Se procesaron y convirtieron todas las columnas de fecha (`fecha_creacion`, `fecha_actualizacion`, `fecha_programada`, `fecha_registro`, `fecha`) de seriales numéricos crudos a formato de texto legible estándar ISO: **`YYYY-MM-DD HH:mm:ss`** (o `YYYY-MM-DD`), erradicando este artefacto de todo el libro maestro.

---

## 13. RESULTADOS DE LA AUDITORÍA DE CALIDAD Y GENERACIÓN DEL LIBRO MAESTRO

El script automatizado `scratch/sanear_y_fusionar_bd.py` consolidó y generó con éxito el libro canónico de producción:
**`data/BD_TICKETS_SANEADA.xlsx`** (473 KB, 16 hojas canónicas sincronizadas al 100% con `Core.gs`).

### 13.1. Métricas Globales de Calidad y Cero Defectos:
- **Total de celdas de texto auditadas:** 68,295 celdas.
- **Valores en notación científica (`3.16E9`):** **0 (CERO)**. Erradicado al 100%.
- **Fechas seriales crudas de Excel (`46323.566...`):** **0 (CERO)**. Erradicado al 100%.
- **IDs duplicados:** **0 (CERO)** en todas las entidades primarias.
- **Nodos huérfanos en `Frecuencias_Nodos`:** **0 (CERO)** (100% amarrados a `Infraestructura`).

### 13.2. Censo Detallado por Hoja Canónica:
| # | Hoja | Registros de Datos | Columnas | Estado y Resumen de Saneamiento |
|---|---|---|---|---|
| 1 | `Usuarios` | 8 | 7 | Cédulas y teléfonos limpios (10 dígitos). Habilitado para Login con Cédula. |
| 2 | `Clientes` | 1,682 | 20 | 52 tareas ficticias eliminadas; 164 saltos clasificados; CAJASAN normalizado; 100% zonas oficiales; enriquecido con BD GLOBAL. |
| 3 | `Escuelas` | 1,592 | 21 | 1,592 DANEs de 12 dígitos recuperados intactos; `proveedor_red` asignado; 1,547 con GPS decimal (97.2%); contactos desglosados. |
| 4 | `Materiales` | 539 | 8 | Unidades bloqueadas estrictamente a `UND` y `MTS`; tipos a `HERRAMIENTA`, `EQUIPO`, `CONSUMIBLE`; fechas accidentales en referencias depuradas. |
| 5 | `Infraestructura` | 410 | 19 | 408 nodos con GPS decimal (99.5%); propietarios, teléfonos dobles y cargos desagregados. |
| 6 | `Actividades` | 32 | 7 | 8 errores tipográficos corregidos (puntos/bonificaciones SLA blindados); 4 actividades internas agregadas. |
| 7 | `Tecnicos` | 12 | 8 | Cédulas y celulares limpios (10 dígitos); 100% asignados a zonas oficiales. |
| 8 | `Frecuencias_Nodos` | 226 | 12 | 19 nodos RF únicos, 0 huérfanos; nombres homologados; columna `azimut` eliminada; fechas convertidas a ISO. |
| 9 | `Tickets` | 14 | 19 | 14 tickets operativos preservados con fechas en formato ISO y estados válidos. |
| 10 | `Asignaciones` | 61 | 13 | Fechas y horas estandarizadas a ISO; integridad referencial con técnicos. |
| 11 | `Registro_Cambios` | 193 | 10 | Fechas ISO; notación científica en valores anteriores/nuevos convertida a enteros limpios. |
| 12 | `Config_Notificaciones` | 2 | 4 | Fechas ISO; llaves maestras de Web Push y Email configuradas. |
| 13 | `Notificaciones_Log` | 0 (Estructura lista) | 8 | Esquema maestro listo para auditoría de envíos de alertas. |
| 14 | `Tickets_Historico` | 0 (Estructura lista) | 19 | Esquema maestro idéntico a `Tickets` para archivado automático. |
| 15 | `Asignaciones_Historico` | 0 (Estructura lista) | 13 | Esquema maestro idéntico a `Asignaciones` para archivado automático. |
| 16 | `Registro_Cambios_Historico` | 0 (Estructura lista) | 10 | Esquema maestro idéntico a `Registro_Cambios` para archivado automático. |
