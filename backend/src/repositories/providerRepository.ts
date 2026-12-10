import { db } from '../config/database';

export interface Provider {
  id_proveedor: number;
  nombre: string;
  cuit: string | null;
  telefono: string | null;
  email: string | null;
  contacto: string | null;
  activo: boolean;
  creado_el: string;
  ordenes_count: number;
}

export interface ProviderWritable {
  nombre?: string;
  cuit?: string | null;
  telefono?: string | null;
  email?: string | null;
  contacto?: string | null;
}

const mapRow = (r: Record<string, unknown>): Provider => ({
  id_proveedor: Number(r.id_proveedor),
  nombre: String(r.nombre),
  cuit: (r.cuit as string) ?? null,
  telefono: (r.telefono as string) ?? null,
  email: (r.email as string) ?? null,
  contacto: (r.contacto as string) ?? null,
  activo: Number(r.activo) === 1,
  creado_el: String(r.creado_el),
  ordenes_count: Number(r.ordenes_count || 0),
});

/** MNT-25 (#51): catálogo de proveedores de service externo. */
export class ProviderRepository {
  private baseSelect = `
    SELECT p.id_proveedor, p.nombre, p.cuit, p.telefono, p.email, p.contacto, p.activo, p.creado_el,
           (SELECT COUNT(*) FROM mantenimientos_equipos m WHERE m.id_proveedor = p.id_proveedor) AS ordenes_count
    FROM proveedores_service p
  `;

  findAll(incluirInactivos: boolean): Provider[] {
    const where = incluirInactivos ? '' : 'WHERE p.activo = 1';
    return db.query<Record<string, unknown>>(`${this.baseSelect} ${where} ORDER BY p.nombre`).map(mapRow);
  }

  findById(id: number): Provider | null {
    const r = db.queryOne<Record<string, unknown>>(`${this.baseSelect} WHERE p.id_proveedor = ?`, [id]);
    return r ? mapRow(r) : null;
  }

  /** Busca por nombre normalizado (sin mayúsculas ni espacios repetidos). */
  findByNormalizedName(normalizado: string, excluirId?: number): { id_proveedor: number; nombre: string } | null {
    const rows = db.query<{ id_proveedor: number; nombre: string }>('SELECT id_proveedor, nombre FROM proveedores_service');
    return (
      rows
        .map((r) => ({ id_proveedor: Number(r.id_proveedor), nombre: r.nombre }))
        .find((r) => r.id_proveedor !== excluirId && r.nombre.trim().replace(/\s+/g, ' ').toLowerCase() === normalizado) ?? null
    );
  }

  insert(data: Required<ProviderWritable>, ahora: string): number {
    const res = db.execute(
      `INSERT INTO proveedores_service (nombre, cuit, telefono, email, contacto, activo, creado_el)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [data.nombre, data.cuit, data.telefono, data.email, data.contacto, ahora]
    );
    return Number(res.lastInsertRowid);
  }

  update(id: number, data: ProviderWritable): void {
    const keys = (Object.keys(data) as Array<keyof ProviderWritable>).filter((k) => data[k] !== undefined);
    if (keys.length === 0) return;
    db.execute(
      `UPDATE proveedores_service SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id_proveedor = ?`,
      [...keys.map((k) => data[k] ?? null), id]
    );
  }

  setActive(id: number, activo: boolean): void {
    db.execute('UPDATE proveedores_service SET activo = ? WHERE id_proveedor = ?', [activo ? 1 : 0, id]);
  }

  delete(id: number): void {
    db.execute('DELETE FROM proveedores_service WHERE id_proveedor = ?', [id]);
  }
}
