import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { logger } from './logger';

export interface IDatabase {
  query<T = any>(sql: string, params?: any[]): T[];
  queryOne<T = any>(sql: string, params?: any[]): T | null;
  execute(sql: string, params?: any[]): { changes: number; lastInsertRowid: number | bigint };
  transaction<T>(fn: () => T): T;
  execRaw(sql: string): void;
  close(): void;
  /**
   * Cláusula de paginación portable (MNT-26): `LIMIT ? OFFSET ?` en SQLite y
   * `OFFSET ? ROWS FETCH NEXT ? ROWS ONLY` en SQL Server. Devuelve el texto y
   * los parámetros en el orden correcto para el motor.
   */
  paginate(limit: number, offset?: number): { sql: string; params: number[] };
}

export function ensureAuditSchema(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS auditoria_cambios (
      id_auditoria INTEGER PRIMARY KEY AUTOINCREMENT,
      entidad TEXT NOT NULL,
      entidad_id INTEGER,
      accion TEXT NOT NULL CHECK (accion IN ('INSERT', 'UPDATE', 'SOFT_DELETE', 'RESTORE', 'DELETE', 'STATUS_CHANGE', 'LOGIN')),
      usuario_id INTEGER,
      usuario_nombre TEXT,
      datos_anteriores TEXT,
      datos_nuevos TEXT,
      motivo TEXT,
      correlation_id TEXT,
      creado_el TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const eqCols = database.prepare("PRAGMA table_info('equipos_biomedicos')").all() as Array<{ name: string }>;
  const eqColNames = new Set(eqCols.map((c) => c.name));
  if (eqCols.length > 0) {
    if (!eqColNames.has('motivo_baja')) {
      database.exec('ALTER TABLE equipos_biomedicos ADD COLUMN motivo_baja TEXT;');
    }
    if (!eqColNames.has('fecha_baja')) {
      database.exec('ALTER TABLE equipos_biomedicos ADD COLUMN fecha_baja TEXT;');
    }
  }

  const movCols = database.prepare("PRAGMA table_info('movimientos_equipos')").all() as Array<{ name: string }>;
  const movColNames = new Set(movCols.map((c) => c.name));
  if (movCols.length > 0 && !movColNames.has('ubicacion_retorno_id')) {
    database.exec(
      'ALTER TABLE movimientos_equipos ADD COLUMN ubicacion_retorno_id INTEGER REFERENCES ubicaciones(id_ubicacion);'
    );
  }

  const artCols = database.prepare("PRAGMA table_info('articulos')").all() as Array<{ name: string }>;
  const artColNames = new Set(artCols.map((c) => c.name));
  if (artCols.length > 0 && !artColNames.has('categoria')) {
    database.exec("ALTER TABLE articulos ADD COLUMN categoria TEXT DEFAULT 'OTRO';");
    database.exec(`
      UPDATE articulos
      SET categoria = CASE
        WHEN nombre LIKE '%Bomba%' THEN 'BOMBA_INFUSION'
        WHEN nombre LIKE '%Respirador%' THEN 'RESPIRADOR'
        WHEN nombre LIKE '%Monitor%' THEN 'MONITOR'
        WHEN nombre LIKE '%Desfibrilador%' THEN 'DESFIBRILADOR'
        ELSE 'OTRO'
      END;
    `);
  }

  database.exec(`
    CREATE TABLE IF NOT EXISTS tipos_equipo (
      codigo TEXT PRIMARY KEY,
      nombre TEXT NOT NULL,
      activo INTEGER NOT NULL DEFAULT 1,
      creado_el TEXT DEFAULT CURRENT_TIMESTAMP
    );
    INSERT OR IGNORE INTO tipos_equipo (codigo, nombre, activo) VALUES
      ('BOMBA_INFUSION', 'Bombas de Infusión', 1),
      ('RESPIRADOR', 'Respiradores Volumétricos', 1),
      ('MONITOR', 'Monitores Multiparamétricos', 1),
      ('DESFIBRILADOR', 'Desfibriladores', 1),
      ('OTRO', 'Otros Equipos', 1);
  `);
}

/**
 * Configuración del sistema (MNT-22 / MNT-27): parámetros clave-valor que la
 * aplicación lee en lugar de usar textos o números fijos en el código.
 * Idempotente: crea la tabla si no existe y agrega los valores por defecto sin
 * pisar los que ya se hayan modificado.
 */
export function ensureConfigSchema(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS configuracion_sistema (
      clave TEXT PRIMARY KEY,
      valor TEXT NOT NULL,
      tipo TEXT NOT NULL DEFAULT 'TEXTO' CHECK (tipo IN ('TEXTO', 'ENTERO')),
      descripcion TEXT,
      publico INTEGER NOT NULL DEFAULT 0,
      actualizado_el TEXT DEFAULT CURRENT_TIMESTAMP
    );
    INSERT OR IGNORE INTO configuracion_sistema (clave, valor, tipo, descripcion, publico) VALUES
      ('LT8_MINUTOS', '15', 'ENTERO', 'Tiempo de contacto del producto LT8 en el reingreso de traslados (minutos).', 1),
      ('TALLER_RECORDATORIO_DIAS', '7', 'ENTERO', 'Cada cuántos días se recuerda reclamar un equipo que sigue en el taller.', 1),
      ('TALLER_LIMITE_DIAS', '15', 'ENTERO', 'Días en taller a partir de los cuales la orden se marca como demorada.', 1),
      ('TALLER_REINCIDENCIA_INGRESOS', '3', 'ENTERO', 'Ingresos a taller en los últimos 12 meses a partir de los cuales el equipo se marca reincidente.', 1),
      ('RETENCION_AVISO_HORAS', '48', 'ENTERO', 'Horas de un equipo en sala a partir de las cuales se avisa la retención.', 1),
      ('RETENCION_CRITICA_HORAS', '72', 'ENTERO', 'Horas de un equipo en sala a partir de las cuales la retención es crítica.', 1),
      ('SERVICE_AVISO_DIAS', '', 'ENTERO', 'Días de anticipación para avisar el próximo service. Vacío = sin aviso: solo avisa si se configura.', 1);
  `);
  const cols = database.prepare("PRAGMA table_info('configuracion_sistema')").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'actualizado_por')) {
    database.exec('ALTER TABLE configuracion_sistema ADD COLUMN actualizado_por INTEGER REFERENCES usuarios(id_usuarios);');
  }
  // Valores que eran supuestos sin validar: se quitan de forma idempotente. Un valor que alguien
  // cambió a mano (actualizado_por informado) se respeta.
  // (Con la columna actualizado_por referenciando usuarios, solo se limpia si esa tabla ya existe.)
  const hayUsuarios = database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'usuarios'").get();
  if (hayUsuarios) {
    database.exec(`
      DELETE FROM configuracion_sistema WHERE clave IN ('TURNO_DIURNO_DESDE', 'TURNO_DIURNO_HASTA');
      UPDATE configuracion_sistema SET valor = ''
       WHERE clave = 'SERVICE_AVISO_DIAS' AND valor = '30' AND actualizado_por IS NULL;
    `);
  }
}

/**
 * MNT-01 (#27): modelo de órdenes de mantenimiento.
 *
 * Flujo en dos pasos: REPORTADA (falla informada, equipo bloqueado, aún no
 * entregado) -> ABIERTA (entregado al taller) -> EN_REPARACION -> CERRADA,
 * más ANULADA. Como SQLite no permite modificar CHECK ni la nulidad con
 * ALTER TABLE, la migración reconstruye la tabla en una transacción,
 * conservando todas las filas. Es idempotente: si la tabla ya tiene
 * `usuario_reporta_id` no se reconstruye.
 */
export const MAINTENANCE_TABLE_DDL = (tableName: string) => `
  CREATE TABLE ${tableName} (
    id_mantenimiento INTEGER PRIMARY KEY AUTOINCREMENT,
    id_equipo INTEGER NOT NULL REFERENCES equipos_biomedicos(id_equipo),
    estado_orden TEXT NOT NULL DEFAULT 'REPORTADA'
      CONSTRAINT ck_mantenimientos_estado CHECK (estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION', 'CERRADA', 'ANULADA')),
    criticidad TEXT CONSTRAINT ck_mantenimientos_criticidad CHECK (criticidad IS NULL OR criticidad IN ('CRITICA', 'NORMAL')),
    tipo_mantenimiento TEXT NOT NULL DEFAULT 'CORRECTIVO'
      CONSTRAINT ck_mantenimientos_tipo_mant CHECK (tipo_mantenimiento IN ('PREVENTIVO', 'CORRECTIVO')),
    falla_codigo TEXT,
    falla_declarada TEXT NOT NULL,
    fecha_reporte TEXT NOT NULL,
    usuario_reporta_id INTEGER NOT NULL REFERENCES usuarios(id_usuarios),
    ubicacion_origen_id INTEGER REFERENCES ubicaciones(id_ubicacion),
    ubicacion_espera_id INTEGER REFERENCES ubicaciones(id_ubicacion),
    tipo_taller TEXT CONSTRAINT ck_mantenimientos_tipo CHECK (tipo_taller IS NULL OR tipo_taller IN ('INTERNO', 'EXTERNO')),
    id_proveedor INTEGER,
    proveedor_externo TEXT,
    taller_contacto TEXT,
    numero_remito_externo TEXT,
    motivo_excepcion_remito TEXT,
    libro_servicio_id INTEGER REFERENCES ubicaciones(id_ubicacion),
    numero_acta_papel TEXT,
    fecha_envio TEXT,
    usuario_entrego_id INTEGER REFERENCES usuarios(id_usuarios),
    motivo_demora TEXT,
    fecha_ultimo_recordatorio TEXT,
    fecha_reclamo TEXT,
    nota_reclamo TEXT,
    fecha_devolucion TEXT,
    numero_serie_devuelto TEXT,
    inconsistencia_serie INTEGER NOT NULL DEFAULT 0,
    serie_intento_fallido TEXT,
    fecha_inconsistencia TEXT,
    motivo_excepcion_serie TEXT,
    usuario_recibio_id INTEGER REFERENCES usuarios(id_usuarios),
    resultado TEXT CONSTRAINT ck_mantenimientos_resultado CHECK (resultado IS NULL OR resultado IN ('REPARADO', 'IRREPARABLE')),
    fecha_cierre TEXT,
    observaciones TEXT
  );
`;

export const MAINTENANCE_ACTIVE_STATES = ['REPORTADA', 'ABIERTA', 'EN_REPARACION'] as const;

function ensureMaintenanceIndexes(database: DatabaseSync): void {
  database.exec(`
    CREATE INDEX IF NOT EXISTS ix_mantenimientos_equipo_estado ON mantenimientos_equipos (id_equipo, estado_orden);
    CREATE INDEX IF NOT EXISTS ix_mantenimientos_estado_envio ON mantenimientos_equipos (estado_orden, fecha_envio);
    CREATE INDEX IF NOT EXISTS ix_mantenimientos_remito ON mantenimientos_equipos (numero_remito_externo);
    CREATE INDEX IF NOT EXISTS ix_mantenimientos_acta ON mantenimientos_equipos (numero_acta_papel);
  `);
  // Una sola orden activa por equipo. Si datos viejos tuvieran duplicados, no se
  // crea el índice (el servicio igual lo valida) y se deja aviso en el log.
  const dup = database
    .prepare(
      `SELECT id_equipo FROM mantenimientos_equipos
       WHERE estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION')
       GROUP BY id_equipo HAVING COUNT(*) > 1 LIMIT 1`
    )
    .get();
  if (dup) {
    logger.warn({ id_equipo: (dup as any).id_equipo }, '[DB] Hay equipos con más de una orden activa: no se creó el índice único.');
    return;
  }
  database.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS ux_mantenimientos_orden_activa ON mantenimientos_equipos (id_equipo)
      WHERE estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION');
  `);
}

export function ensureMaintenanceSchema(database: DatabaseSync): void {
  const cols = database.prepare("PRAGMA table_info('mantenimientos_equipos')").all() as Array<{ name: string }>;
  const names = new Set(cols.map((c) => c.name));

  // Base sin la tabla (o con equipos aún no creados): se crea directo con el modelo nuevo.
  if (cols.length === 0) {
    const hasEquipos = database
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'equipos_biomedicos'")
      .get();
    if (!hasEquipos) return;
    database.exec(MAINTENANCE_TABLE_DDL('mantenimientos_equipos'));
    ensureMaintenanceIndexes(database);
    return;
  }

  if (names.has('usuario_reporta_id')) {
    // MNT-05 (#31): motivo cuando el remito no sigue el formato oficial.
    if (!names.has('motivo_excepcion_remito')) {
      database.exec('ALTER TABLE mantenimientos_equipos ADD COLUMN motivo_excepcion_remito TEXT;');
    }
    // MNT-06 (#32): marca de inconsistencia patrimonial y excepción por serie ilegible.
    if (!names.has('inconsistencia_serie')) {
      database.exec('ALTER TABLE mantenimientos_equipos ADD COLUMN inconsistencia_serie INTEGER NOT NULL DEFAULT 0;');
      database.exec('ALTER TABLE mantenimientos_equipos ADD COLUMN serie_intento_fallido TEXT;');
      database.exec('ALTER TABLE mantenimientos_equipos ADD COLUMN fecha_inconsistencia TEXT;');
      database.exec('ALTER TABLE mantenimientos_equipos ADD COLUMN motivo_excepcion_serie TEXT;');
    }
    // MNT-11 (#37): preventivo o correctivo.
    if (!names.has('tipo_mantenimiento')) {
      database.exec(
        "ALTER TABLE mantenimientos_equipos ADD COLUMN tipo_mantenimiento TEXT NOT NULL DEFAULT 'CORRECTIVO' CONSTRAINT ck_mantenimientos_tipo_mant CHECK (tipo_mantenimiento IN ('PREVENTIVO', 'CORRECTIVO'));"
      );
    }
    // MNT-08 (#34): nota del reclamo al taller o al proveedor.
    if (!names.has('nota_reclamo')) {
      database.exec('ALTER TABLE mantenimientos_equipos ADD COLUMN nota_reclamo TEXT;');
    }
    // Contacto del taller (la derivación pide solo nombre y contacto).
    if (!names.has('taller_contacto')) {
      database.exec('ALTER TABLE mantenimientos_equipos ADD COLUMN taller_contacto TEXT;');
    }
    // Ubicación donde espera el equipo hasta que se lo entrega al taller (queda en el historial).
    if (!names.has('ubicacion_espera_id')) {
      database.exec('ALTER TABLE mantenimientos_equipos ADD COLUMN ubicacion_espera_id INTEGER REFERENCES ubicaciones(id_ubicacion);');
    }
    // Órdenes reportadas antes de existir la columna y todavía sin entregar: el equipo espera donde está ahora
    // (solo si ya se movió del lugar donde estaba al reportar la falla). Idempotente.
    const colsEquipos = database.prepare("PRAGMA table_info('equipos_biomedicos')").all() as Array<{ name: string }>;
    if (colsEquipos.some((c) => c.name === 'ubicacion_actual_id')) database.exec(`
      UPDATE mantenimientos_equipos
         SET ubicacion_espera_id = (SELECT e.ubicacion_actual_id FROM equipos_biomedicos e WHERE e.id_equipo = mantenimientos_equipos.id_equipo)
       WHERE estado_orden = 'REPORTADA' AND ubicacion_espera_id IS NULL AND ubicacion_origen_id IS NOT NULL
         AND (SELECT e.ubicacion_actual_id FROM equipos_biomedicos e WHERE e.id_equipo = mantenimientos_equipos.id_equipo) <> ubicacion_origen_id;
    `);
    ensureMaintenanceIndexes(database);
    return;
  }

  // Reconstrucción: las FKs se desactivan fuera de la transacción (SQLite lo exige).
  database.exec('PRAGMA foreign_keys = OFF;');
  try {
    database.exec('BEGIN IMMEDIATE;');
    try {
      database.exec('DROP TABLE IF EXISTS mantenimientos_equipos_new;');
      database.exec(MAINTENANCE_TABLE_DDL('mantenimientos_equipos_new'));
      database.exec(`
        INSERT INTO mantenimientos_equipos_new (
          id_mantenimiento, id_equipo, estado_orden, falla_declarada,
          fecha_reporte, usuario_reporta_id,
          tipo_taller, proveedor_externo, numero_remito_externo, numero_acta_papel,
          fecha_envio, usuario_entrego_id,
          fecha_devolucion, numero_serie_devuelto, usuario_recibio_id
        )
        SELECT
          id_mantenimiento, id_equipo, estado_orden, falla_declarada,
          COALESCE(fecha_envio, CURRENT_TIMESTAMP), usuario_entrego_id,
          tipo_taller, proveedor_externo, numero_remito_externo, numero_acta_papel,
          fecha_envio, usuario_entrego_id,
          fecha_devolucion, numero_serie_devuelto, usuario_recibio_id
        FROM mantenimientos_equipos;
      `);
      const before = database.prepare('SELECT COUNT(*) AS n FROM mantenimientos_equipos').get() as { n: number };
      const after = database.prepare('SELECT COUNT(*) AS n FROM mantenimientos_equipos_new').get() as { n: number };
      if (Number(before.n) !== Number(after.n)) {
        throw new Error(`Migración de mantenimientos: se copiaron ${after.n} de ${before.n} filas.`);
      }
      database.exec('DROP TABLE mantenimientos_equipos;');
      database.exec('ALTER TABLE mantenimientos_equipos_new RENAME TO mantenimientos_equipos;');
      ensureMaintenanceIndexes(database);
      const fkErrors = database.prepare("PRAGMA foreign_key_check('mantenimientos_equipos')").all();
      if (fkErrors.length > 0) {
        throw new Error(`Migración de mantenimientos: ${fkErrors.length} referencias inválidas.`);
      }
      database.exec('COMMIT;');
      logger.info({ filas: Number(after.n) }, '[DB] mantenimientos_equipos migrada al modelo MNT-01.');
    } catch (error) {
      try {
        database.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      throw error;
    }
  } finally {
    database.exec('PRAGMA foreign_keys = ON;');
  }
}

/**
 * MNT-11 (#37): fechas de service por equipo (último y próximo), tipo del
 * último mantenimiento y frecuencia opcional. Idempotente.
 */
export function ensureServiceDatesSchema(database: DatabaseSync): void {
  const cols = database.prepare("PRAGMA table_info('equipos_biomedicos')").all() as Array<{ name: string }>;
  if (cols.length === 0) return;
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('ultimo_service_fecha')) database.exec('ALTER TABLE equipos_biomedicos ADD COLUMN ultimo_service_fecha TEXT;');
  if (!names.has('proximo_service_fecha')) database.exec('ALTER TABLE equipos_biomedicos ADD COLUMN proximo_service_fecha TEXT;');
  if (!names.has('tipo_ultimo_mantenimiento')) {
    database.exec(
      "ALTER TABLE equipos_biomedicos ADD COLUMN tipo_ultimo_mantenimiento TEXT CONSTRAINT ck_equipos_tipo_ultimo_mant CHECK (tipo_ultimo_mantenimiento IS NULL OR tipo_ultimo_mantenimiento IN ('PREVENTIVO', 'CORRECTIVO'));"
    );
  }
  if (!names.has('frecuencia_service_dias')) {
    database.exec(
      'ALTER TABLE equipos_biomedicos ADD COLUMN frecuencia_service_dias INTEGER CONSTRAINT ck_equipos_frecuencia_service CHECK (frecuencia_service_dias IS NULL OR frecuencia_service_dias > 0);'
    );
  }
}

/**
 * Datos de la ficha técnica del equipo que pide el formulario del Ministerio: marca, modelo, denominación
 * oficial, quién hace el mantenimiento (interno, externo o no requiere) y observaciones. Todos opcionales.
 * Idempotente.
 */
export function ensureTechnicalSheetSchema(database: DatabaseSync): void {
  const cols = database.prepare("PRAGMA table_info('equipos_biomedicos')").all() as Array<{ name: string }>;
  if (cols.length === 0) return;
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('marca')) database.exec('ALTER TABLE equipos_biomedicos ADD COLUMN marca TEXT;');
  if (!names.has('modelo')) database.exec('ALTER TABLE equipos_biomedicos ADD COLUMN modelo TEXT;');
  if (!names.has('denominacion_oficial')) database.exec('ALTER TABLE equipos_biomedicos ADD COLUMN denominacion_oficial TEXT;');
  if (!names.has('observaciones')) database.exec('ALTER TABLE equipos_biomedicos ADD COLUMN observaciones TEXT;');
  if (!names.has('mantenimiento_tipo')) {
    database.exec(
      "ALTER TABLE equipos_biomedicos ADD COLUMN mantenimiento_tipo TEXT CONSTRAINT ck_equipos_mantenimiento_tipo CHECK (mantenimiento_tipo IS NULL OR mantenimiento_tipo IN ('INTERNO', 'EXTERNO', 'NO_REQUIERE'));"
    );
  }
}

/**
 * Estado "Esperando taller" (PENDIENTE_TALLER): el equipo tiene la falla reportada y está en algún lugar
 * hasta que se lo entrega al taller. Antes figuraba como "En Taller". Ajusta la restricción de la tabla
 * de equipos (sin reconstruirla, con el procedimiento de SQLite para ampliar un CHECK) y pasa a este
 * estado los equipos con una orden reportada todavía sin entregar. Idempotente.
 */
export function ensureEquipmentStates(database: DatabaseSync): void {
  const fila = database
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'equipos_biomedicos'")
    .get() as { sql: string } | undefined;
  if (!fila) return;
  const viejo = "'EN_MANTENIMIENTO', 'DE_BAJA'";
  if (!fila.sql.includes('PENDIENTE_TALLER') && fila.sql.includes(viejo)) {
    const { schema_version } = database.prepare('PRAGMA schema_version').get() as { schema_version: number };
    // Node abre SQLite en modo defensivo (no deja tocar sqlite_master): se desactiva solo para este cambio.
    const protegido = database as unknown as { enableDefensive(activo: boolean): void };
    protegido.enableDefensive(false);
    database.exec('BEGIN');
    try {
      database.exec('PRAGMA writable_schema = ON');
      database
        .prepare("UPDATE sqlite_master SET sql = replace(sql, ?, ?) WHERE type = 'table' AND name = 'equipos_biomedicos'")
        .run(viejo, "'PENDIENTE_TALLER', 'EN_MANTENIMIENTO', 'DE_BAJA'");
      database.exec(`PRAGMA schema_version = ${Number(schema_version) + 1}`);
      database.exec('PRAGMA writable_schema = OFF');
      database.exec('COMMIT');
    } catch (err) {
      database.exec('ROLLBACK');
      database.exec('PRAGMA writable_schema = OFF');
      throw err;
    } finally {
      protegido.enableDefensive(true);
    }
  }
  const tieneOrdenes = database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'mantenimientos_equipos'").get();
  if (tieneOrdenes) {
    database.exec(`
      UPDATE equipos_biomedicos SET estado_operativo = 'PENDIENTE_TALLER'
       WHERE estado_operativo = 'EN_MANTENIMIENTO'
         AND EXISTS (SELECT 1 FROM mantenimientos_equipos m WHERE m.id_equipo = equipos_biomedicos.id_equipo AND m.estado_orden = 'REPORTADA');
    `);
  }
}

/** MNT-14 (#40): tipos de inconsistencia de datos. */
export const DATA_QUALITY_TYPES = ['SERIE_FICTICIA', 'SIN_SERVICIO_BASE', 'SIN_HABILITACION', 'CODIGO_ATIPICO'] as const;

/**
 * MNT-14 (#40): observación y marca "regularizado" por equipo y tipo de
 * inconsistencia (la detección se calcula en el servicio). Idempotente.
 */
export function ensureDataQualitySchema(database: DatabaseSync): void {
  const hasEquipos = database
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'equipos_biomedicos'")
    .get();
  if (!hasEquipos) return;
  database.exec(`
    CREATE TABLE IF NOT EXISTS calidad_datos_revisiones (
      id_equipo INTEGER NOT NULL REFERENCES equipos_biomedicos(id_equipo),
      tipo TEXT NOT NULL CONSTRAINT ck_calidad_tipo CHECK (tipo IN (${DATA_QUALITY_TYPES.map((t) => `'${t}'`).join(', ')})),
      observacion TEXT,
      regularizado INTEGER NOT NULL DEFAULT 0 CONSTRAINT ck_calidad_regularizado CHECK (regularizado IN (0, 1)),
      actualizado_por INTEGER REFERENCES usuarios(id_usuarios),
      actualizado_el TEXT NOT NULL,
      PRIMARY KEY (id_equipo, tipo)
    );
  `);
}

/** MNT-10 (#36): tipos de alerta operativa (los no evaluados todavía quedan reservados). */
export const ALERT_TYPES = [
  'RETENIDO_48H',
  'RETENIDO_72H',
  'TALLER_RECORDATORIO_7D',
  'TALLER_LIMITE',
  'SERIE_INCONSISTENTE',
  'SERVICE_PROXIMO',
  'PRESTAMO_VENCIDO',
  'STOCK_BAJO',
  'EQUIPO_DESACTUALIZADO',
] as const;

/**
 * MNT-10 (#36): alertas operativas calculadas y sus lecturas por usuario.
 * `clave_unica` (índice único) evita duplicados; el servicio verifica la
 * existencia antes de insertar. Idempotente.
 */
export function ensureAlertsSchema(database: DatabaseSync): void {
  const hasEquipos = database
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'equipos_biomedicos'")
    .get();
  if (!hasEquipos) return;
  database.exec(`
    CREATE TABLE IF NOT EXISTS alertas (
      id_alerta INTEGER PRIMARY KEY AUTOINCREMENT,
      tipo TEXT NOT NULL CONSTRAINT ck_alertas_tipo CHECK (tipo IN (${ALERT_TYPES.map((t) => `'${t}'`).join(', ')})),
      id_equipo INTEGER REFERENCES equipos_biomedicos(id_equipo),
      id_mantenimiento INTEGER,
      id_movimiento INTEGER,
      severidad TEXT NOT NULL CONSTRAINT ck_alertas_severidad CHECK (severidad IN ('INFO', 'AVISO', 'CRITICA')),
      mensaje TEXT NOT NULL,
      clave_unica TEXT NOT NULL,
      creada_el TEXT NOT NULL,
      resuelta_el TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS ux_alertas_clave ON alertas (clave_unica);
    CREATE INDEX IF NOT EXISTS ix_alertas_abiertas ON alertas (resuelta_el, tipo);
    CREATE TABLE IF NOT EXISTS alertas_lecturas (
      id_alerta INTEGER NOT NULL REFERENCES alertas(id_alerta),
      id_usuario INTEGER NOT NULL REFERENCES usuarios(id_usuarios),
      leida_el TEXT NOT NULL,
      PRIMARY KEY (id_alerta, id_usuario)
    );
  `);
}

/** MNT-07 (#33): texto con el que se identifican las órdenes de regularización. */
export const REGULARIZACION_FALLA = 'Regularización: equipo en taller sin orden de mantenimiento registrada';

/**
 * MNT-07 (#33): ningún equipo EN_MANTENIMIENTO puede quedar sin orden activa.
 * A los que no la tengan se les crea una orden ABIERTA de regularización.
 * Se excluyen los que cerraron su última orden como IRREPARABLE: quedan en
 * taller a la espera de la baja patrimonial (MNT-24). Idempotente; la fecha se
 * genera acá y viaja como parámetro (compatible con SQL Server, ver
 * database/08_regularizacion_taller.sql).
 */
export function regularizeWorkshopOrders(database: DatabaseSync, ahora = new Date()): number {
  const hasTables = database
    .prepare(
      `SELECT COUNT(*) AS n FROM sqlite_master
       WHERE type = 'table' AND name IN ('equipos_biomedicos', 'mantenimientos_equipos', 'usuarios')`
    )
    .get() as { n: number };
  if (Number(hasTables.n) < 3) return 0;

  const huerfanos = database
    .prepare(
      `SELECT e.id_equipo, e.numero_serie, e.ubicacion_actual_id
       FROM equipos_biomedicos e
       WHERE e.estado_operativo = 'EN_MANTENIMIENTO'
         AND NOT EXISTS (
           SELECT 1 FROM mantenimientos_equipos m
           WHERE m.id_equipo = e.id_equipo AND m.estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION'))
         AND NOT EXISTS (
           SELECT 1 FROM mantenimientos_equipos u
           WHERE u.id_equipo = e.id_equipo AND u.resultado = 'IRREPARABLE'
             AND u.id_mantenimiento = (SELECT MAX(x.id_mantenimiento) FROM mantenimientos_equipos x WHERE x.id_equipo = e.id_equipo))
       ORDER BY e.id_equipo`
    )
    .all() as Array<{ id_equipo: number; numero_serie: string; ubicacion_actual_id: number | null }>;
  if (huerfanos.length === 0) return 0;

  const usuario = database
    .prepare(
      `SELECT id_usuarios FROM usuarios
       ORDER BY CASE WHEN rol = 'ADMIN' THEN 0 ELSE 1 END, id_usuarios`
    )
    .get() as { id_usuarios: number } | undefined;
  if (!usuario) {
    logger.warn({ equipos: huerfanos.length }, '[DB] Hay equipos en taller sin orden y no hay usuarios para regularizarlos.');
    return 0;
  }

  const fecha = ahora.toISOString().slice(0, 19).replace('T', ' ');
  const insert = database.prepare(
    `INSERT INTO mantenimientos_equipos (
       id_equipo, estado_orden, criticidad, falla_declarada, fecha_reporte,
       usuario_reporta_id, ubicacion_origen_id, fecha_envio, observaciones
     ) VALUES (?, 'ABIERTA', 'NORMAL', ?, ?, ?, ?, ?, ?)`
  );
  database.exec('BEGIN IMMEDIATE;');
  try {
    for (const eq of huerfanos) {
      insert.run(
        eq.id_equipo,
        REGULARIZACION_FALLA,
        fecha,
        usuario.id_usuarios,
        eq.ubicacion_actual_id ?? null,
        fecha,
        'regularización'
      );
    }
    database.exec('COMMIT;');
  } catch (error) {
    database.exec('ROLLBACK;');
    throw error;
  }
  logger.warn(
    { equipos: huerfanos.map((e) => e.numero_serie) },
    `[DB] MNT-07: se crearon ${huerfanos.length} órdenes ABIERTA de regularización para equipos en taller sin orden.`
  );
  return huerfanos.length;
}

export class SqliteDatabase implements IDatabase {
  private db: DatabaseSync;
  private txDepth = 0;

  constructor(customPath?: string) {
    const dbPath =
      customPath ||
      process.env.DB_PATH ||
      path.resolve(__dirname, '../../../database/clinica_biomedico.sqlite');

    if (dbPath !== ':memory:' && !fs.existsSync(dbPath)) {
      logger.warn({ dbPath }, '[DB] Archivo SQLite no encontrado. Creando directorio si no existe.');
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    ensureAuditSchema(this.db);
    ensureConfigSchema(this.db);
    ensureMaintenanceSchema(this.db);
    ensureEquipmentStates(this.db);
    ensureServiceDatesSchema(this.db);
    ensureTechnicalSheetSchema(this.db);
    ensureAlertsSchema(this.db);
    ensureDataQualitySchema(this.db);
    regularizeWorkshopOrders(this.db);

    logger.info({ dbPath }, '[DB] Conectado exitosamente a SQLite con foreign_keys=ON');
  }

  query<T = any>(sql: string, params: any[] = []): T[] {
    const stmt = this.db.prepare(sql);
    return stmt.all(...params) as T[];
  }

  queryOne<T = any>(sql: string, params: any[] = []): T | null {
    const stmt = this.db.prepare(sql);
    const result = stmt.get(...params);
    return (result || null) as T | null;
  }

  execute(sql: string, params: any[] = []): { changes: number; lastInsertRowid: number | bigint } {
    const stmt = this.db.prepare(sql);
    const result = stmt.run(...params);
    return {
      changes: Number(result.changes),
      lastInsertRowid: result.lastInsertRowid,
    };
  }

  transaction<T>(fn: () => T): T {
    const isTopLevel = this.txDepth === 0;
    const savepointName = `sp_${this.txDepth}`;

    if (isTopLevel) {
      this.db.exec('BEGIN IMMEDIATE;');
    } else {
      this.db.exec(`SAVEPOINT ${savepointName};`);
    }

    this.txDepth++;
    try {
      const result = fn();
      if (isTopLevel) {
        this.db.exec('COMMIT;');
      } else {
        this.db.exec(`RELEASE SAVEPOINT ${savepointName};`);
      }
      return result;
    } catch (error) {
      if (isTopLevel) {
        try {
          this.db.exec('ROLLBACK;');
        } catch {
          // ignore if already rolled back
        }
      } else {
        try {
          this.db.exec(`ROLLBACK TO SAVEPOINT ${savepointName};`);
        } catch {
          // ignore
        }
      }
      throw error;
    } finally {
      this.txDepth--;
    }
  }

  execRaw(sql: string): void {
    this.db.exec(sql);
  }

  paginate(limit: number, offset = 0): { sql: string; params: number[] } {
    return { sql: 'LIMIT ? OFFSET ?', params: [Math.max(0, Math.floor(limit)), Math.max(0, Math.floor(offset))] };
  }

  close(): void {
    this.db.close();
  }
}

// Instancia singleton de Base de Datos (arquitectura preparada para MssqlDatabase)
export const db: IDatabase = new SqliteDatabase();
