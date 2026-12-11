import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, beforeAll } from 'vitest';

process.env.DB_PATH = process.env.DB_PATH || ':memory:';

let ensureEquipmentStates: (db: DatabaseSync) => void;

beforeAll(async () => {
  ({ ensureEquipmentStates } = await import('../src/config/database'));
});

/** Base con la restricción anterior (sin "Esperando taller") y órdenes en distintas etapas. */
function baseAnterior(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE equipos_biomedicos (
      id_equipo INTEGER PRIMARY KEY,
      estado_operativo TEXT NOT NULL CHECK (estado_operativo IN ('DISPONIBLE', 'EN_USO', 'EN_MANTENIMIENTO', 'DE_BAJA')) DEFAULT 'DISPONIBLE'
    );
    CREATE TABLE mantenimientos_equipos (
      id_mantenimiento INTEGER PRIMARY KEY AUTOINCREMENT,
      id_equipo INTEGER NOT NULL REFERENCES equipos_biomedicos(id_equipo),
      estado_orden TEXT NOT NULL
    );
    INSERT INTO equipos_biomedicos (id_equipo, estado_operativo) VALUES (1, 'EN_MANTENIMIENTO'), (2, 'EN_MANTENIMIENTO'), (3, 'DISPONIBLE');
    INSERT INTO mantenimientos_equipos (id_equipo, estado_orden) VALUES (1, 'REPORTADA'), (2, 'ABIERTA');
  `);
  return db;
}

describe('Estado "Esperando taller" (PENDIENTE_TALLER)', () => {
  it('amplía la restricción y pasa a "Esperando taller" solo a los equipos con la orden sin entregar', () => {
    const db = baseAnterior();
    expect(() => db.exec("UPDATE equipos_biomedicos SET estado_operativo = 'PENDIENTE_TALLER' WHERE id_equipo = 3")).toThrow();

    ensureEquipmentStates(db);

    const estado = (id: number) => (db.prepare('SELECT estado_operativo e FROM equipos_biomedicos WHERE id_equipo = ?').get(id) as { e: string }).e;
    expect(estado(1)).toBe('PENDIENTE_TALLER'); // orden REPORTADA: todavía no está en el taller
    expect(estado(2)).toBe('EN_MANTENIMIENTO'); // orden ABIERTA: ya se entregó
    expect(estado(3)).toBe('DISPONIBLE');
    // el estado nuevo ahora está permitido y los inválidos siguen rechazados
    db.exec("UPDATE equipos_biomedicos SET estado_operativo = 'PENDIENTE_TALLER' WHERE id_equipo = 3");
    expect(() => db.exec("UPDATE equipos_biomedicos SET estado_operativo = 'INVENTADO' WHERE id_equipo = 3")).toThrow();
    expect((db.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check).toBe('ok');
  });

  it('es idempotente: correrlo dos veces no cambia nada ni falla', () => {
    const db = baseAnterior();
    ensureEquipmentStates(db);
    const antes = db.prepare('SELECT id_equipo, estado_operativo FROM equipos_biomedicos ORDER BY 1').all();
    ensureEquipmentStates(db);
    expect(db.prepare('SELECT id_equipo, estado_operativo FROM equipos_biomedicos ORDER BY 1').all()).toEqual(antes);
  });
});
