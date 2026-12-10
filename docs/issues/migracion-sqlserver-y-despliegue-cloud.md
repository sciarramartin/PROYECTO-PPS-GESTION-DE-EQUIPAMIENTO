# Backlog de issues — Migración a SQL Server y despliegue en la nube

**Proyecto:** Sistema de Gestión, Trazabilidad y Bioseguridad de Equipamiento Biomédico — Clínica Privada Vélez Sarsfield  
**Rama actual:** `develop`  
**Fecha de análisis:** 2026-12-04  
**Estado técnico:** MVP 1 funcional sobre SQLite embebido (`node:sqlite`).  
**Objetivo de este documento:** dejar preparado el trabajo para convertir cada sección `##` en un issue de GitHub.

---

## Cómo leer este documento

Cada sección `##` está pensada como **un issue independiente**. El formato incluye:

- **ID y título** normalizados.
- **Labels** sugeridos.
- **Milestone** y estimación orientativa.
- **Contexto técnico** con archivos concretos.
- **Tareas** en checkboxes.
- **Criterios de aceptación** verificables.

> Las estimaciones son de orden de magnitud y pueden solaparse entre issues. No deben sumarse linealmente.

---

## Resumen ejecutivo

### ¿Se puede usar con SQL Server?

**Sí, pero no cambiando solo la cadena de conexión.** La arquitectura ya tiene una interfaz `IDatabase` y un DER en T-SQL, pero la implementación actual está acoplada a SQLite:

- `IDatabase` es **síncrona** (`backend/src/config/database.ts`) y SQL Server requiere un driver **asíncrono**.
- Los 8 repositorios usan dialecto SQLite (`datetime('now')`, `LIMIT`, `||`, `lastInsertRowid`, etc.).
- Faltan en el DDL de SQL Server: `auditoria_cambios`, `tipos_equipo`, `articulos.categoria`, `equipos.motivo_baja` y `fecha_baja`.
- La columna legada `usuarios.clave char(10)` no puede almacenar un hash bcrypt de ~60 caracteres.

### ¿Se puede subir a Vercel y tener la base en la nube sin reescribir todo el backend?

**Depende de qué se entienda por "todo el backend":**

- **Frontend en Vercel:** sí, ya está preparado (`frontend/vercel.json`).
- **Backend en Vercel + SQLite local:** **no es viable**. El filesystem de Vercel es efímero y cada instancia tiene su propio `/tmp`; los datos se pierden y no se comparten.
- **Backend con SQLite en un host con disco persistente:** sí, **sin cambios de código**. Es el camino más rápido para una demo o piloto.
- **Backend en Vercel + base SQLite-compatible en la nube (Turso/libSQL):** sí, pero hay que adaptar la capa de datos y volverla asíncrona. **No se reescribe la lógica de negocio**, solo el acceso a datos.
- **Backend en Vercel + SQL Server/Azure SQL:** sí, pero además hay que traducir el dialecto SQL. Es la migración completa de la épica A.

### Matriz de caminos

| Camino | Frontend | Backend | Base de datos | Cambios de código | Cuándo conviene |
|---|---|---|---|---|---|
| **A. Piloto cloud simple** | Vercel | Render / Railway / Fly.io / VPS con disco persistente | SQLite en volumen | **Cero** | Demo o piloto rápido sin tocar el backend |
| **B. Todo serverless** | Vercel | Vercel Functions | Turso / libSQL | Adaptador + refactor async; SQL casi igual | Si se exige que todo viva en Vercel |
| **C. Producción institucional** | Vercel o red interna | On-premise o Azure | SQL Server | Migración completa (épica A) | Objetivo final alineado a la clínica |
| **D. Vercel + SQLite local** | Vercel | Vercel | Archivo SQLite | — | **No viable** |

### Decisión adoptada (2026-12-04)

**Camino A.** Frontend en Vercel + backend Node en un host con disco persistente (Render / Railway / Fly.io / VPS) + SQLite en volumen.

**Motivos:**

- Cero cambios de código en el backend.
- Permite publicar la app sin esperar la migración a SQL Server.
- Deja abierta la migración futura (camino C) sin tirar nada de lo hecho.
- Es compatible con una futura APK Android, porque el frontend sigue siendo una app web que consume una API HTTPS.

**Consecuencias:**

- El backend no puede escalar horizontalmente mientras use SQLite.
- Hay que definir backups del archivo SQLite.
- Vercel solo hospeda el frontend; el backend y la base viven en otro proveedor.

### Recomendación de evolución

1. **Ahora:** camino **A** para publicar y pilotear.
2. **Si más adelante la clínica exige que la base esté administrada en la nube y todo sea serverless:** camino **B** con Turso.
3. **Para producción definitiva con la infraestructura de la clínica:** camino **C**, ejecutando la épica A.

---

## Épica A — Migración a SQL Server

**Milestone:** `Migración SQL Server`  
**Objetivo:** que el mismo backend funcione contra la base institucional `selfcontrol` sin cambiar la lógica de negocio ni el frontend.

---

## SQL-01 — Crear el adaptador `MssqlDatabase` e integrar el driver `mssql`

**Labels:** `backend`, `database`, `sqlserver`, `priority:high`  
**Milestone:** Migración SQL Server  
**Estimación:** ~16 h

### Contexto

Hoy `backend/src/config/database.ts` implementa `IDatabase` con `DatabaseSync` de `node:sqlite`. La interfaz es síncrona, pero el driver oficial de SQL Server (`mssql`) es asíncrono.

### Tareas

- [ ] Agregar la dependencia `mssql` (y `@types/mssql` si corresponde) en `backend/package.json`.
- [ ] Definir variables de entorno en `backend/.env.example`: `DB_CLIENT`, `DB_SERVER`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_ENCRYPT`, `DB_TRUST_SERVER_CERTIFICATE`.
- [ ] Implementar `MssqlDatabase implements IDatabase` con `ConnectionPool` de `mssql`.
- [ ] Traducir placeholders `?` a parámetros nombrados (`@p0`, `@p1`, …) dentro del adaptador.
- [ ] Resolver `lastInsertRowid`: usar `OUTPUT INSERTED.<pk>` o `SCOPE_IDENTITY()` en la misma conexión.
- [ ] Implementar `transaction<T>()` con `mssql.Transaction` y rollback ante error.
- [ ] Mantener `SqliteDatabase` para desarrollo local y tests.
- [ ] Seleccionar el adaptador según `DB_CLIENT` (`sqlite` | `mssql`).

### Criterios de aceptación

- [ ] `GET /health` responde `database: "connected"` contra SQL Server.
- [ ] Un alta, una lectura, una actualización y una baja funcionan contra SQL Server.
- [ ] Un error dentro de `transaction()` revierte todos los cambios.
- [ ] `npm run build` compila sin errores.

---

## SQL-02 — Refactor asíncrono de repositorios, servicios y controladores

**Labels:** `backend`, `refactor`, `sqlserver`, `priority:high`  
**Milestone:** Migración SQL Server  
**Estimación:** ~20 h

### Contexto

`IDatabase` es síncrona y los controladores son síncronos (salvo `login`). Al pasar a `mssql`, todas las llamadas a base devuelven `Promise`. El cambio se propaga en cascada:

- `backend/src/repositories/*.ts` (8 archivos)
- `backend/src/services/*.ts` (9 archivos)
- `backend/src/controllers/*.ts` (9 archivos)
- `backend/tests/api.integration.test.ts`

### Tareas

- [ ] Cambiar `IDatabase` a métodos asíncronos.
- [ ] Marcar como `async` los métodos de repositorios y servicios que acceden a base.
- [ ] Agregar `await` en todas las llamadas.
- [ ] Adaptar los controladores a `async` y al manejo de errores existente (`next(error)`).
- [ ] Revisar que `db.transaction()` reciba un callback asíncrono y se `await` correctamente.
- [ ] Actualizar los tests de integración.
- [ ] Verificar que no queden llamadas síncronas a `db.query`, `db.queryOne` o `db.execute`.

### Criterios de aceptación

- [ ] `npm run build` compila sin errores.
- [ ] `npm test` pasa completo.
- [ ] No hay usos de `lastInsertRowid` ni de `DatabaseSync` fuera del adaptador SQLite.
- [ ] Los tiempos de respuesta del dashboard siguen siendo aceptables.

---

## SQL-03 — Reescribir el SQL de los repositorios a T-SQL

**Labels:** `backend`, `database`, `sqlserver`, `priority:high`  
**Milestone:** Migración SQL Server  
**Estimación:** ~24 h

### Contexto

Hay ~95 llamadas a base concentradas en:

- `backend/src/repositories/articleRepository.ts`
- `backend/src/repositories/auditRepository.ts`
- `backend/src/repositories/dashboardRepository.ts`
- `backend/src/repositories/equipmentRepository.ts`
- `backend/src/repositories/equipmentTypeRepository.ts`
- `backend/src/repositories/locationRepository.ts`
- `backend/src/repositories/movementRepository.ts`
- `backend/src/repositories/userRepository.ts`

### Tareas

- [ ] Reemplazar `datetime('now')` por `GETDATE()` o `SYSDATETIME()`.
- [ ] Reemplazar `datetime('now', '+' || ? || ' hours')` por `DATEADD(HOUR, ?, GETDATE())`.
- [ ] Reemplazar concatenaciones `||` por `CONCAT(...)` o `+`.
- [ ] Reemplazar `LIMIT` por `TOP` u `OFFSET … FETCH`.
- [ ] Reemplazar `INSERT OR IGNORE` por `MERGE` o `IF NOT EXISTS`.
- [ ] Reemplazar `PRAGMA table_info(...)` por `INFORMATION_SCHEMA.COLUMNS`.
- [ ] Reemplazar comparaciones booleanas tipo `(a.baja IS NULL) = 1` por `CASE WHEN ... THEN 1 ELSE 0 END`.
- [ ] Reemplazar `ORDER BY activo = 'S' DESC` por `ORDER BY CASE WHEN activo = 'S' THEN 0 ELSE 1 END`.
- [ ] Revisar `COALESCE`, `NULLIF`, subconsultas y `GROUP BY` para compatibilidad.
- [ ] Revisar el `ORDER BY CAST(e.numero_sticker AS INTEGER)` (en SQL Server usar `TRY_CAST`).

### Criterios de aceptación

- [ ] Todas las consultas corren contra SQL Server sin errores de sintaxis.
- [ ] Los tests de integración pasan contra una instancia real o contenedor.
- [ ] No queda ningún `?` de SQLite fuera del adaptador que los traduce.

---

## SQL-04 — Completar el esquema SQL Server que usa la aplicación

**Labels:** `database`, `sqlserver`, `priority:high`  
**Milestone:** Migración SQL Server  
**Estimación:** ~8 h

### Contexto

`backend/src/config/database.ts` crea en runtime tablas y columnas que **no existen** en `database/01_schema_sqlserver.sql`:

- `auditoria_cambios`
- `tipos_equipo`
- `articulos.categoria`
- `equipos_biomedicos.motivo_baja`
- `equipos_biomedicos.fecha_baja`

### Tareas

- [ ] Crear `database/03_migration_app_schema.sql` idempotente en T-SQL.
- [ ] Agregar `auditoria_cambios` con `IDENTITY`, checks y campos usados por `auditRepository`.
- [ ] Agregar `tipos_equipo` y su carga inicial.
- [ ] Agregar `articulos.categoria` con default `'OTRO'`.
- [ ] Agregar `equipos_biomedicos.motivo_baja` y `fecha_baja`.
- [ ] Reemplazar `ensureAuditSchema()` por la ejecución controlada de la migración o por un chequeo compatible con SQL Server.
- [ ] Documentar el orden de ejecución: `01_schema`, `02_seed`, `03_migration`.

### Criterios de aceptación

- [ ] El script se puede ejecutar dos veces sin errores.
- [ ] El script funciona sobre una base vacía y sobre una base con las tablas legadas existentes.
- [ ] El backend arranca sin crear nada implícitamente.

---

## SQL-05 — Resolver credenciales bcrypt contra la tabla legada `usuarios`

**Labels:** `backend`, `database`, `security`, `sqlserver`, `priority:high`  
**Milestone:** Migración SQL Server  
**Estimación:** ~4 h

### Contexto

El schema legado define `usuarios.clave char(10)`, pero `authService` guarda y verifica hashes bcrypt de ~60 caracteres. Con `char(10)` el hash se trunca y el login falla.

### Opciones

1. **Ampliar la columna** (simple, pero toca la tabla legada):
   ```sql
   ALTER TABLE dbo.usuarios ALTER COLUMN clave varchar(255) NULL;
   ```
2. **Crear tabla nueva** `usuarios_credenciales` y dejar `usuarios` intacta (más segura para no romper otros sistemas).

### Tareas

- [ ] Validar con el Dpto. de Sistemas si la tabla `usuarios` es compartida con otros sistemas.
- [ ] Elegir una opción y documentarla en un ADR.
- [ ] Implementar la migración correspondiente.
- [ ] Mantener la migración transparente de contraseñas seed a bcrypt.
- [ ] Verificar que `login_name char(15)` no trunque usuarios nuevos.

### Criterios de aceptación

- [ ] Un usuario nuevo con contraseña hasheada puede iniciar sesión.
- [ ] Un usuario legado con contraseña en texto plano migra a bcrypt en el primer login.
- [ ] No se rompe ningún otro sistema que lea `usuarios`.

---

## SQL-06 — Normalizar tipos entre SQL Server y la aplicación

**Labels:** `backend`, `database`, `sqlserver`, `priority:medium`  
**Milestone:** Migración SQL Server  
**Estimación:** ~8 h

### Contexto

SQL Server devuelve tipos distintos a SQLite:

- `numeric(18,0)` y `numeric(9,0)` suelen llegar como **string**.
- `bit` llega como **boolean**.
- `char(n)` llega con **espacios de relleno**.
- `datetime` llega como objeto `Date`.

Hay comparaciones como `destLoc.activo !== 1` que fallarían si el valor es `true`.

### Tareas

- [ ] Centralizar la normalización en el adaptador o en mappers por repositorio.
- [ ] Convertir IDs y contadores con `Number(...)`.
- [ ] Convertir `bit` a `0/1` o a `boolean` de forma consistente.
- [ ] Aplicar `.trim()` a columnas `char(n)`.
- [ ] Serializar fechas a ISO en las respuestas.
- [ ] Revisar todos los `!== 1`, `=== 1` y `Boolean(...)`.

### Criterios de aceptación

- [ ] El dashboard muestra conteos numéricos correctos.
- [ ] Los IDs viajan como números en el JSON.
- [ ] Los nombres de servicios y artículos no muestran espacios extra.
- [ ] Los filtros por estado y ubicación funcionan igual que en SQLite.

---

## SQL-07 — Validar el esquema real de `selfcontrol` y los permisos

**Labels:** `database`, `sqlserver`, `infra`, `priority:high`  
**Milestone:** Migración SQL Server  
**Estimación:** ~8 h

### Contexto

`database/01_schema_sqlserver.sql` usa `IF NOT EXISTS`, por lo que **no reemplaza** las tablas reales. Si la clínica ya tiene `articulos`, `depositos`, `usuarios` o `habitaciones` con columnas distintas, los `INSERT` y `SELECT` pueden fallar.

### Tareas

- [ ] Pedir acceso de solo lectura a `selfcontrol` (o un backup reciente).
- [ ] Comparar el esquema real contra `01_schema_sqlserver.sql`.
- [ ] Verificar tipos, nulabilidad, collation y columnas calculadas.
- [ ] Verificar que las tablas legadas tengan los datos esperados.
- [ ] Definir un usuario SQL de aplicación con permisos mínimos (sin `db_owner` ni `sa`).
- [ ] Documentar diferencias y ajustar el DDL.
- [ ] Definir política de backups y ventana de migración.

### Criterios de aceptación

- [ ] Checklist de diferencias firmado por Sistemas.
- [ ] Usuario de aplicación creado y probado.
- [ ] Backup verificado antes de cualquier cambio.

---

## SQL-08 — Migrar datos existentes de SQLite a SQL Server (si corresponde)

**Labels:** `database`, `sqlserver`, `migration`, `priority:medium`  
**Milestone:** Migración SQL Server  
**Estimación:** ~12 h

### Contexto

Si la demo ya tiene datos cargados, hay que trasladarlos. Las tablas con `IDENTITY` requieren manejo especial y las secuencias deben quedar alineadas.

### Tareas

- [ ] Exportar las tablas de SQLite (`equipos_biomedicos`, `movimientos_equipos`, `ubicaciones`, `auditoria_cambios`, etc.).
- [ ] Definir el mapeo de datos y el orden de importación por claves foráneas.
- [ ] Usar `SET IDENTITY_INSERT` cuando sea necesario.
- [ ] Reseedear los `IDENTITY` con `DBCC CHECKIDENT`.
- [ ] Validar conteos y muestras por tabla.
- [ ] Ejecutar la migración en un entorno de staging antes de producción.

### Criterios de aceptación

- [ ] Los conteos coinciden entre SQLite y SQL Server.
- [ ] Los movimientos y equipos mantienen sus relaciones.
- [ ] El dashboard muestra los mismos totales.

---

## SQL-09 — Pruebas de integración y piloto contra SQL Server

**Labels:** `testing`, `sqlserver`, `priority:high`  
**Milestone:** Migración SQL Server  
**Estimación:** ~16 h

### Tareas

- [ ] Levantar un SQL Server de desarrollo (contenedor o instancia).
- [ ] Adaptar `backend/tests/api.integration.test.ts` para que pueda correr contra ambos motores.
- [ ] Cubrir login, dashboard, alta de equipo, préstamo, devolución LT8, baja y reactivación.
- [ ] Probar concurrencia básica (dos préstamos simultáneos).
- [ ] Probar rollback de transacciones.
- [ ] Ejecutar un piloto controlado en la red de la clínica.

### Criterios de aceptación

- [ ] Suite de integración en verde contra SQL Server.
- [ ] Piloto sin pérdida de datos ni errores bloqueantes.
- [ ] Tiempos de respuesta aceptables para el dashboard.

---

## Épica B — Despliegue en la nube

**Milestone:** `Despliegue cloud`  
**Objetivo:** publicar la aplicación sin reescribir la lógica de negocio, eligiendo explícitamente dónde vive el backend y dónde vive la base.

> **Estado (2026-12-04):** `DEP-02`, `DEP-03`, `DEP-06` y `DEP-07` tienen implementación en el repo lista para desplegar. La guía paso a paso está en `docs/deploy/despliegue-vercel-render-pwa.md`. Falta ejecutar el deploy real y completar el checklist en un Android.

---

## DEP-01 — ADR: decidir arquitectura de despliegue

**Labels:** `infra`, `adr`, `priority:high`  
**Milestone:** Despliegue cloud  
**Estimación:** ~4 h

### Contexto

El `docs/adr/ADR-0003-vercel-deploy-y-arquitectura-ligera.md` asume frontend en Vercel y backend con SQLite. Hay que actualizarlo porque Vercel no ofrece disco persistente.

**Decisión preliminar (2026-12-04): camino A.** Frontend en Vercel + backend con disco persistente + SQLite. Este issue queda para formalizar la decisión en un ADR, dejando documentado por qué no se usa SQLite local en Vercel y cómo se migraría a SQL Server en el futuro.

### Tareas

- [ ] Evaluar los caminos A, B y C de la matriz.
- [ ] Considerar requisitos de la clínica: red, privacidad, backups, disponibilidad.
- [ ] Considerar costos (Vercel Pro, Render/Railway, Turso, Azure SQL).
- [ ] Escribir un ADR nuevo o actualizar el ADR-0003 con la decisión.
- [ ] Definir qué se despliega en Vercel y qué no.

### Criterios de aceptación

- [ ] ADR aceptado y versionado en `docs/adr/`.
- [ ] Camino elegido y justificado.
- [ ] Diagrama simple de despliegue.

---

## DEP-02 — Desplegar el frontend en Vercel

**Labels:** `frontend`, `vercel`, `infra`, `priority:high`  
**Milestone:** Despliegue cloud  
**Estimación:** ~4 h

### Contexto

`frontend/vercel.json` ya tiene los rewrites de SPA y headers de seguridad. Falta configurar el proyecto y la URL de la API.

### Tareas

- [ ] Crear el proyecto en Vercel apuntando a `frontend/` como root directory.
- [ ] Configurar build `npm run build` y output `dist`.
- [ ] Definir `VITE_API_URL` por entorno (preview y production).
- [ ] Configurar `CORS_ORIGIN` en el backend con el dominio de Vercel.
- [ ] Verificar login, dashboard y préstamos desde el dominio publicado.
- [ ] Revisar que el plan de Vercel sea el adecuado (Hobby no es para uso comercial).

### Criterios de aceptación

- [ ] La SPA carga y navega sin 404.
- [ ] El frontend consume la API publicada.
- [ ] No hay errores de CORS en consola.
- [ ] Las variables de entorno no quedan expuestas en el repositorio.

---

## DEP-03 — Backend con SQLite en host con disco persistente (camino A)

**Labels:** `backend`, `infra`, `sqlite`, `priority:high`  
**Milestone:** Despliegue cloud  
**Estimación:** ~8 h

### Contexto

Es el camino con **cero cambios de código**. El backend sigue usando `node:sqlite`, pero necesita un disco que sobreviva a reinicios y redeploys.

### Tareas

- [ ] Elegir host: Render, Railway, Fly.io o VPS.
- [ ] Crear un volumen persistente y montarlo en `/data`.
- [ ] Configurar `DB_PATH=/data/clinica_biomedico.sqlite`.
- [ ] Ejecutar el seed inicial si la base no existe.
- [ ] Configurar `PORT`, `JWT_SECRET`, `CORS_ORIGIN` y `LOG_LEVEL`.
- [ ] Configurar backups del archivo SQLite.
- [ ] Documentar que debe correr en **una sola instancia** (SQLite no escala horizontalmente).

### Criterios de aceptación

- [ ] Los datos sobreviven a un reinicio y a un redeploy.
- [ ] `GET /health` responde `OK`.
- [ ] El frontend en Vercel puede consumir la API.
- [ ] Existe un procedimiento de backup y restauración probado.

---

## DEP-04 — Backend en Vercel + Turso/libSQL (camino B)

**Labels:** `backend`, `vercel`, `turso`, `database`, `priority:medium`  
**Milestone:** Despliegue cloud  
**Estimación:** ~16 h (se solapa con SQL-02)

### Contexto

Turso/libSQL es SQLite-compatible. Permite mantener casi todo el SQL actual, pero el cliente es asíncrono. No se reescribe la lógica de negocio: se cambia el adaptador y se propaga `async`.

### Tareas

- [ ] Crear la base en Turso y obtener `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`.
- [ ] Agregar `@libsql/client` al backend.
- [ ] Implementar `LibsqlDatabase implements IDatabase`.
- [ ] Adaptar transacciones con `client.transaction('write')`.
- [ ] Traducir `lastInsertRowid` desde el resultado del cliente.
- [ ] Configurar Vercel Functions para el backend (o un servicio Node compatible).
- [ ] Verificar el comportamiento en cold starts y con concurrencia.
- [ ] Migrar el esquema con `drizzle-kit`/scripts o SQL directo.

### Criterios de aceptación

- [ ] Los datos persisten entre cold starts.
- [ ] Login, dashboard, préstamo y devolución funcionan en Vercel.
- [ ] No hay errores por conexiones concurrentes.
- [ ] El SQL existente se reutiliza sin reescritura masiva.

---

## DEP-05 — Backend on-premise + SQL Server (camino C)

**Labels:** `backend`, `infra`, `sqlserver`, `priority:medium`  
**Milestone:** Despliegue cloud  
**Estimación:** ~12 h

### Contexto

Es el objetivo de producción institucional: el backend corre dentro de la red de la clínica y accede al SQL Server existente.

### Tareas

- [ ] Definir el host: servidor Windows, IIS con reverse proxy, servicio de Windows o contenedor.
- [ ] Configurar el acceso al SQL Server por red interna.
- [ ] Definir usuario de aplicación y permisos mínimos.
- [ ] Configurar `CORS_ORIGIN` con el dominio del frontend.
- [ ] Configurar logs, health check y reinicio automático.
- [ ] Definir backups y monitoreo.
- [ ] Documentar el procedimiento de despliegue y rollback.

### Criterios de aceptación

- [ ] El backend responde `GET /health` desde la red de la clínica.
- [ ] El frontend (Vercel o interno) consume la API.
- [ ] El acceso a SQL Server está restringido y auditado.
- [ ] Existe procedimiento de backup y rollback.

---

## DEP-06 — Seguridad y operación para producción

**Labels:** `security`, `infra`, `priority:high`  
**Milestone:** Despliegue cloud  
**Estimación:** ~8 h

### Contexto

Hay varios defaults pensados para demo que no deben ir a producción:

- `JWT_SECRET` tiene un valor por defecto en `authService.ts`.
- Varios flujos usan `usuario_id || 1` o `usuario_id || 2` como fallback.
- CORS por defecto es `*` si no se configura.
- No hay rate limiting.

### Tareas

- [ ] Exigir `JWT_SECRET` por entorno y fallar si no está definido.
- [ ] Eliminar los fallbacks de `usuario_id` y exigir usuario autenticado.
- [ ] Configurar CORS con dominios explícitos.
- [ ] Agregar rate limiting en login y endpoints críticos.
- [ ] Revisar headers de seguridad.
- [ ] Configurar backups automáticos y prueba de restauración.
- [ ] Configurar monitoreo y alertas básicas.
- [ ] Documentar gestión de secretos.

### Criterios de aceptación

- [ ] No hay secretos hardcodeados en el código.
- [ ] Los endpoints críticos requieren autenticación.
- [ ] CORS no acepta cualquier origen en producción.
- [ ] Existe backup y restauración probada.

---

## DEP-07 — PWA instalable + cámara + impresión móvil

**Labels:** `frontend`, `pwa`, `android`, `camera`, `printing`, `priority:high`  
**Milestone:** Despliegue cloud  
**Estimación:** ~12 h  
**Estado:** implementado en el repo (2026-12-04). Falta verificación en un Android real después del deploy.

### Contexto

La app se usa desde el celular para escanear QR e imprimir etiquetas. En vez de esperar la APK, se dejó una PWA instalable que reutiliza el mismo frontend y funciona sobre HTTPS.

### Tareas

- [x] Configurar `vite-plugin-pwa` con `registerType: 'autoUpdate'`.
- [x] Agregar manifest con nombre, íconos 192/512, `theme_color`, `display: standalone` y `start_url: /`.
- [x] Generar íconos `pwa-192x192.png`, `pwa-512x512.png` y `maskable-512x512.png`.
- [x] Configurar service worker con `navigateFallback: /index.html`.
- [x] Excluir `/api`, `/docs` y `/health` del fallback de navegación.
- [x] Configurar la API como `NetworkOnly` para no cachear datos clínicos.
- [x] Agregar botón de instalación con `beforeinstallprompt`.
- [x] Mantener `getUserMedia` con cámara trasera.
- [x] Agregar fallback de escaneo con `@zxing/browser` cuando no existe `BarcodeDetector`.
- [x] Manejar permiso denegado, cámara ocupada y falta de HTTPS.
- [x] Mantener ingreso manual de sticker/serie/QR.
- [x] Agregar exportación a PDF con `jsPDF`.
- [x] Agregar botón “Compartir” con `navigator.share` para Android.
- [x] Mantener `window.print()` y estilos `@media print` para PC.
- [ ] Verificar instalación PWA en Android real.
- [ ] Verificar escaneo de QR, Code 128 y Code 39 en Android real.
- [ ] Verificar PDF y compartir hacia impresora térmica.
- [ ] Documentar resultado y limitaciones.

### Criterios de aceptación

- [ ] Chrome Android ofrece instalar la app y abre en modo standalone.
- [ ] El escáner funciona con cámara trasera sobre HTTPS.
- [ ] El PDF de etiquetas se genera y se puede imprimir o compartir.
- [ ] La impresión desde PC sigue funcionando igual.
- [ ] No se cachean respuestas de la API.

---

## Épica C — App Android (APK)

**Milestone:** `App Android`  
**Objetivo:** publicar la misma aplicación React como APK Android usando Capacitor, sin reescribir la UI ni la lógica de negocio.

### Contexto y alcance

La app está hecha en **React web + Vite**, no en React Native. Capacitor permite empaquetar el build web (`dist`) dentro de una app Android que lo ejecuta en un WebView nativo. **No se reescribe la interfaz**: se reutiliza el mismo frontend.

El proyecto ya tiene `frontend/capacitor.config.ts` con:

- `appId: 'ar.com.cpvs.biomedico'`
- `appName: 'CPVS Trazabilidad Biomédica'`
- `webDir: 'dist'`
- `androidScheme: 'https'`

Pero **Capacitor no está instalado**: no hay `@capacitor/core`, `@capacitor/cli` ni `@capacitor/android` en `frontend/package.json`.

> **Alternativa previa recomendada:** antes de invertir en una APK, evaluar si alcanza con una **PWA instalable** desde Chrome ("Agregar a pantalla de inicio"). La app no tiene `manifest.json` ni service worker, pero se pueden agregar. La PWA se actualiza sola, no requiere tienda ni firma, y para el teléfono corporativo de supervisión puede ser suficiente. La APK conviene si se necesita ícono propio, distribución controlada, cámara nativa o notificaciones locales.

---

## AND-01 — Instalar Capacitor y generar el proyecto Android

**Labels:** `frontend`, `android`, `capacitor`, `priority:medium`  
**Milestone:** App Android  
**Estimación:** ~8 h

### Tareas

- [ ] Instalar dependencias en `frontend/`: `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`.
- [ ] Agregar scripts en `frontend/package.json`: `android:sync`, `android:open`, `android:build`.
- [ ] Ejecutar `npm run build` y verificar que `dist/` se genere correctamente.
- [ ] Ejecutar `npx cap add android` para crear `frontend/android/`.
- [ ] Ejecutar `npx cap sync android`.
- [ ] Abrir el proyecto con `npx cap open android` y compilar un APK de debug.
- [ ] Documentar requisitos: JDK, Android Studio, Android SDK y versión mínima de Android.
- [ ] Revisar `capacitor.config.ts`: quitar `cleartext: true` y `allowMixedContent: true` si la API final usa HTTPS.

### Criterios de aceptación

- [ ] El APK de debug instala y abre la app en un dispositivo o emulador.
- [ ] La pantalla de login se ve correctamente.
- [ ] `npx cap sync android` corre sin errores después de cada build.

---

## AND-02 — Adaptar API, CORS y almacenamiento al WebView

**Labels:** `frontend`, `backend`, `android`, `capacitor`, `priority:high`  
**Milestone:** App Android  
**Estimación:** ~4 h

### Contexto

Con `androidScheme: 'https'`, el origen del WebView es `https://localhost`. El backend debe permitirlo en `CORS_ORIGIN`, o la app debe cargar el frontend desde el dominio de Vercel (modo `server.url`).

### Tareas

- [ ] Definir `VITE_API_URL` con la URL HTTPS pública del backend (Render/Railway/Fly).
- [ ] Agregar `https://localhost` y `capacitor://localhost` a `CORS_ORIGIN` del backend.
- [ ] Verificar que `fetch`, JWT en `localStorage` y `Authorization: Bearer` funcionen dentro del WebView.
- [ ] Manejar cold start del backend (pantalla de carga / reintento).
- [ ] Definir comportamiento si no hay conexión: mensaje claro, sin pantalla en blanco.
- [ ] Evaluar modo `server.url` solo para distribución interna con actualizaciones inmediatas; documentar que la app depende de internet y que no es el modo recomendado para producción.

### Criterios de aceptación

- [ ] Login y CRUD funcionan desde el APK contra el backend publicado.
- [ ] No hay errores de CORS en el WebView.
- [ ] La sesión sobrevive al cerrar y abrir la app.
- [ ] Si el backend está dormido, la app muestra un estado de carga y reintenta.

---

## AND-03 — Escáner QR con plugin nativo

**Labels:** `frontend`, `android`, `capacitor`, `priority:high`  
**Milestone:** App Android  
**Estimación:** ~8 h

### Contexto

`MobileScannerModal.tsx` usa `navigator.mediaDevices.getUserMedia` y `window.BarcodeDetector`. En Android WebView el soporte de `BarcodeDetector` es inconsistente y el acceso a cámara requiere manejo de permisos nativo.

### Tareas

- [ ] Elegir un plugin compatible con la versión de Capacitor: `@capacitor-mlkit/barcode-scanning`, `@capacitor/barcode-scanner` u otro.
- [ ] Declarar el permiso `CAMERA` en `AndroidManifest.xml`.
- [ ] Solicitar permiso en runtime y manejar el rechazo.
- [ ] Reemplazar o complementar la detección web por el plugin nativo.
- [ ] Mantener el ingreso manual de código como fallback.
- [ ] Probar QR, Code 128 y Code 39 en un dispositivo real.
- [ ] Verificar que el escaneo abra la ficha del equipo y dispare la vibración/sonido.

### Criterios de aceptación

- [ ] El escaneo funciona con cámara trasera en un Android real.
- [ ] Si el usuario niega el permiso, la app explica cómo habilitarlo y permite el ingreso manual.
- [ ] No se rompe el escaneo en la versión web.

---

## AND-04 — Impresión de etiquetas y exportaciones en Android

**Labels:** `frontend`, `android`, `capacitor`, `printing`, `priority:medium`  
**Milestone:** App Android  
**Estimación:** ~12 h

### Contexto

`LabelPrintModal.tsx` usa `window.print()` y estilos `@media print`. En Android WebView `window.print()` no abre el diálogo de impresión de forma confiable. La impresión de etiquetas es una funcionalidad central del MVP (US-03).

### Tareas

- [ ] Confirmar si la clínica imprime etiquetas desde PC, desde una impresora térmica o desde Android.
- [ ] Definir estrategia:
  - Generar un PDF en el dispositivo y compartirlo con `@capacitor/filesystem` + `@capacitor/share`.
  - Usar un plugin de impresión nativo / `PrintManager` de Android.
  - Integrar un plugin Bluetooth/USB si se usa impresora térmica.
- [ ] Mantener la impresión web actual para PC.
- [ ] Probar el tamaño 70x40 mm y 50x30 mm.
- [ ] Documentar el flujo de impresión recomendado por dispositivo.

### Criterios de aceptación

- [ ] Desde Android se puede imprimir o exportar la etiqueta sin errores.
- [ ] El QR generado sigue siendo legible.
- [ ] La impresión desde PC sigue funcionando igual que hoy.

---

## AND-05 — Notificaciones locales y push

**Labels:** `frontend`, `android`, `capacitor`, `notifications`, `priority:low`  
**Milestone:** App Android  
**Estimación:** ~8 h

### Contexto

`NotificationCenter.tsx` y `PushNotificationBanner.tsx` usan la API web de notificaciones. En WebView el soporte es limitado. Para recordatorios de rotación de 48 hs y alertas operativas conviene usar notificaciones locales o push nativo.

### Tareas

- [ ] Instalar `@capacitor/local-notifications` para recordatorios locales.
- [ ] Evaluar Firebase Cloud Messaging si se necesitan push desde el backend.
- [ ] Declarar permisos de notificaciones en Android.
- [ ] Mantener el comportamiento web actual.
- [ ] Probar notificación con la app abierta y en segundo plano.

### Criterios de aceptación

- [ ] Se recibe una notificación local de prueba en Android.
- [ ] Si se implementa push, llega con la app cerrada.
- [ ] La web sigue funcionando sin cambios.

---

## AND-06 — Build firmado y distribución

**Labels:** `android`, `release`, `infra`, `priority:medium`  
**Milestone:** App Android  
**Estimación:** ~8 h

### Tareas

- [ ] Definir el canal de distribución: APK interno, Managed Google Play o Google Play público.
- [ ] Generar un keystore de release y guardarlo de forma segura (no en el repositorio).
- [ ] Configurar `versionCode` y `versionName`.
- [ ] Generar APK de release y AAB.
- [ ] Firmar y verificar la instalación en un dispositivo limpio.
- [ ] Definir proceso de actualización y compatibilidad de versiones.
- [ ] Si va a Google Play: política de privacidad, ficha de la app y revisión de políticas para apps WebView.
- [ ] Documentar el procedimiento de compilación y release.

### Criterios de aceptación

- [ ] Existe un APK/AAB firmado e instalable.
- [ ] El keystore y las contraseñas están fuera del repositorio.
- [ ] El proceso de release está documentado y se puede repetir.
- [ ] La app se actualiza sin perder la sesión ni los datos locales.

---

## Orden sugerido de ejecución

### Si el objetivo es una demo/piloto rápido

1. `DEP-01` (decisión)
2. `DEP-02` (frontend en Vercel)
3. `DEP-03` (backend con disco persistente)
4. `DEP-06` (seguridad mínima)

### Si el objetivo es producción con SQL Server

1. `SQL-07` (validar esquema real)
2. `SQL-01` (adaptador)
3. `SQL-02` (async)
4. `SQL-03` (T-SQL)
5. `SQL-04` (esquema)
6. `SQL-05` (credenciales)
7. `SQL-06` (tipos)
8. `SQL-08` (datos)
9. `SQL-09` (pruebas y piloto)
10. `DEP-05` + `DEP-06` (despliegue y seguridad)

### Si el objetivo es todo serverless

1. `DEP-01` (decisión)
2. `SQL-02` (async, reutilizable)
3. `DEP-04` (Turso)
4. `DEP-02` (frontend)
5. `DEP-06` (seguridad)

### Si el objetivo es APK Android

1. `DEP-02` (frontend publicado en Vercel)
2. `DEP-03` (backend con disco persistente)
3. `AND-01` (Capacitor + proyecto Android)
4. `AND-02` (API, CORS y storage en WebView)
5. `AND-03` (escáner QR nativo)
6. `AND-04` (impresión de etiquetas)
7. `AND-05` (notificaciones, opcional)
8. `AND-06` (build firmado y distribución)

> La APK se puede hacer en paralelo al despliegue web. No requiere esperar la migración a SQL Server.

---

## Estimación agregada

| Bloque | Estimación |
|---|---|
| Despliegue camino A (DEP-01, DEP-02, DEP-03, DEP-06) | ~24–30 h |
| App Android (AND-01 a AND-06) | ~48–60 h |
| **Camino A + APK (sin SQL Server)** | **~70–90 h** |
| Migración SQL Server (SQL-01 a SQL-09) | ~100–130 h |
| Despliegue producción camino C (DEP-05 + DEP-06) | ~20–30 h |
| **Todo (SQL Server + despliegue + APK)** | **~170–220 h** |

Rango amplio porque depende de:

- Acceso y calidad del esquema real de `selfcontrol`.
- Si hay datos que migrar.
- Si se elige SQL Server o Turso.
- Nivel de automatización de despliegue y backups.
- Si la APK necesita impresión térmica, notificaciones push o solo el escáner.

---

## Fuera de alcance de este backlog

- Módulo de mantenimiento y exportación ministerial: se especificaron e implementaron aparte, en la épica MNT-00 (#26) y la rama `feature/sprint-mantenimiento` (órdenes, taller, alertas, historial, habilitación y planilla ministerial, con sus scripts T-SQL `database/03` a `13`). Este backlog solo cubre la migración y el despliegue.
- Bot de WhatsApp.
- App móvil nativa en React Native: la APK se resuelve con Capacitor, reutilizando el frontend web (épica C).

---

## Cómo convertir este documento en issues de GitHub

Cada sección `##` puede copiarse como cuerpo de un issue. Si se quiere automatizar, se puede:

1. Dividir el documento en archivos individuales, por ejemplo `docs/issues/SQL-01.md`.
2. Crear los issues con GitHub CLI:

```bash
gh issue create \
  --title "SQL-01 — Crear el adaptador MssqlDatabase e integrar el driver mssql" \
  --label "backend,database,sqlserver" \
  --milestone "Migración SQL Server" \
  --body-file docs/issues/SQL-01.md
```

3. O usar la API de GitHub o un script de importación si se prefiere cargarlos todos de una vez.

> Sugerencia: mantener este archivo como índice y crear un archivo por issue cuando se decida avanzar con la importación.
