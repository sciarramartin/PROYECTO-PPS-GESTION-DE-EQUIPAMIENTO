import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, beforeAll } from 'vitest';

process.env.DB_PATH = process.env.DB_PATH || ':memory:';

let ensureMaintenanceSchema: (db: DatabaseSync) => void;

beforeAll(async () => {
  ({ ensureMaintenanceSchema } = await import('../src/config/database'));
});

/** Base con el esquema anterior a MNT-01 y 4 órdenes, como la de producción. */
function legacyDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE usuarios (id_usuarios INTEGER PRIMARY KEY, login_name TEXT NOT NULL);
    CREATE TABLE ubicaciones (id_ubicacion INTEGER PRIMARY KEY, nombre TEXT);
    CREATE TABLE equipos_biomedicos (id_equipo INTEGER PRIMARY KEY, numero_serie TEXT);
    CREATE TABLE mantenimientos_equipos (
      id_mantenimiento INTEGER PRIMARY KEY AUTOINCREMENT,
      id_equipo INTEGER NOT NULL REFERENCES equipos_biomedicos(id_equipo),
      fecha_envio TEXT DEFAULT CURRENT_TIMESTAMP,
      falla_declarada TEXT NOT NULL,
      tipo_taller TEXT NOT NULL CHECK (tipo_taller IN ('INTERNO', 'EXTERNO')),
      proveedor_externo TEXT,
      numero_remito_externo TEXT,
      numero_acta_papel TEXT,
      fecha_devolucion TEXT,
      numero_serie_devuelto TEXT,
      usuario_entrego_id INTEGER NOT NULL REFERENCES usuarios(id_usuarios),
      usuario_recibio_id INTEGER REFERENCES usuarios(id_usuarios),
      estado_orden TEXT NOT NULL CHECK (estado_orden IN ('ABIERTA', 'EN_REPARACION', 'CERRADA')) DEFAULT 'ABIERTA'
    );
    INSERT INTO usuarios VALUES (1, 'alejandra'), (3, 'pbassi');
    INSERT INTO equipos_biomedicos VALUES (10, 'SN-10'), (11, 'SN-11'), (12, 'SN-12'), (13, 'SN-13'), (14, 'SN-14');
  `);
  const ins = db.prepare(`
    INSERT INTO mantenimientos_equipos
      (id_equipo, fecha_envio, falla_declarada, tipo_taller, proveedor_externo, numero_remito_externo, numero_acta_papel, usuario_entrego_id, estado_orden)
    VALUES (?, '2026-12-01 10:00:00', ?, 'INTERNO', 'Taller Bioingeniería CPVS', 'REM-2026-089', 'Folio 42 Libro UTI', 3, 'EN_REPARACION')`);
  ins.run(10, 'Falla A');
  ins.run(11, 'Falla B');
  ins.run(12, 'Falla C');
  ins.run(13, 'Falla D');
  return db;
}

const LEGACY_COLS = [
  'id_mantenimiento', 'id_equipo', 'fecha_envio', 'falla_declarada', 'tipo_taller', 'proveedor_externo',
  'numero_remito_externo', 'numero_acta_papel', 'fecha_devolucion', 'numero_serie_devuelto',
  'usuario_entrego_id', 'usuario_recibio_id', 'estado_orden',
].join(', ');

describe('MNT-01: migración de mantenimientos_equipos', () => {
  it('conserva las 4 órdenes y mapea reporte y usuario', () => {
    const db = legacyDb();
    const before = db.prepare(`SELECT ${LEGACY_COLS} FROM mantenimientos_equipos ORDER BY id_mantenimiento`).all();

    ensureMaintenanceSchema(db);

    const after = db.prepare(`SELECT ${LEGACY_COLS} FROM mantenimientos_equipos ORDER BY id_mantenimiento`).all();
    expect(after).toEqual(before);
    const mapped = db
      .prepare('SELECT usuario_reporta_id, fecha_reporte, fecha_envio FROM mantenimientos_equipos')
      .all() as any[];
    expect(mapped).toHaveLength(4);
    for (const row of mapped) {
      expect(row.usuario_reporta_id).toBe(3);
      expect(row.fecha_reporte).toBe(row.fecha_envio);
    }
    expect(db.prepare("PRAGMA foreign_key_check('mantenimientos_equipos')").all()).toHaveLength(0);
  });

  it('es idempotente: correrla dos veces no falla ni duplica', () => {
    const db = legacyDb();
    ensureMaintenanceSchema(db);
    ensureMaintenanceSchema(db);
    const n = db.prepare('SELECT COUNT(*) AS n FROM mantenimientos_equipos').get() as any;
    expect(Number(n.n)).toBe(4);
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'mantenimientos_equipos%'")
      .all();
    expect(tables).toEqual([{ name: 'mantenimientos_equipos' }]);
  });

  it('permite una orden REPORTADA sin taller ni entrega, y una sola orden activa por equipo', () => {
    const db = legacyDb();
    ensureMaintenanceSchema(db);
    const insert = db.prepare(`
      INSERT INTO mantenimientos_equipos (id_equipo, estado_orden, falla_declarada, fecha_reporte, usuario_reporta_id, criticidad)
      VALUES (?, ?, 'No enciende', '2026-12-10 12:00:00', 1, 'CRITICA')`);

    insert.run(14, 'REPORTADA');
    const row = db.prepare('SELECT tipo_taller, usuario_entrego_id, fecha_envio FROM mantenimientos_equipos WHERE id_equipo = 14').get() as any;
    expect(row).toEqual({ tipo_taller: null, usuario_entrego_id: null, fecha_envio: null });

    expect(() => insert.run(14, 'ABIERTA')).toThrow(/UNIQUE/);
    // El equipo 10 ya tiene una orden EN_REPARACION migrada
    expect(() => insert.run(10, 'REPORTADA')).toThrow(/UNIQUE/);
    // Una orden cerrada no bloquea una nueva
    db.prepare("UPDATE mantenimientos_equipos SET estado_orden = 'CERRADA', resultado = 'REPARADO' WHERE id_equipo = 10").run();
    expect(() => insert.run(10, 'REPORTADA')).not.toThrow();

    expect(() =>
      db.prepare("UPDATE mantenimientos_equipos SET estado_orden = 'PERDIDA' WHERE id_equipo = 14").run()
    ).toThrow(/CHECK/);
  });

  it('en una base nueva crea la tabla con el modelo nuevo', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      CREATE TABLE usuarios (id_usuarios INTEGER PRIMARY KEY);
      CREATE TABLE ubicaciones (id_ubicacion INTEGER PRIMARY KEY);
      CREATE TABLE equipos_biomedicos (id_equipo INTEGER PRIMARY KEY);
    `);
    ensureMaintenanceSchema(db);
    const cols = (db.prepare("PRAGMA table_info('mantenimientos_equipos')").all() as any[]).map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(['usuario_reporta_id', 'criticidad', 'resultado', 'fecha_cierre']));
  });
});
