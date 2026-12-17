# Plan: datos que faltan según las planillas de Alejandra y el formulario del Ministerio

Objetivo: comparar lo que hoy guarda y muestra el sistema con lo que se usa en la clínica (dos archivos de Excel) para decidir **qué datos agregar** a la lista de Inventario, a la lista de Taller y al reporte del Ministerio.

> Los archivos originales no se suben al repositorio (son datos de la clínica). Este documento resume solo su estructura y cifras agregadas.

## 1. Los dos archivos

| Archivo | Qué es | Estructura |
|---|---|---|
| **Planilla de respiradores** | Lo que Alejandra llevaba a mano para seguir los respiradores. | 1 hoja, 42 filas, 6 columnas: Equipo, N° de serie, Ubicación, Activo, Inactivo, Observaciones. |
| **Equipamiento central** | Copia en Excel (leída por OCR de un escaneo, con errores de lectura) del **formulario oficial de la Dirección General de Regulación Sanitaria**: "Planilla de equipamiento". | 13 hojas, unas 336 filas de equipos, agrupadas por servicio, con cabecera y declaración jurada al final. |

## 2. Qué exige el formulario del Ministerio

**Cabecera:** fecha, número de expediente, nombre del establecimiento, localidad.

**Columnas por equipo (8):**
1. Equipo (denominación oficial, por ejemplo "Respirador mecánico volumétrico con presión positiva").
2. Marca.
3. Modelo.
4. Número de serie.
5. **Mantenimiento: Interno / Externo** según normativa vigente (también aparece "No requiere").
6. Fecha del último mantenimiento (aparece como mes/año o día/mes/año).
7. Persona física o jurídica (solo equipos que no son propios).
8. CUIT (solo equipos que no son propios).

**Agrupación:** por servicio, con la capacidad de cada uno (por ejemplo "UTI: 25", "UCI: 8", "Quirófano: 8", "UTIN: 10", "UCO: 9", "UTIP: 8", "Oncología: 6", "Sala de parto: 1", más Guardia y Hemodinamia).

**Cierre:** declaración jurada con firma, aclaración, matrícula y cargo del director médico.

## 3. Comparación con el sistema

| Dato | Formulario | Hoy en el sistema | Falta |
|---|---|---|---|
| Denominación oficial del equipo | Sí | Nombre comercial del modelo | Campo de denominación oficial por tipo de equipo |
| Marca y modelo | Sí | **No se guardan.** El reporte los deduce del nombre con una lista de marcas conocidas | Campos reales de marca y modelo |
| N° de serie | Sí | Sí | Marcar "sin número legible" (29 equipos en el formulario figuran como S/N o no visible) |
| **Mantenimiento Interno / Externo** | Sí | **Mal interpretado:** el reporte muestra preventivo/correctivo | Campo "Interno / Externo / No requiere" por equipo |
| Fecha del último mantenimiento | Sí | Existe, pero casi vacía ("sin registrar") | Cargarla (importación) y mostrarla igual que el formulario |
| Persona física o jurídica y CUIT | Sí (no propios) | Hay propietario y CUIT, pero no se distingue persona física o jurídica | Un campo de nombre o razón social bien identificado |
| Servicio y capacidad | Sí | Hay servicio, sin capacidad | Capacidad (camas o puestos) por servicio |
| Cabecera y declaración jurada | Sí | No | Datos del establecimiento y pie con firma |
| Cobertura de equipos | ~336 filas, 40+ tipos | **64 equipos** (solo respiradores y bombas) | Cargar el resto del inventario |

**Hallazgo importante:** el formulario pide "Interno / Externo" por equipo. Es el dato que quitamos de la entrega al taller por no estar validado. Ahora hay evidencia: el Ministerio lo exige, pero **como propiedad del equipo, no de cada orden**.

### Tipos de equipo más frecuentes en el formulario (cifras aproximadas por la lectura OCR)

Canal de monitoreo (25), electrocardiógrafo (16), respirador mecánico (14), desfibrilador y sincronizador (12), equipo de aspiración (12), oxímetro de pulso (10), central de monitoreo (9), laringoscopio y tubos (8), caja de traqueotomía (8), monitor multiparamétrico (8), lámpara cialítica (8), bomba de infusión (8), máquina de anestesia (7) y unos 25 tipos más.

## 4. Lo que Alejandra controla y el sistema no tiene

Salen de la planilla de respiradores:

| Lo que anota | Ejemplos | Qué falta en el sistema |
|---|---|---|
| **"No se encuentra"** | 3 de 42 equipos | Un estado "No localizado" (hoy no hay forma de registrarlo) |
| Ubicación fina dentro del servicio | "UTIP U 4", "pasillo de UTIP", "quirófano" | Ubicación libre o puesto dentro del servicio (hoy solo camas cargadas) |
| Activo / inactivo | 14 "ok", 6 "no", 22 sin completar | Aclarar si equivale a disponible o fuera de servicio |
| Fecha de mantenimiento escrita en observaciones | 14 de 42 | Cargarla como service con fecha (histórico) |
| Observaciones libres del equipo | "lleva a reparación", "pasillo de UTIP" | Campo de observaciones en la ficha del equipo |

## 5. Calidad de los datos de origen

- 42 filas pero **35 series distintas**: 6 filas repetidas.
- 1 equipo sin número de serie y 16 filas sin ubicación.
- Marcas y modelos escritos de muchas formas ("Graphnet", "Graph", "Graphnet TS", "Neo", "Advance", "L3", "Luft 3") y con errores de tipeo.
- En la planilla de respiradores hay 35 series distintas y en el sistema hay 22 respiradores: **faltan unos 13**.
- La copia del formulario viene de un escaneo: **no sirve para importar directo** (muchos textos están mal leídos). Hace falta el archivo original o una revisión manual.

## 6. Propuesta por pantalla

### Inventario (lista)
Sin volver a agregar columnas (no hay scroll horizontal):
- Debajo del nombre: **Marca · Modelo** y la serie. Si no tiene serie legible, una marca visible.
- En la celda de servicio: **Mantenimiento: Interno / Externo** y último mantenimiento.
- Observaciones del equipo (ícono con globo) si las tiene.
- Filtros nuevos: marca, mantenimiento, "sin serie legible", "no se encuentra".

### Taller (lista)
- Marca, modelo y serie debajo del equipo.
- Mantenimiento Interno / Externo y la fecha del último service anterior.
- Observaciones del equipo.

### Reporte del Ministerio (planilla)
Hacerlo **igual al formulario oficial**:
- Cabecera: fecha, expediente, establecimiento, localidad.
- 8 columnas exactas del formulario, agrupado por servicio con su capacidad.
- Columna Mantenimiento con Interno / Externo / No requiere (no preventivo / correctivo).
- Pie con declaración jurada, firma, aclaración y matrícula del director médico.

## 7. Cambios en el modelo de datos

| Cambio | Detalle |
|---|---|
| Equipo | `marca`, `modelo`, `mantenimiento` (INTERNO / EXTERNO / NO_REQUIERE), `serie_legible` (sí / no), `observaciones`, `denominacion_oficial` (o a nivel de tipo) |
| Estado nuevo | `NO_LOCALIZADO` ("No se encuentra") |
| Servicio | `capacidad` (camas o puestos) |
| Titular no propio | `titular_tipo` (persona física o jurídica) junto al nombre y CUIT |
| Establecimiento | tabla o configuración con nombre, localidad, número de expediente y datos del director médico |
| SQL Server | un script nuevo por cada cambio (siguiente número libre), idempotente, como los anteriores |

## 8. Etapas

| Etapa | Qué incluye | Tamaño |
|---|---|---|
| **1. Datos base** | Marca, modelo, mantenimiento (Interno / Externo / No requiere), serie legible y observaciones, con carga y edición en la ficha. Mostrarlos en Inventario y Taller. | Mediano |
| **2. Planilla fiel al Ministerio** | Cabecera, 8 columnas, agrupación por servicio con capacidad y pie con firma, en PDF y Excel. | Mediano |
| **3. Estado "No se encuentra" y ubicación libre** | Estado nuevo, filtro y alerta; ubicación libre dentro del servicio. | Chico a mediano |
| **4. Importación desde Excel** | Subir un Excel, vista previa con errores, normalizar marcas y modelos, detectar series repetidas, asignar servicio y cargar. Corresponde a la historia #45, que está en espera. | Grande |
| **5. Cargar el resto del inventario** | Unos 270 equipos que hoy no están: monitores, ECG, aspiración, etc. Necesita el archivo original. | Depende de la importación |

Orden sugerido: **1 → 2 → 3 → 4 → 5**. La etapa 1 destraba casi todo lo demás y se puede mostrar rápido.

**Criterios de aceptación comunes:** sin scroll horizontal; cada dato nuevo se carga y se edita desde la ficha; el reporte coincide columna por columna con el formulario; pruebas automáticas y script de SQL Server por cada cambio.

## 9. Preguntas nuevas para Alejandra

1. ¿Nos puede pasar el archivo original (no el escaneado) del formulario y la planilla de equipamiento completa?
2. En "Mantenimiento: Interno / Externo", ¿cómo se decide cuál corresponde a cada equipo? ¿Interno es el taller de la clínica y Externo una empresa de servicio?
3. ¿La fecha del último mantenimiento se escribe como mes y año o con día completo?
4. ¿Quién completa y firma la declaración jurada? ¿El expediente y la fecha cambian cada vez que se presenta?
5. ¿Qué significa "activo / inactivo" en la planilla de respiradores? ¿Equivale a disponible o a fuera de servicio?
6. ¿Qué hacen cuando un equipo "no se encuentra"? ¿Quién lo busca y cuándo se da por perdido?
7. ¿La capacidad de cada servicio (camas o puestos) es fija? ¿Quién la actualiza?
8. ¿Hay más planillas como estas (monitores, bombas, otros equipos) que podamos usar para cargar el inventario?

## 10. Riesgos

- El formulario viene de un escaneo con errores: cargar equipos a partir de él sin revisar generaría datos incorrectos.
- Los archivos tienen datos de la clínica: **no se commitean** y las pruebas usan datos inventados.
- Agregar marca, modelo y mantenimiento a mano para 300 equipos no es viable: por eso la importación (etapa 4) es clave.
