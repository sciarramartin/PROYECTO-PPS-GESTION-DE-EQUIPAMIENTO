import { db } from '../config/database';
import { CreateEquipmentDTO, Equipment, UpdateEquipmentDTO } from '../models/types';
import { ConflictError, NotFoundError } from '../errors/AppError';

export class EquipmentRepository {
  private baseSelect = `
    SELECT 
      e.id_equipo,
      e.articulo_id,
      a.nombre AS nombre_articulo,
      COALESCE(
        NULLIF(a.categoria, ''),
        CASE 
          WHEN a.nombre LIKE '%Bomba%' THEN 'BOMBA_INFUSION'
          WHEN a.nombre LIKE '%Respirador%' THEN 'RESPIRADOR'
          ELSE 'OTRO'
        END
      ) AS categoria,
      COALESCE(te.nombre, a.categoria, 'Otros Equipos') AS categoria_nombre,
      e.numero_serie,
      e.numero_sticker,
      e.codigo_qr,
      e.estado_operativo,
      e.deposito_propietario_id,
      d.nombre AS nombre_servicio_propietario,
      e.ubicacion_actual_id,
      u.nombre AS nombre_ubicacion_actual,
      u.tipo_ubicacion AS tipo_ubicacion_actual,
      u.sector_piso,
      e.habilitado_ministerio = 1 AS habilitado_ministerio,
      e.es_propio = 1 AS es_propio,
      e.propietario_tercero,
      e.cuit_tercero,
      e.motivo_baja,
      e.fecha_baja,
      mo.id_mantenimiento AS orden_activa_id,
      mo.estado_orden AS orden_activa_estado,
      mo.falla_declarada AS orden_activa_falla,
      mo.inconsistencia_serie AS orden_activa_inconsistencia,
      e.ultimo_service_fecha,
      e.proximo_service_fecha,
      e.tipo_ultimo_mantenimiento,
      e.frecuencia_service_dias,
      e.marca,
      e.modelo,
      e.denominacion_oficial,
      e.mantenimiento_tipo,
      e.observaciones,
      e.creado_el,
      e.actualizado_el
    FROM equipos_biomedicos e
    INNER JOIN articulos a ON e.articulo_id = a.articulo
    LEFT JOIN tipos_equipo te ON te.codigo = UPPER(COALESCE(NULLIF(a.categoria, ''), 'OTRO'))
    INNER JOIN depositos d ON e.deposito_propietario_id = d.id_depositos
    INNER JOIN ubicaciones u ON e.ubicacion_actual_id = u.id_ubicacion
    LEFT JOIN mantenimientos_equipos mo
      ON mo.id_equipo = e.id_equipo AND mo.estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION')
  `;

  findAll(filters?: {
    estado?: string;
    categoria?: string;
    deposito_id?: number;
    incluir_baja?: boolean;
    /** MNT-12: 1 habilitados, 0 en trámite. */
    habilitado?: 0 | 1;
  }): Equipment[] {
    let sql = this.baseSelect;
    const conditions: string[] = [];
    const params: any[] = [];

    if (filters?.habilitado === 0 || filters?.habilitado === 1) {
      conditions.push('e.habilitado_ministerio = ?');
      params.push(filters.habilitado);
    }
    if (filters?.estado) {
      conditions.push('e.estado_operativo = ?');
      params.push(filters.estado);
    } else if (!filters?.incluir_baja) {
      conditions.push("e.estado_operativo != 'DE_BAJA'");
    }

    if (filters?.categoria && filters.categoria !== 'ALL') {
      conditions.push(
        "COALESCE(NULLIF(a.categoria, ''), CASE WHEN a.nombre LIKE '%Bomba%' THEN 'BOMBA_INFUSION' WHEN a.nombre LIKE '%Respirador%' THEN 'RESPIRADOR' ELSE 'OTRO' END) = ?"
      );
      params.push(filters.categoria);
    }

    if (filters?.deposito_id) {
      conditions.push('e.deposito_propietario_id = ?');
      params.push(filters.deposito_id);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ' ORDER BY CAST(e.numero_sticker AS INTEGER) ASC, e.id_equipo ASC';

    return db.query<Equipment>(sql, params);
  }

  findById(id: number): Equipment | null {
    const sql = `${this.baseSelect} WHERE e.id_equipo = ?`;
    return db.queryOne<Equipment>(sql, [id]);
  }

  findByQuery(term: string): Equipment[] {
    const cleanTerm = term.trim();
    const sql = `
      ${this.baseSelect}
      WHERE (e.numero_sticker = ?
         OR e.numero_serie LIKE ?
         OR e.codigo_qr = ?)
        AND e.estado_operativo != 'DE_BAJA'
      ORDER BY e.numero_sticker ASC
    `;
    return db.query<Equipment>(sql, [cleanTerm, `%${cleanTerm}%`, cleanTerm]);
  }

  getMeta(): {
    articulos: Array<{ articulo: number; nombre: string }>;
    depositos: Array<{ id_depositos: number; nombre: string; id_ubicacion: number | null }>;
    terceros: Array<{ propietario_tercero: string; cuit_tercero: string | null }>;
  } {
    const articulos = db.query<{ articulo: number; nombre: string }>(
      'SELECT articulo, nombre FROM articulos WHERE baja IS NULL ORDER BY nombre ASC'
    );
    const depositos = db.query<{ id_depositos: number; nombre: string; id_ubicacion: number | null }>(
      `SELECT d.id_depositos, d.nombre, u.id_ubicacion
       FROM depositos d
       LEFT JOIN ubicaciones u ON u.id_deposito_legacy = d.id_depositos AND u.activo = 1
       ORDER BY d.id_depositos ASC`
    );
    const terceros = db.query<{ propietario_tercero: string; cuit_tercero: string | null }>(
      `SELECT DISTINCT propietario_tercero, cuit_tercero
       FROM equipos_biomedicos
       WHERE es_propio = 0 AND propietario_tercero IS NOT NULL AND TRIM(propietario_tercero) != ''
       ORDER BY propietario_tercero ASC`
    );
    return { articulos, depositos, terceros };
  }

  private resolveUbicacionInicial(depositoId: number, explicitUbicacionId?: number): number {
    if (explicitUbicacionId) {
      const ub = db.queryOne<{ id_ubicacion: number }>(
        'SELECT id_ubicacion FROM ubicaciones WHERE id_ubicacion = ? AND activo = 1',
        [explicitUbicacionId]
      );
      if (!ub) {
        throw NotFoundError(`Ubicación ${explicitUbicacionId} no encontrada o inactiva.`);
      }
      return ub.id_ubicacion;
    }

    const mapped = db.queryOne<{ id_ubicacion: number }>(
      'SELECT id_ubicacion FROM ubicaciones WHERE id_deposito_legacy = ? AND activo = 1 LIMIT 1',
      [depositoId]
    );
    if (mapped) return mapped.id_ubicacion;

    const fallback = db.queryOne<{ id_ubicacion: number }>(
      'SELECT id_ubicacion FROM ubicaciones WHERE activo = 1 ORDER BY id_ubicacion ASC LIMIT 1'
    );
    if (!fallback) {
      throw NotFoundError('No hay ubicaciones activas registradas para asignar al equipo.');
    }
    return fallback.id_ubicacion;
  }

  create(dto: CreateEquipmentDTO): Equipment {
    const cleanSerial = dto.numero_serie.trim();
    const cleanSticker = dto.numero_sticker ? dto.numero_sticker.trim() : null;
    const cleanQr =
      dto.codigo_qr && dto.codigo_qr.trim() !== ''
        ? dto.codigo_qr.trim()
        : `QR-${cleanSerial.replace(/[^A-Za-z0-9-]/g, '').toUpperCase()}-CPVS`;

    const existingSerial = db.queryOne<{ id_equipo: number }>(
      'SELECT id_equipo FROM equipos_biomedicos WHERE LOWER(numero_serie) = LOWER(?)',
      [cleanSerial]
    );
    if (existingSerial) {
      throw ConflictError(`Ya existe un equipo registrado con el N° de Serie "${cleanSerial}".`, {
        field: 'numero_serie',
      });
    }

    const existingQr = db.queryOne<{ id_equipo: number }>(
      'SELECT id_equipo FROM equipos_biomedicos WHERE LOWER(codigo_qr) = LOWER(?)',
      [cleanQr]
    );
    if (existingQr) {
      throw ConflictError(`Ya existe un equipo registrado con el código QR "${cleanQr}".`, {
        field: 'codigo_qr',
      });
    }

    const art = db.queryOne<{ articulo: number }>('SELECT articulo FROM articulos WHERE articulo = ?', [
      dto.articulo_id,
    ]);
    if (!art) throw NotFoundError(`Artículo/Modelo ${dto.articulo_id} no encontrado.`);

    const dep = db.queryOne<{ id_depositos: number }>('SELECT id_depositos FROM depositos WHERE id_depositos = ?', [
      dto.deposito_propietario_id,
    ]);
    if (!dep) throw NotFoundError(`Servicio propietario ${dto.deposito_propietario_id} no encontrado.`);

    const ubicacionId = this.resolveUbicacionInicial(dto.deposito_propietario_id, dto.ubicacion_actual_id);
    const esPropio = dto.es_propio === false ? 0 : 1;

    const res = db.execute(
      `INSERT INTO equipos_biomedicos (
        articulo_id, numero_serie, numero_sticker, codigo_qr,
        estado_operativo, deposito_propietario_id, ubicacion_actual_id,
        habilitado_ministerio, es_propio, propietario_tercero, cuit_tercero
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        dto.articulo_id,
        cleanSerial,
        cleanSticker,
        cleanQr,
        dto.estado_operativo || 'DISPONIBLE',
        dto.deposito_propietario_id,
        ubicacionId,
        dto.habilitado_ministerio === false ? 0 : 1,
        esPropio,
        esPropio === 0 ? dto.propietario_tercero || null : null,
        esPropio === 0 ? dto.cuit_tercero || null : null,
      ]
    );

    return this.findById(Number(res.lastInsertRowid))!;
  }

  update(id: number, dto: UpdateEquipmentDTO): Equipment {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Equipo con ID ${id} no encontrado.`);
    }

    const nextSerial = dto.numero_serie !== undefined ? dto.numero_serie.trim() : current.numero_serie;
    const nextQr = dto.codigo_qr !== undefined ? dto.codigo_qr.trim() : current.codigo_qr;

    if (nextSerial.toLowerCase() !== current.numero_serie.toLowerCase()) {
      const dup = db.queryOne<{ id_equipo: number }>(
        'SELECT id_equipo FROM equipos_biomedicos WHERE LOWER(numero_serie) = LOWER(?) AND id_equipo != ?',
        [nextSerial, id]
      );
      if (dup) {
        throw ConflictError(`El N° de Serie "${nextSerial}" ya pertenece a otro equipo.`, { field: 'numero_serie' });
      }
    }

    if (nextQr.toLowerCase() !== current.codigo_qr.toLowerCase()) {
      const dupQr = db.queryOne<{ id_equipo: number }>(
        'SELECT id_equipo FROM equipos_biomedicos WHERE LOWER(codigo_qr) = LOWER(?) AND id_equipo != ?',
        [nextQr, id]
      );
      if (dupQr) {
        throw ConflictError(`El código QR "${nextQr}" ya pertenece a otro equipo.`, { field: 'codigo_qr' });
      }
    }

    const nextEsPropio = dto.es_propio !== undefined ? (dto.es_propio ? 1 : 0) : current.es_propio ? 1 : 0;

    db.execute(
      `UPDATE equipos_biomedicos
       SET articulo_id = ?,
           numero_serie = ?,
           numero_sticker = ?,
           codigo_qr = ?,
           estado_operativo = ?,
           deposito_propietario_id = ?,
           ubicacion_actual_id = ?,
           habilitado_ministerio = ?,
           es_propio = ?,
           propietario_tercero = ?,
           cuit_tercero = ?,
           actualizado_el = datetime('now')
       WHERE id_equipo = ?`,
      [
        dto.articulo_id ?? current.articulo_id,
        nextSerial,
        dto.numero_sticker !== undefined ? (dto.numero_sticker ? dto.numero_sticker.trim() : null) : current.numero_sticker,
        nextQr,
        dto.estado_operativo ?? current.estado_operativo,
        dto.deposito_propietario_id ?? current.deposito_propietario_id,
        dto.ubicacion_actual_id ?? current.ubicacion_actual_id,
        dto.habilitado_ministerio !== undefined
          ? dto.habilitado_ministerio
            ? 1
            : 0
          : current.habilitado_ministerio
            ? 1
            : 0,
        nextEsPropio,
        nextEsPropio === 0
          ? dto.propietario_tercero !== undefined
            ? dto.propietario_tercero
            : current.propietario_tercero || null
          : null,
        nextEsPropio === 0
          ? dto.cuit_tercero !== undefined
            ? dto.cuit_tercero
            : current.cuit_tercero || null
          : null,
        id,
      ]
    );

    return this.findById(id)!;
  }

  /** MNT-11 (#37): fechas de service (las valida y calcula el servicio). */
  updateServiceData(
    id: number,
    data: {
      ultimo_service_fecha: string | null;
      proximo_service_fecha: string | null;
      tipo_ultimo_mantenimiento: string | null;
      frecuencia_service_dias: number | null;
    },
    ahora: string
  ): void {
    db.execute(
      `UPDATE equipos_biomedicos
       SET ultimo_service_fecha = ?, proximo_service_fecha = ?, tipo_ultimo_mantenimiento = ?,
           frecuencia_service_dias = ?, actualizado_el = ?
       WHERE id_equipo = ?`,
      [
        data.ultimo_service_fecha,
        data.proximo_service_fecha,
        data.tipo_ultimo_mantenimiento,
        data.frecuencia_service_dias,
        ahora,
        id,
      ]
    );
  }

  /** Ficha técnica (marca, modelo, denominación, mantenimiento, observaciones): la valida y normaliza el servicio. */
  updateFichaData(
    id: number,
    data: {
      marca: string | null;
      modelo: string | null;
      denominacion_oficial: string | null;
      mantenimiento_tipo: string | null;
      observaciones: string | null;
    },
    ahora: string
  ): void {
    db.execute(
      `UPDATE equipos_biomedicos
       SET marca = ?, modelo = ?, denominacion_oficial = ?, mantenimiento_tipo = ?, observaciones = ?, actualizado_el = ?
       WHERE id_equipo = ?`,
      [data.marca, data.modelo, data.denominacion_oficial, data.mantenimiento_tipo, data.observaciones, ahora, id]
    );
  }

  softDelete(id: number, motivo: string): Equipment {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Equipo con ID ${id} no encontrado.`);
    }
    if (current.estado_operativo === 'EN_USO') {
      throw ConflictError(
        'No se puede dar de baja un equipo que está EN_USO con paciente. Registre primero el reingreso con LT8.'
      );
    }

    db.execute(
      `UPDATE equipos_biomedicos
       SET estado_operativo = 'DE_BAJA',
           motivo_baja = ?,
           fecha_baja = datetime('now'),
           actualizado_el = datetime('now')
       WHERE id_equipo = ?`,
      [motivo.trim(), id]
    );

    return this.findById(id)!;
  }

  restore(id: number): Equipment {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Equipo con ID ${id} no encontrado.`);
    }
    if (current.estado_operativo !== 'DE_BAJA') {
      throw ConflictError('Solo se pueden reactivar equipos en estado DE_BAJA.');
    }

    const baseUbicacion = this.resolveUbicacionInicial(current.deposito_propietario_id);
    db.execute(
      `UPDATE equipos_biomedicos
       SET estado_operativo = 'DISPONIBLE',
           ubicacion_actual_id = ?,
           motivo_baja = NULL,
           fecha_baja = NULL,
           actualizado_el = datetime('now')
       WHERE id_equipo = ?`,
      [baseUbicacion, id]
    );

    return this.findById(id)!;
  }

  getHistoryCounts(id: number): { movements: number; maintenances: number } {
    const mov = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM movimientos_equipos WHERE id_equipo = ?', [
      id,
    ]);
    const maint = db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM mantenimientos_equipos WHERE id_equipo = ?',
      [id]
    );
    return {
      movements: Number(mov?.cnt || 0),
      maintenances: Number(maint?.cnt || 0),
    };
  }

  hardDelete(id: number): void {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Equipo con ID ${id} no encontrado.`);
    }
    if (current.estado_operativo === 'EN_USO') {
      throw ConflictError('No se puede eliminar un equipo actualmente EN_USO.');
    }
    const counts = this.getHistoryCounts(id);
    if (counts.movements > 0 || counts.maintenances > 0) {
      throw ConflictError(
        'Por trazabilidad ministerial (Regulación Sanitaria), no es posible eliminar físicamente un equipo con historial de movimientos o mantenimiento. Utilice la Baja Patrimonial (DE_BAJA).',
        counts,
        'HISTORY_EXISTS'
      );
    }

    // Datos derivados sin valor histórico (alertas calculadas y revisiones de calidad, MNT-10/MNT-14).
    db.execute('DELETE FROM alertas_lecturas WHERE id_alerta IN (SELECT id_alerta FROM alertas WHERE id_equipo = ?)', [id]);
    db.execute('DELETE FROM alertas WHERE id_equipo = ?', [id]);
    db.execute('DELETE FROM calidad_datos_revisiones WHERE id_equipo = ?', [id]);
    db.execute('DELETE FROM equipos_biomedicos WHERE id_equipo = ?', [id]);
  }
}
