import { db } from '../config/database';
import {
  Branch,
  CreateBranchDTO,
  CreateLocationDTO,
  Location,
  UpdateBranchDTO,
  UpdateLocationDTO,
} from '../models/types';
import { ConflictError, NotFoundError } from '../errors/AppError';

export class LocationRepository {
  private baseSelect = `
    SELECT 
      u.id_ubicacion,
      u.id_sucursal,
      s.nombre AS nombre_sucursal,
      u.nombre,
      u.tipo_ubicacion,
      u.sector_piso,
      u.id_deposito_legacy,
      u.nro_habitacion_legacy,
      u.cama_legacy,
      u.sector_legacy,
      u.activo = 1 AS activo
    FROM ubicaciones u
    INNER JOIN sucursales s ON u.id_sucursal = s.id_sucursal
  `;

  findAll(filters?: { tipo?: string; sucursal_id?: number; incluir_inactivos?: boolean }): Location[] {
    let sql = this.baseSelect;
    const conditions: string[] = [];
    const params: any[] = [];

    if (!filters?.incluir_inactivos) {
      conditions.push('u.activo = 1');
    }

    if (filters?.tipo) {
      conditions.push('u.tipo_ubicacion = ?');
      params.push(filters.tipo);
    }

    if (filters?.sucursal_id) {
      conditions.push('u.id_sucursal = ?');
      params.push(filters.sucursal_id);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ' ORDER BY u.activo DESC, u.tipo_ubicacion DESC, u.nombre ASC';

    return db.query<Location>(sql, params);
  }

  findById(id: number): Location | null {
    return db.queryOne<Location>(`${this.baseSelect} WHERE u.id_ubicacion = ?`, [id]);
  }

  getBranches(incluirInactivas = false): Branch[] {
    let sql = `
      SELECT
        s.id_sucursal,
        s.nombre,
        s.direccion,
        (s.baja IS NULL) = 1 AS activo,
        (SELECT COUNT(*) FROM ubicaciones u WHERE u.id_sucursal = s.id_sucursal AND u.activo = 1) AS ubicaciones_count
      FROM sucursales s
    `;
    if (!incluirInactivas) {
      sql += ' WHERE s.baja IS NULL';
    }
    sql += ' ORDER BY s.baja IS NOT NULL ASC, s.id_sucursal ASC';
    return db.query<any>(sql).map((r) => ({
      ...r,
      activo: Boolean(r.activo),
      ubicaciones_count: Number(r.ubicaciones_count || 0),
    }));
  }

  findBranchById(id: number): Branch | null {
    const row = db.queryOne<any>(
      `SELECT
        s.id_sucursal,
        s.nombre,
        s.direccion,
        (s.baja IS NULL) = 1 AS activo,
        (SELECT COUNT(*) FROM ubicaciones u WHERE u.id_sucursal = s.id_sucursal AND u.activo = 1) AS ubicaciones_count
       FROM sucursales s
       WHERE s.id_sucursal = ?`,
      [id]
    );
    if (!row) return null;
    return {
      ...row,
      activo: Boolean(row.activo),
      ubicaciones_count: Number(row.ubicaciones_count || 0),
    };
  }

  createBranch(dto: CreateBranchDTO): Branch {
    const cleanName = dto.nombre.trim();
    const dup = db.queryOne<{ id_sucursal: number }>(
      'SELECT id_sucursal FROM sucursales WHERE LOWER(nombre) = LOWER(?)',
      [cleanName]
    );
    if (dup) {
      throw ConflictError(`Ya existe una sede llamada "${cleanName}".`);
    }
    const maxRow = db.queryOne<{ max_id: number }>('SELECT COALESCE(MAX(id_sucursal), 0) AS max_id FROM sucursales');
    const nextId = Number(maxRow?.max_id || 0) + 1;
    db.execute(
      'INSERT INTO sucursales (id_sucursal, nombre, direccion, internados, baja) VALUES (?, ?, ?, 0, NULL)',
      [nextId, cleanName, dto.direccion?.trim() || null]
    );
    return this.findBranchById(nextId)!;
  }

  updateBranch(id: number, dto: UpdateBranchDTO): Branch {
    const current = this.findBranchById(id);
    if (!current) throw NotFoundError(`Sede con ID ${id} no encontrada.`);
    const nextName = dto.nombre !== undefined ? dto.nombre.trim() : current.nombre;
    if (nextName.toLowerCase() !== current.nombre.toLowerCase()) {
      const dup = db.queryOne<{ id_sucursal: number }>(
        'SELECT id_sucursal FROM sucursales WHERE LOWER(nombre) = LOWER(?) AND id_sucursal != ?',
        [nextName, id]
      );
      if (dup) throw ConflictError(`Ya existe otra sede llamada "${nextName}".`);
    }
    db.execute('UPDATE sucursales SET nombre = ?, direccion = ? WHERE id_sucursal = ?', [
      nextName,
      dto.direccion !== undefined ? (dto.direccion ? dto.direccion.trim() : null) : current.direccion,
      id,
    ]);
    return this.findBranchById(id)!;
  }

  setBranchActive(id: number, activo: boolean): Branch {
    const current = this.findBranchById(id);
    if (!current) throw NotFoundError(`Sede con ID ${id} no encontrada.`);
    if (!activo && (current.ubicaciones_count || 0) > 0) {
      throw ConflictError(
        `No se puede desactivar "${current.nombre}" porque posee ${current.ubicaciones_count} ubicaciones activas.`
      );
    }
    db.execute("UPDATE sucursales SET baja = CASE WHEN ? = 1 THEN NULL ELSE 'S' END WHERE id_sucursal = ?", [
      activo ? 1 : 0,
      id,
    ]);
    return this.findBranchById(id)!;
  }

  hardDeleteBranch(id: number): void {
    const current = this.findBranchById(id);
    if (!current) throw NotFoundError(`Sede con ID ${id} no encontrada.`);
    const refUb = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM ubicaciones WHERE id_sucursal = ?', [id]);
    const refSec = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM Sector WHERE id_sucursal = ?', [id]);
    if (Number(refUb?.cnt || 0) > 0 || Number(refSec?.cnt || 0) > 0) {
      throw ConflictError(
        'No es posible eliminar físicamente esta sede porque posee ubicaciones o sectores asociados.',
        { ubicaciones: refUb?.cnt || 0, sectores: refSec?.cnt || 0 },
        'HISTORY_EXISTS'
      );
    }
    db.execute('DELETE FROM sucursales WHERE id_sucursal = ?', [id]);
  }

  create(dto: CreateLocationDTO): Location {
    const idSucursal = dto.id_sucursal || 1;
    const branch = db.queryOne<{ id_sucursal: number }>(
      'SELECT id_sucursal FROM sucursales WHERE id_sucursal = ?',
      [idSucursal]
    );
    if (!branch) {
      throw NotFoundError(`Sucursal ${idSucursal} no encontrada.`);
    }

    const cleanName = dto.nombre.trim();
    const dup = db.queryOne<{ id_ubicacion: number }>(
      'SELECT id_ubicacion FROM ubicaciones WHERE LOWER(nombre) = LOWER(?) AND id_sucursal = ?',
      [cleanName, idSucursal]
    );
    if (dup) {
      throw ConflictError(`Ya existe una ubicación llamada "${cleanName}" en esa sede.`);
    }

    let idDepositoLegacy: number | null = null;
    if (
      (dto.tipo_ubicacion === 'SERVICIO' || dto.tipo_ubicacion === 'DEPOSITO' || dto.tipo_ubicacion === 'TALLER') &&
      dto.crear_deposito !== false
    ) {
      const depRes = db.execute('INSERT INTO depositos (nombre) VALUES (?)', [cleanName]);
      idDepositoLegacy = Number(depRes.lastInsertRowid);
    }

    const res = db.execute(
      `INSERT INTO ubicaciones (
        id_sucursal, nombre, tipo_ubicacion, sector_piso,
        id_deposito_legacy, nro_habitacion_legacy, cama_legacy, activo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        idSucursal,
        cleanName,
        dto.tipo_ubicacion,
        dto.sector_piso?.trim() || null,
        idDepositoLegacy,
        dto.nro_habitacion_legacy ?? null,
        dto.cama_legacy?.trim() || null,
      ]
    );

    return this.findById(Number(res.lastInsertRowid))!;
  }

  update(id: number, dto: UpdateLocationDTO): Location {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Ubicación con ID ${id} no encontrada.`);
    }

    const nextName = dto.nombre !== undefined ? dto.nombre.trim() : current.nombre;
    const nextBranch = dto.id_sucursal ?? current.id_sucursal;

    if (nextName.toLowerCase() !== current.nombre.toLowerCase() || nextBranch !== current.id_sucursal) {
      const dup = db.queryOne<{ id_ubicacion: number }>(
        'SELECT id_ubicacion FROM ubicaciones WHERE LOWER(nombre) = LOWER(?) AND id_sucursal = ? AND id_ubicacion != ?',
        [nextName, nextBranch, id]
      );
      if (dup) {
        throw ConflictError(`Ya existe otra ubicación llamada "${nextName}" en esa sede.`);
      }
    }

    db.execute(
      `UPDATE ubicaciones
       SET id_sucursal = ?,
           nombre = ?,
           tipo_ubicacion = ?,
           sector_piso = ?,
           nro_habitacion_legacy = ?,
           cama_legacy = ?
       WHERE id_ubicacion = ?`,
      [
        nextBranch,
        nextName,
        dto.tipo_ubicacion ?? current.tipo_ubicacion,
        dto.sector_piso !== undefined ? (dto.sector_piso ? dto.sector_piso.trim() : null) : current.sector_piso,
        dto.nro_habitacion_legacy !== undefined ? dto.nro_habitacion_legacy : current.nro_habitacion_legacy ?? null,
        dto.cama_legacy !== undefined ? (dto.cama_legacy ? dto.cama_legacy.trim() : null) : current.cama_legacy ?? null,
        id,
      ]
    );

    if (current.id_deposito_legacy && dto.nombre !== undefined) {
      db.execute('UPDATE depositos SET nombre = ? WHERE id_depositos = ?', [nextName, current.id_deposito_legacy]);
    }

    return this.findById(id)!;
  }

  setActive(id: number, activo: boolean): Location {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Ubicación con ID ${id} no encontrada.`);
    }

    if (!activo) {
      const eqCount = db.queryOne<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM equipos_biomedicos WHERE ubicacion_actual_id = ? AND estado_operativo != 'DE_BAJA'",
        [id]
      );
      if (Number(eqCount?.cnt || 0) > 0) {
        throw ConflictError(
          `No se puede desactivar "${current.nombre}" porque tiene ${eqCount?.cnt} equipo(s) asignados actualmente allí.`
        );
      }
      const activeMovCount = db.queryOne<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM movimientos_equipos WHERE estado_movimiento = 'EN_CURSO' AND (ubicacion_origen_id = ? OR ubicacion_destino_id = ?)",
        [id, id]
      );
      if (Number(activeMovCount?.cnt || 0) > 0) {
        throw ConflictError(
          `No se puede desactivar "${current.nombre}" porque participa en traslados EN_CURSO.`
        );
      }
    }

    db.execute('UPDATE ubicaciones SET activo = ? WHERE id_ubicacion = ?', [activo ? 1 : 0, id]);
    return this.findById(id)!;
  }

  hardDelete(id: number): void {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Ubicación con ID ${id} no encontrada.`);
    }

    const eqRefs = db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM equipos_biomedicos WHERE ubicacion_actual_id = ? OR deposito_propietario_id = ?',
      [id, current.id_deposito_legacy ?? -1]
    );
    const movRefs = db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM movimientos_equipos WHERE ubicacion_origen_id = ? OR ubicacion_destino_id = ?',
      [id, id]
    );

    if (Number(eqRefs?.cnt || 0) > 0 || Number(movRefs?.cnt || 0) > 0) {
      throw ConflictError(
        'No es posible eliminar físicamente esta ubicación porque posee equipos o movimientos históricos vinculados. Puede desactivarla en su lugar.',
        { equipos: eqRefs?.cnt || 0, movimientos: movRefs?.cnt || 0 },
        'HISTORY_EXISTS'
      );
    }

    db.execute('DELETE FROM ubicaciones WHERE id_ubicacion = ?', [id]);
  }
}
