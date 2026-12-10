# Diagrama Entidad-Relación (DER) y Diccionario de Datos
## Gestión de Equipamiento y Trazabilidad - Clínica Privada Vélez Sarsfield

* **Proyecto:** Sistema de Gestión, Trazabilidad y Bioseguridad de Equipamiento Biomédico
* **Autor:** Martín Sciarra (Legajo 69650 - DNI 40.107.751)
* **Organización:** Clínica Privada Vélez Sarsfield (Córdoba)
* **Motor de Base de Datos:** Microsoft SQL Server (Transact-SQL)
* **Versión:** 1.0 (Diseño Lógico y Físico Normalizado)
* **Fecha:** Octubre 2026

---

## 1. Visión General de la Arquitectura de Datos

La arquitectura de datos se concibe bajo una estrategia de **extensión no invasiva**, desacoplada en dos capas complementarias para convivir armoniosamente con los sistemas preexistentes de la clínica:

```
┌────────────────────────────────────────────────────────────────────────┐
│ 1. CAPA INSTITUCIONAL LEGADA (Tablas Preexistentes de la Clínica)      │
│    • sucursales (Sede Central, Norte, Ruta 20)                         │
│    • depositos (Servicios clínicos / Talleres de scriptstock.sql)      │
│    • habitaciones (Camas y sectores de internación general)            │
│    • articulos (Catálogo maestro de modelos y marcas electromédicas)   │
│    • usuarios (Cuentas del personal institucional)                     │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ (Integración por FKs)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 2. CAPA DE TRAZABILIDAD Y BIOSEGURIDAD (Nuevas Entidades del Sistema)   │
│    • ubicaciones (Tabla unificadora de depósitos y camas de hospital)  │
│    • equipos_biomedicos (Instancias físicas serializadas con QR)       │
│    • movimientos_equipos (Historial de traslados, custodias y LT8)     │
│    • mantenimientos_equipos (Órdenes de service, remitos y control)    │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Diagrama Entidad-Relación Visual (Mermaid)

```mermaid
erDiagram
    %% RELACIONES ENTRE CAPA LEGADA Y UNIFICADA
    sucursales ||--o{ depositos : "agrupa"
    sucursales ||--o{ habitaciones : "aloja"
    sucursales ||--o{ ubicaciones : "sede_territorial"
    depositos ||--o| ubicaciones : "mapea_deposito"
    habitaciones ||--o| ubicaciones : "mapea_habitacion"
    depositos ||--o{ equipos_biomedicos : "servicio_propietario"
    articulos ||--o{ equipos_biomedicos : "clasifica_modelo"
    usuarios ||--o{ movimientos_equipos : "entrega_o_recibe"
    usuarios ||--o{ mantenimientos_equipos : "gestiona_taller"

    %% RELACIONES DEL NÚCLEO DE TRAZABILIDAD
    ubicaciones ||--o{ equipos_biomedicos : "localizacion_actual"
    ubicaciones ||--o{ movimientos_equipos : "origen_traslado"
    ubicaciones ||--o{ movimientos_equipos : "destino_traslado"
    equipos_biomedicos ||--o{ movimientos_equipos : "activo_trasladado"
    equipos_biomedicos ||--o{ mantenimientos_equipos : "activo_intervenido"

    sucursales {
        numeric id_sucursal PK
        string nombre "Central / Norte / Ruta 20"
        string direccion
        numeric internados
    }

    depositos {
        numeric id_depositos PK
        string nombre "UTI / UTIP / Neo / Quirófano"
        numeric id_sucursal FK
    }

    habitaciones {
        numeric id_habitacion PK
        string numero "Hab. 280, Cama 104"
        string piso "Piso 2, Piso 1"
        numeric id_sucursal FK
    }

    articulos {
        numeric articulo PK
        string nombre "Respirador Graph TS / Bomba Lexx"
        string stock
    }

    usuarios {
        numeric id_usuarios PK
        string login_name
        string nombre
        string email
        string rol "ADMIN / SUPERVISOR_AREA / SUPERVISOR_GENERAL / TECNICO"
        string activo
    }

    ubicaciones {
        int id_ubicacion PK
        numeric id_sucursal FK "Sede institucional"
        string nombre "Piso 2 - Habitación 214"
        string tipo_ubicacion "HABITACION / DEPOSITO / SERVICIO / TALLER"
        string sector_piso "Piso 2 / Planta Baja"
        numeric id_deposito_legacy FK "Opcional"
        numeric id_habitacion_legacy FK "Opcional"
        bit activo
    }

    equipos_biomedicos {
        int id_equipo PK
        numeric articulo_id FK "FK a articulos"
        string numero_serie UK "Serial de fábrica único"
        string numero_sticker "Identificador visible (1..32)"
        string codigo_qr "Token/hash único para escaneo"
        string estado_operativo "DISPONIBLE / EN_USO / EN_MANTENIMIENTO / DE_BAJA"
        numeric deposito_propietario_id FK "Servicio base"
        int ubicacion_actual_id FK "Dónde está hoy"
        bit habilitado_ministerio "1: Declarado / 0: En trámite o internación"
        bit es_propio "1: Propio / 0: Comodato"
        string propietario_tercero "Empresa si es comodato"
        string cuit_tercero "CUIT oficial"
    }

    movimientos_equipos {
        int id_movimiento PK
        int id_equipo FK "FK a equipos_biomedicos"
        int ubicacion_origen_id FK "FK a ubicaciones"
        int ubicacion_destino_id FK "FK a ubicaciones"
        datetime fecha_salida "Inicio de préstamo"
        datetime fecha_retorno_estimada "Cálculo auto (+48h)"
        datetime fecha_retorno_real "Momento de devolución"
        bit desinfeccion_realizada "1: Protocolo LT8 15 min cumplido"
        numeric usuario_envia_id FK "Opcional (Supervisor emisor)"
        numeric usuario_recibe_id FK "Responsable de retorno y LT8"
        string estado_movimiento "EN_CURSO / DEVUELTO / RECLAMADO"
        string observaciones
    }

    mantenimientos_equipos {
        int id_mantenimiento PK
        int id_equipo FK "FK a equipos_biomedicos"
        datetime fecha_envio "Salida a service"
        string falla_declarada "Alarma presión, volumen mínimo"
        string tipo_taller "INTERNO / EXTERNO"
        string proveedor_externo "Tecme, Leistung, etc."
        string numero_remito_externo "Remito papel ministerial"
        string motivo_excepcion_remito "Remito fuera de formato"
        string numero_acta_papel "Folio Libro Entrega y Recibo"
        datetime fecha_devolucion "Retorno de taller"
        string numero_serie_devuelto "Validación obligatoria anti-fuga"
        numeric usuario_entrego_id FK "FK a usuarios"
        numeric usuario_recibio_id FK "FK a usuarios"
        string estado_orden "ABIERTA / EN_REPARACION / CERRADA"
    }
```

---

## 3. Diccionario de Datos Detallado

A continuación se detalla la estructura física de cada tabla con sus tipos de datos en **Microsoft SQL Server (T-SQL)**, restricciones y reglas de negocio:

### 3.1. Tabla `ubicaciones` (Capa Unificadora)
* **Propósito:** Resuelve la heterogeneidad entre los depósitos clínicos (`depositos`) y las camas de internación (`habitaciones`), unificando todos los destinos físicos en una sola entidad para transferencias transparentes.

| Campo | Tipo SQL | Nulo | Clave / Restricción | Descripción y Regla de Negocio |
| :--- | :--- | :---: | :---: | :--- |
| `id_ubicacion` | `INT IDENTITY(1,1)` | No | **PK** | Identificador unívoco de la ubicación. |
| `id_sucursal` | `NUMERIC(18,0)` | No | **FK** $\rightarrow$ `sucursales` | Sucursal física (Central, Norte, Ruta 20). |
| `nombre` | `VARCHAR(100)` | No | — | Denominación legible (ej. *"Piso 2 - Habitación 214"*, *"UTI Central"*). |
| `tipo_ubicacion` | `VARCHAR(20)` | No | `CHECK IN ('HABITACION', 'DEPOSITO', 'SERVICIO', 'TALLER')` | Clasificación funcional del espacio físico. |
| `sector_piso` | `VARCHAR(50)` | Sí | — | Agrupador de planta (ej. *"Piso 2"*, *"Planta Baja"*, *"Subsuelo"*). |
| `id_deposito_legacy` | `NUMERIC(18,0)` | Sí | **FK** $\rightarrow$ `depositos` | Vínculo opcional si la ubicación proviene de un depósito del sistema legado. |
| `id_habitacion_legacy`| `NUMERIC(18,0)` | Sí | **FK** $\rightarrow$ `habitaciones` | Vínculo opcional si proviene del maestro de habitaciones. |
| `activo` | `BIT` | No | `DEFAULT 1` | 1: Activo / 0: Clausurado o inhabilitado temporalmente. |

---

### 3.2. Tabla `equipos_biomedicos` (Activos Serializados)
* **Propósito:** Individualiza cada máquina física real, gestionando su criticidad, números visibles, códigos QR y condición legal ante el Ministerio de Salud.

| Campo | Tipo SQL | Nulo | Clave / Restricción | Descripción y Regla de Negocio |
| :--- | :--- | :---: | :---: | :--- |
| `id_equipo` | `INT IDENTITY(1,1)` | No | **PK** | Identificador interno de la máquina. |
| `articulo_id` | `NUMERIC(18,0)` | No | **FK** $\rightarrow$ `articulos` | Referencia al catálogo de marca y modelo institucional. |
| `numero_serie` | `VARCHAR(50)` | No | **UK** | Número de serie de fábrica. **Único e inmutable**; previene la duplicación y fugas. |
| `numero_sticker` | `VARCHAR(20)` | Sí | — | Identificador visible a simple vista (ej. **1 al 32** para bombas Lexx). |
| `codigo_qr` | `VARCHAR(64)` | No | **UK** | Token/Hash alfanumérico único para renderizado y escaneo de código QR. |
| `estado_operativo` | `VARCHAR(20)` | No | `CHECK IN ('DISPONIBLE', 'EN_USO', 'EN_MANTENIMIENTO', 'DE_BAJA')` | Estado del activo. Inicializa en `DISPONIBLE`. No se edita en la ficha (MNT-07): `EN_USO` y `EN_MANTENIMIENTO` cambian solo por traslados y órdenes de mantenimiento; `DE_BAJA` por la baja y la reactivación. Todo equipo `EN_MANTENIMIENTO` tiene una orden activa, salvo el cerrado como `IRREPARABLE` a la espera de la baja (script `database/08_regularizacion_taller.sql`). |
| `deposito_propietario_id`| `NUMERIC(18,0)`| No | **FK** $\rightarrow$ `depositos` | Servicio clínico dueño patrimonial (ej. UTIP, Neonatología, UTI). |
| `ubicacion_actual_id` | `INT` | No | **FK** $\rightarrow$ `ubicaciones` | Ubicación física en tiempo real (dónde está operando hoy). |
| `habilitado_ministerio`| `BIT` | No | `DEFAULT 1` | 1: Declarado oficialmente ante el Ministerio / 0: En trámite o flota internación. |
| `es_propio` | `BIT` | No | `DEFAULT 1` | 1: Activo de la clínica / 0: En comodato o alquiler de terceros. |
| `propietario_tercero` | `VARCHAR(100)` | Sí | — | Razón social de la empresa propietaria en caso de comodato. |
| `cuit_tercero` | `VARCHAR(13)` | Sí | — | CUIT oficial de la empresa para responder ante Regulación Sanitaria. |
| `ultimo_service_fecha` | `DATE` | Sí | — | Fecha del último service (MNT-11). Se actualiza al cerrar reparada una orden; admite carga manual del historial previo. |
| `proximo_service_fecha` | `DATE` | Sí | — | Próximo service. Con frecuencia, se calcula en el servicio (último + frecuencia). Avisa `SERVICE_AVISO_DIAS` antes (alerta `SERVICE_PROXIMO`). |
| `tipo_ultimo_mantenimiento` | `VARCHAR(12)` | Sí | `CHECK IN ('PREVENTIVO', 'CORRECTIVO')` | Tipo del último mantenimiento, para la planilla ministerial. |
| `frecuencia_service_dias` | `INT` | Sí | `CHECK > 0` | Frecuencia opcional del service programado. Script SQL Server: `database/12_service_fechas.sql`. |

---

### 3.3. Tabla `movimientos_equipos` (Trazabilidad y Bioseguridad)
* **Propósito:** Registra cada ciclo de préstamo inter-servicio, asignación transitoria a cama y restitución con protocolo de desinfección hospitalaria con LT8.

| Campo | Tipo SQL | Nulo | Clave / Restricción | Descripción y Regla de Negocio |
| :--- | :--- | :---: | :---: | :--- |
| `id_movimiento` | `INT IDENTITY(1,1)` | No | **PK** | Identificador del evento de custodia. |
| `id_equipo` | `INT` | No | **FK** $\rightarrow$ `equipos_biomedicos` | Máquina trasladada. |
| `ubicacion_origen_id` | `INT` | No | **FK** $\rightarrow$ `ubicaciones` | Sector o servicio desde donde sale el equipo. |
| `ubicacion_destino_id`| `INT` | No | **FK** $\rightarrow$ `ubicaciones` | Habitación, cama o servicio receptor. |
| `fecha_salida` | `DATETIME` | No | `DEFAULT GETDATE()` | Momento exacto del despacho físico. |
| `fecha_retorno_estimada`| `DATETIME` | Sí | — | Cálculo automático del sistema (`fecha_salida + 48 hs`) para alerta de retención. |
| `fecha_retorno_real` | `DATETIME` | Sí | — | Momento en que el supervisor confirma la devolución en la app. |
| `desinfeccion_realizada`| `BIT` | No | `DEFAULT 0` | **Tilde de Bioseguridad:** 1 si se cumplió el protocolo LT8 (15 min) al reingreso. |
| `usuario_envia_id` | `NUMERIC(18,0)` | Sí | **FK** $\rightarrow$ `usuarios` | Supervisor que despachó el equipo (Nullable en urgencias de piso). |
| `usuario_recibe_id` | `NUMERIC(18,0)` | Sí | **FK** $\rightarrow$ `usuarios` | **Responsable legal:** Usuario logueado que recibe y certifica la desinfección LT8. |
| `estado_movimiento` | `VARCHAR(20)` | No | `CHECK IN ('EN_CURSO', 'DEVUELTO', 'RECLAMADO')` | Ciclo del movimiento. Pasa a `DEVUELTO` al confirmar la restitución. |
| `observaciones` | `VARCHAR(255)` | Sí | — | Notas adicionales operativas de guardia. |

---

### 3.4. Tabla `mantenimientos_equipos` (Órdenes de mantenimiento, MNT-01)
* **Propósito:** Registra el ciclo completo de una reparación: reporte de falla (bloquea el equipo), derivación al taller interno o externo con remito y folio del libro de actas, demora, reingreso con validación estricta de número de serie y resultado.
* **Flujo en dos pasos:** `REPORTADA` (falla informada, equipo bloqueado, aún no entregado) → `ABIERTA` (entregado al taller) → `EN_REPARACION` → `CERRADA`; también `ANULADA`. La orden no lleva campos de desinfección LT8.
* **Migración:** SQLite se migra sola al iniciar el backend (`ensureMaintenanceSchema()` en `backend/src/config/database.ts`), reconstruyendo la tabla en una transacción e idempotente. SQL Server: `database/03_migration_mantenimiento.sql`. Las órdenes existentes se conservan: `usuario_entrego_id` → `usuario_reporta_id` y `fecha_envio` → `fecha_reporte`.

| Campo | Tipo SQL Server (SQLite) | Nulo | Clave / Restricción | Descripción y Regla de Negocio |
| :--- | :--- | :---: | :---: | :--- |
| `id_mantenimiento` | `INT IDENTITY(1,1)` (`INTEGER PK AUTOINCREMENT`) | No | **PK** | Identificador de la orden. |
| `id_equipo` | `INT` | No | **FK** → `equipos_biomedicos` | Equipo con falla. |
| `estado_orden` | `VARCHAR(20)` | No | `CHECK IN ('REPORTADA','ABIERTA','EN_REPARACION','CERRADA','ANULADA')`, default `REPORTADA` | Ciclo de la orden. |
| `criticidad` | `VARCHAR(10)` | Sí | `CHECK IN ('CRITICA','NORMAL')` | Gravedad informada al reportar. |
| `tipo_mantenimiento` | `VARCHAR(12)` | No | `DEFAULT 'CORRECTIVO'`, `CHECK IN ('PREVENTIVO','CORRECTIVO')` | CORRECTIVO desde una falla; PREVENTIVO para un service programado (MNT-11). |
| `falla_codigo` | `VARCHAR(30)` | Sí | — | Código del catálogo corto de fallas. |
| `falla_declarada` | `VARCHAR(255)` | No | — | Síntoma reportado. |
| `fecha_reporte` | `DATETIME` | No | — | Momento del reporte de falla. |
| `usuario_reporta_id` | `NUMERIC(18,0)` (`INTEGER`) | No | **FK** → `usuarios` | Quién reportó la falla. |
| `ubicacion_origen_id` | `INT` | Sí | **FK** → `ubicaciones` | De dónde salió el equipo. |
| `tipo_taller` | `VARCHAR(20)` | Sí | `CHECK IN ('INTERNO','EXTERNO')` | Nulo hasta la derivación. |
| `id_proveedor` | `INT` | Sí | FK al catálogo de MNT-25 | Proveedor de service externo. |
| `proveedor_externo` | `VARCHAR(100)` | Sí | — | Texto libre (histórico). |
| `numero_remito_externo` | `VARCHAR(50)` | Sí | — | Remito oficial para inspecciones. Formato `0000-00000000`; obligatorio si el taller es externo (MNT-05). |
| `motivo_excepcion_remito` | `VARCHAR(255)` | Sí | — | Motivo cuando el remito no sigue el formato oficial (MNT-05). |
| `inconsistencia_serie` | `BIT` | No | `DEFAULT 0` | Hubo un intento de reingreso con otra serie (MNT-06). Queda marcada aunque luego se cierre bien. |
| `serie_intento_fallido` | `VARCHAR(50)` | Sí | — | Serie ingresada en el intento bloqueado. |
| `fecha_inconsistencia` | `DATETIME` | Sí | — | Fecha del intento bloqueado. |
| `motivo_excepcion_serie` | `VARCHAR(255)` | Sí | — | Excepción ADMIN por serie ilegible o inexistente (MNT-06). |
| `libro_servicio_id` | `INT` | Sí | **FK** → `ubicaciones` | Servicio cuyo libro de actas se usó. |
| `numero_acta_papel` | `VARCHAR(50)` | Sí | — | Folio del libro de entrega y recibo. |
| `fecha_envio` | `DATETIME` | Sí | — | Entrega física al taller (nula mientras está `REPORTADA`). |
| `usuario_entrego_id` | `NUMERIC(18,0)` | Sí | **FK** → `usuarios` | Quién entregó el equipo (nulo hasta la derivación). |
| `motivo_demora` | `VARCHAR(255)` | Sí | — | Repuesto, falta de calibración, etc. |
| `fecha_ultimo_recordatorio` | `DATETIME` | Sí | — | Último recordatorio de seguimiento (cada 7 días). |
| `fecha_reclamo` | `DATETIME` | Sí | — | Último reclamo al taller. |
| `nota_reclamo` | `VARCHAR(255)` | Sí | — | Nota del último reclamo (a quién se reclamó y qué respondió). El historial completo queda en la auditoría (MNT-08). |
| `fecha_devolucion` | `DATETIME` | Sí | — | Reingreso desde el taller. |
| `numero_serie_devuelto` | `VARCHAR(50)` | Sí | — | **Control anti-intercambio:** debe coincidir con `numero_serie`. |
| `usuario_recibio_id` | `NUMERIC(18,0)` | Sí | **FK** → `usuarios` | Quién recibió el equipo reparado. |
| `resultado` | `VARCHAR(15)` | Sí | `CHECK IN ('REPARADO','IRREPARABLE')` | Resultado de la reparación. |
| `fecha_cierre` | `DATETIME` | Sí | — | Cierre de la orden. |
| `observaciones` | `VARCHAR(500)` | Sí | — | Notas libres. |

* **Índices:** `(id_equipo, estado_orden)`, `(estado_orden, fecha_envio)` y un índice **único filtrado** sobre `id_equipo` para los estados `REPORTADA`, `ABIERTA` y `EN_REPARACION`: un equipo no puede tener dos órdenes activas (SQLite lo soporta como índice parcial; el servicio también lo valida).

--- | :--- | :---: | :---: | :--- |
| `id_mantenimiento` | `INT IDENTITY(1,1)` | No | **PK** | Identificador de la orden de reparación. |
| `id_equipo` | `INT` | No | **FK** $\rightarrow$ `equipos_biomedicos` | Activo averiado ingresado a mantenimiento. |
| `fecha_envio` | `DATETIME` | No | `DEFAULT GETDATE()` | Fecha y hora de retiro físico por mantenimiento. |
| `falla_declarada` | `VARCHAR(255)` | No | — | Síntoma reportado (ej. *"Falla alarma presión"*, *"Error volumen mínimo"*). |
| `tipo_taller` | `VARCHAR(20)` | No | `CHECK IN ('INTERNO', 'EXTERNO')` | Ámbito de reparación (Taller de la clínica o service oficial del fabricante). |
| `proveedor_externo` | `VARCHAR(100)` | Sí | — | Nombre del taller/fabricante externo (ej. *Tecme*, *Leistung*). |
| `numero_remito_externo`| `VARCHAR(50)` | Sí | — | Número de remito en papel oficial para inspecciones del Ministerio de Salud. |
| `numero_acta_papel` | `VARCHAR(50)` | Sí | — | Folio o asiento en el **Libro de Entrega y Recibo** del servicio clínico emisor. |
| `fecha_devolucion` | `DATETIME` | Sí | — | Fecha y hora en que el equipo reingresa reparado al servicio. |
| `numero_serie_devuelto`| `VARCHAR(50)` | Sí | — | **Control Anti-Fuga:** Serial físico que ingresa. Debe coincidir con `numero_serie`. |
| `usuario_entrego_id` | `NUMERIC(18,0)` | No | **FK** $\rightarrow$ `usuarios` | Supervisor que entrega la máquina averiada. |
| `usuario_recibio_id` | `NUMERIC(18,0)` | Sí | **FK** $\rightarrow$ `usuarios` | Supervisor que verifica y recepciona el equipo devuelto. |
| `estado_orden` | `VARCHAR(20)` | No | `CHECK IN ('ABIERTA', 'EN_REPARACION', 'CERRADA')` | Ciclo de la orden técnica. |

---

### 3.5. Tabla `usuarios` (Ampliación de Perfiles)
* **Propósito:** Reutiliza la tabla de usuarios existente añadiendo el campo `rol` para gobernar los permisos de acceso y deslindar responsabilidades sin sobrecargar con logins al personal raso.

| Campo | Tipo SQL | Nulo | Descripción y Regla de Negocio |
| :--- | :--- | :---: | :--- |
| `id_usuarios` | `NUMERIC(18,0)` | No | **PK Legada** preexistente en la base de datos. |
| `login_name` | `VARCHAR(50)` | No | Nombre de usuario de acceso. |
| `nombre` | `VARCHAR(100)` | No | Nombre y apellido del profesional. |
| `rol` | `VARCHAR(30)` | No | `CHECK IN ('ADMIN', 'SUPERVISOR_AREA', 'SUPERVISOR_GENERAL', 'TECNICO')`<br>• `ADMIN`: Alejandra (Control total, auditoría y reportes).<br>• `SUPERVISOR_AREA`: Turno L-V en servicios cerrados.<br>• `SUPERVISOR_GENERAL`: Cobertura 24/7 con móvil corporativo.<br>• `TECNICO`: Personal de mantenimiento y bioingeniería. |
| `activo` | `CHAR(1)` / `BIT` | No | Estado de habilitación del usuario. |
| `turno_asignado` | `VARCHAR(15)` | Sí | `CHECK IN ('DIURNO', 'NOCTURNO', 'FIN_DE_SEMANA', 'ROTATIVO')`. Turno habitual del operador, para organizar a los supervisores en el Backoffice (MNT-03). Script SQL Server: `database/05_roles_turnos.sql`. |

* **Identidad obligatoria (MNT-03):** préstamos y retornos exigen sesión (`401` sin sesión, `403` si el rol no está habilitado). El usuario del movimiento sale siempre del token; se ignora cualquier `usuario_id` enviado en el cuerpo y no existen usuarios por defecto.
* **Turno del movimiento:** no se persiste. El servidor lo calcula a partir de `fecha_salida` y `fecha_retorno_real` en hora de Córdoba: `DIURNO` (lunes a viernes 07:00–18:59), `NOCTURNO` (resto de lunes a viernes) y `FIN_DE_SEMANA` (sábado y domingo). Límites horarios pendientes de validar con la usuaria.
* **Matriz de permisos:** definida en `backend/src/config/permissions.ts`.

| Acción | ADMIN | SUPERVISOR_GENERAL | SUPERVISOR_AREA | TECNICO |
| :--- | :---: | :---: | :---: | :---: |
| Préstamos y retornos | ✓ | ✓ (24 h) | ✓ (L-V) | |
| Reportar falla | ✓ | ✓ | ✓ | |
| Derivar a taller | ✓ | ✓ | | |
| Recibir del taller y cerrar orden | ✓ | ✓ | | ✓ |
| Consultar órdenes | ✓ | ✓ | ✓ | ✓ |
| Reporte de movimientos por turno | ✓ | ✓ | | |
| Backoffice | ✓ | | | |

### 3.6. Tabla `configuracion_sistema` (Parámetros editables)
* **Propósito:** Centraliza los parámetros operativos (umbrales y tiempos) para que la aplicación no tenga valores fijos en el código. Se crea de forma idempotente al iniciar el backend (SQLite) y con `database/04_configuracion_sistema.sql` (SQL Server).

| Campo | Tipo SQL | Nulo | Descripción y Regla de Negocio |
| :--- | :--- | :---: | :--- |
| `clave` | `VARCHAR(50)` | No | **PK.** Nombre del parámetro, p. ej. `LT8_MINUTOS`. |
| `valor` | `VARCHAR(200)` | No | Valor almacenado como texto. |
| `tipo` | `VARCHAR(10)` | No | `CHECK IN ('TEXTO', 'ENTERO')`. |
| `descripcion` | `VARCHAR(300)` | Sí | Explicación para el Backoffice. |
| `publico` | `BIT` | No | 1 si el frontend lo puede leer sin sesión (`GET /api/configuracion/publica`). |
| `actualizado_por` | `NUMERIC(18,0)` | Sí | **FK** → `usuarios`. Quién hizo el último cambio. |
| `actualizado_el` | `DATETIME` | Sí | Última modificación. |

* **Valores iniciales:** `LT8_MINUTOS = 15` (tiempo de contacto del LT8 en el reingreso de traslados, validado con la usuaria el 04/12/2026), `TALLER_RECORDATORIO_DIAS = 7`, `TALLER_LIMITE_DIAS = 15`, `TALLER_REINCIDENCIA_INGRESOS = 3` (ingresos a taller en 12 meses que marcan un equipo reincidente, MNT-09; script `database/10_historial_reincidencia.sql`), `RETENCION_AVISO_HORAS = 48`, `RETENCION_CRITICA_HORAS = 72`, `SERVICE_AVISO_DIAS = 30`, `TURNO_DIURNO_DESDE = 07:00`, `TURNO_DIURNO_HASTA = 19:00`. Los reingresos guardan en sus observaciones el texto con el que se certificaron (p. ej. `Retorno con LT8 (15 min)`), por lo que un cambio posterior del parámetro no reescribe el historial.
* **Edición (MNT-27):** pestaña "Configuración" del Backoffice (`GET /api/configuracion` y `PUT /api/configuracion/:clave`, solo ADMIN). El servidor valida tipo, rango y coherencia entre parámetros (aviso < crítica, recordatorio ≤ límite, inicio del turno < fin), cachea los valores y los invalida al cambiar, y registra cada cambio en `auditoria_cambios` con el valor anterior y el nuevo.

---

### 3.7. Tablas `alertas` y `alertas_lecturas` (Alertas operativas, MNT-10)
* **Propósito:** Alertas calculadas con datos reales (retención en sala, permanencia en taller, serie inconsistente) y su lectura por usuario. Script SQL Server: `database/11_alertas.sql`.

| Campo | Tipo SQL | Nulo | Clave / Restricción | Descripción y Regla de Negocio |
| :--- | :--- | :---: | :---: | :--- |
| `id_alerta` | `INT IDENTITY(1,1)` | No | **PK** | Identificador de la alerta. |
| `tipo` | `VARCHAR(30)` | No | `CHECK` | `RETENIDO_48H`, `RETENIDO_72H`, `TALLER_RECORDATORIO_7D`, `TALLER_LIMITE`, `SERIE_INCONSISTENTE` (evaluados); `SERVICE_PROXIMO`, `PRESTAMO_VENCIDO`, `STOCK_BAJO`, `EQUIPO_DESACTUALIZADO` (reservados). |
| `id_equipo` / `id_mantenimiento` / `id_movimiento` | `INT` | Sí | **FK** equipo | Origen de la alerta. |
| `severidad` | `VARCHAR(10)` | No | `CHECK IN ('INFO', 'AVISO', 'CRITICA')` | Color en el centro de alertas. |
| `mensaje` | `VARCHAR(500)` | No | — | Texto para el usuario. |
| `clave_unica` | `VARCHAR(120)` | No | **UK** | Evita duplicados (ej. `TALLER_RECORDATORIO_7D:<orden>:<n>`). Una alerta resuelta no se reabre. |
| `creada_el` / `resuelta_el` | `DATETIME` | No / Sí | — | Fechas generadas en el servicio. Se resuelve sola cuando desaparece la causa (devolución, cierre de orden). |

`alertas_lecturas` (`id_alerta`, `id_usuario`, `leida_el`; PK compuesta) guarda qué usuario leyó cada alerta. Destinatarios: `ADMIN` todas; `SUPERVISOR_GENERAL` retención y serie inconsistente.

---

### 3.8. Tabla `calidad_datos_revisiones` (Calidad de datos, MNT-14)
* **Propósito:** Observación y marca "regularizado" de cada equipo con datos dudosos. La detección se calcula en el servicio (`GET /api/reportes/calidad-datos`): serie ficticia o ilegible (`S/N 01`, `SIN SERIE`, `N/A`...), sin servicio base (dueño genérico como Taller o "sin asignar"), sin habilitación ministerial y código atípico o de prueba (stickers con 4 o más dígitos como `R-033333` o `R-10000`, o con "prueba"/"test"). Script SQL Server: `database/13_calidad_datos.sql`.
* **Claves:** PK (`id_equipo`, `tipo`); `regularizado` `BIT` con `CHECK`; marcar un caso como regularizado exige una observación que lo justifique.
* **Antes de producción:** corregir o dar de baja los códigos de prueba y cargar las series reales y el servicio base con los datos del relevamiento; los casos que no puedan corregirse quedan regularizados con su justificación.

---

### 3.9. Tabla `proveedores_service` (Catálogo de proveedores, MNT-25)
* **Propósito:** Proveedores de service externo para elegir en la derivación en lugar de escribirlos a mano. Script SQL Server: `database/14_proveedores_service.sql`.

| Campo | Tipo SQL | Nulo | Clave / Restricción | Descripción y Regla de Negocio |
| :--- | :--- | :---: | :---: | :--- |
| `id_proveedor` | `INT IDENTITY(1,1)` | No | **PK** | Identificador del proveedor. |
| `nombre` | `VARCHAR(100)` | No | **UK** | Único; el servicio además compara sin mayúsculas ni espacios repetidos. |
| `cuit` / `telefono` / `email` / `contacto` | `VARCHAR` | Sí | — | Datos de contacto; el CUIT se valida (11 dígitos). |
| `activo` | `BIT` | No | `DEFAULT 1` | Baja lógica: un proveedor con órdenes no se elimina. |
| `creado_el` | `DATETIME` | No | — | Fecha generada en el servicio. |

`mantenimientos_equipos.id_proveedor` referencia al catálogo (FK en SQL Server); `proveedor_externo` se conserva como texto histórico. El texto libre de las órdenes externas existentes se migra al catálogo agrupando por nombre normalizado.

---

## 4. Matriz de Integridad Referencial y Acciones en Cascada

| Tabla Origen (FK) | Columna FK | Tabla Destino (PK) | Columna PK | Acción al Eliminar (`ON DELETE`) |
| :--- | :--- | :--- | :--- | :---: |
| `ubicaciones` | `id_sucursal` | `sucursales` | `id_sucursal` | `NO ACTION` (Protege integridad) |
| `ubicaciones` | `id_deposito_legacy` | `depositos` | `id_depositos` | `SET NULL` |
| `ubicaciones` | `id_habitacion_legacy` | `habitaciones` | `id_habitacion` | `SET NULL` |
| `equipos_biomedicos` | `articulo_id` | `articulos` | `articulo` | `NO ACTION` |
| `equipos_biomedicos` | `deposito_propietario_id`| `depositos` | `id_depositos` | `NO ACTION` |
| `equipos_biomedicos` | `ubicacion_actual_id` | `ubicaciones` | `id_ubicacion` | `NO ACTION` |
| `movimientos_equipos`| `id_equipo` | `equipos_biomedicos` | `id_equipo` | `NO ACTION` (Historial inmutable) |
| `movimientos_equipos`| `ubicacion_origen_id` | `ubicaciones` | `id_ubicacion` | `NO ACTION` |
| `movimientos_equipos`| `ubicacion_destino_id`| `ubicaciones` | `id_ubicacion` | `NO ACTION` |
| `movimientos_equipos`| `usuario_recibe_id` | `usuarios` | `id_usuarios` | `NO ACTION` |
| `mantenimientos_equipos`| `id_equipo` | `equipos_biomedicos` | `id_equipo` | `NO ACTION` (Auditoría legal) |

---

## 5. Índices de Optimización y Rendimiento

Para asegurar que las consultas del Tablero en Vivo y los escaneos móviles respondan en menos de 2 segundos, se definen los siguientes índices:

1. **`UK_equipos_numero_serie` (UNIQUE):**  
   Garantiza que ningún aparato comparta número de serie físico en la institución.
2. **`UK_equipos_codigo_qr` (UNIQUE):**  
   Permite la resolución instantánea del equipo al escanear el código QR con la cámara móvil.
3. **`IX_equipos_ubicacion_actual` (NON-CLUSTERED):**  
   Optimiza el agrupamiento por servicio y cama en el Dashboard principal.
4. **`IX_movimientos_equipo_fecha` (NON-CLUSTERED):**  
   Acelera la búsqueda de los últimos movimientos de un equipo y el cálculo de la alerta de permanencia (+48 hs).
5. **`IX_mantenimientos_estado_fecha` (NON-CLUSTERED):**  
   Optimiza el cálculo en tiempo real del semáforo de días de demora en taller.
