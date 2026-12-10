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
      ('LT8_MINUTOS', '15', 'ENTERO', 'Tiempo de contacto del producto LT8 en el reingreso de traslados (minutos).', 1);
  `);
}

/**
 * MNT-03 (#29): turno habitual de cada operador, para organizar en el
 * Backoffice a los supervisores de día, de noche y de fin de semana.
 * Es informativo: el turno real de cada movimiento se calcula por su hora.
 */
export function ensureRolesSchema(database: DatabaseSync): void {
  const cols = database.prepare("PRAGMA table_info('usuarios')").all() as Array<{ name: string }>;
  if (cols.length > 0 && !cols.some((c) => c.name === 'turno_asignado')) {
    database.exec(
      "ALTER TABLE usuarios ADD COLUMN turno_asignado TEXT CHECK (turno_asignado IN ('DIURNO', 'NOCTURNO', 'FIN_DE_SEMANA', 'ROTATIVO'));"
    );
  }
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
    ensureRolesSchema(this.db);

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

  close(): void {
    this.db.close();
  }
}

// Instancia singleton de Base de Datos (arquitectura preparada para MssqlDatabase)
export const db: IDatabase = new SqliteDatabase();
