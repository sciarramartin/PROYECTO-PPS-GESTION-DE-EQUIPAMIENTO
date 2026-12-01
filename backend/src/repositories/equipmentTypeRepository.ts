import { db } from '../config/database';
import { CreateEquipmentTypeDTO, EquipmentType, UpdateEquipmentTypeDTO } from '../models/types';
import { ConflictError, NotFoundError } from '../errors/AppError';

export class EquipmentTypeRepository {
  private baseSelect = `
    SELECT
      t.codigo,
      t.nombre,
      t.activo = 1 AS activo,
      t.creado_el,
      (SELECT COUNT(*) FROM articulos a WHERE UPPER(COALESCE(a.categoria, 'OTRO')) = t.codigo) AS articulos_count
    FROM tipos_equipo t
  `;

  findAll(incluirInactivos = false): EquipmentType[] {
    let sql = this.baseSelect;
    if (!incluirInactivos) {
      sql += ' WHERE t.activo = 1';
    }
    sql += ' ORDER BY t.activo DESC, t.nombre ASC';
    return db.query<any>(sql).map((r) => ({
      ...r,
      activo: Boolean(r.activo),
      articulos_count: Number(r.articulos_count || 0),
    }));
  }

  findByCode(codigo: string): EquipmentType | null {
    const row = db.queryOne<any>(`${this.baseSelect} WHERE t.codigo = ?`, [codigo.trim().toUpperCase()]);
    if (!row) return null;
    return {
      ...row,
      activo: Boolean(row.activo),
      articulos_count: Number(row.articulos_count || 0),
    };
  }

  create(dto: CreateEquipmentTypeDTO): EquipmentType {
    const cleanName = dto.nombre.trim();
    const rawCode = (dto.codigo || cleanName)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!rawCode) {
      throw ConflictError('No se pudo derivar un código válido para el tipo de equipo.');
    }

    const dupCode = this.findByCode(rawCode);
    if (dupCode) {
      throw ConflictError(`Ya existe un tipo de equipo con el código "${rawCode}".`);
    }

    const dupName = db.queryOne<{ codigo: string }>(
      'SELECT codigo FROM tipos_equipo WHERE LOWER(nombre) = LOWER(?)',
      [cleanName]
    );
    if (dupName) {
      throw ConflictError(`Ya existe un tipo de equipo llamado "${cleanName}".`);
    }

    db.execute('INSERT INTO tipos_equipo (codigo, nombre, activo) VALUES (?, ?, 1)', [rawCode, cleanName]);
    return this.findByCode(rawCode)!;
  }

  update(codigo: string, dto: UpdateEquipmentTypeDTO): EquipmentType {
    const cleanCode = codigo.trim().toUpperCase();
    const current = this.findByCode(cleanCode);
    if (!current) {
      throw NotFoundError(`Tipo de equipo "${cleanCode}" no encontrado.`);
    }

    const nextName = dto.nombre.trim();
    const dup = db.queryOne<{ codigo: string }>(
      'SELECT codigo FROM tipos_equipo WHERE LOWER(nombre) = LOWER(?) AND codigo != ?',
      [nextName, cleanCode]
    );
    if (dup) {
      throw ConflictError(`Ya existe otro tipo de equipo llamado "${nextName}".`);
    }

    db.execute('UPDATE tipos_equipo SET nombre = ? WHERE codigo = ?', [nextName, cleanCode]);
    return this.findByCode(cleanCode)!;
  }

  setActive(codigo: string, activo: boolean): EquipmentType {
    const cleanCode = codigo.trim().toUpperCase();
    const current = this.findByCode(cleanCode);
    if (!current) {
      throw NotFoundError(`Tipo de equipo "${cleanCode}" no encontrado.`);
    }

    if (!activo) {
      const activeArtCount = db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM articulos WHERE UPPER(categoria) = ? AND baja IS NULL',
        [cleanCode]
      );
      if (Number(activeArtCount?.cnt || 0) > 0) {
        throw ConflictError(
          `No se puede desactivar "${current.nombre}" porque tiene ${activeArtCount?.cnt} modelo(s) activos asociados.`
        );
      }
    }

    db.execute('UPDATE tipos_equipo SET activo = ? WHERE codigo = ?', [activo ? 1 : 0, cleanCode]);
    return this.findByCode(cleanCode)!;
  }

  hardDelete(codigo: string): void {
    const cleanCode = codigo.trim().toUpperCase();
    const current = this.findByCode(cleanCode);
    if (!current) {
      throw NotFoundError(`Tipo de equipo "${cleanCode}" no encontrado.`);
    }

    if ((current.articulos_count || 0) > 0) {
      throw ConflictError(
        `No es posible eliminar "${current.nombre}" porque posee ${current.articulos_count} modelo(s) asociados en catálogo.`,
        { articulos: current.articulos_count },
        'HISTORY_EXISTS'
      );
    }

    db.execute('DELETE FROM tipos_equipo WHERE codigo = ?', [cleanCode]);
  }
}
