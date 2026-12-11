import { db } from '../config/database';
import { Movement, CreateLoanDTO, CreateReturnDTO } from '../models/types';
import { BadRequestError, ConflictError, NotFoundError, UnauthorizedError } from '../errors/AppError';
import { ConfigService } from '../services/configService';
import { addHoursDbTimestamp, nowDbTimestamp } from '../utils/tiempo';

export class MovementRepository {
  private config = new ConfigService();

  private baseSelect = `
    SELECT 
      m.id_movimiento,
      m.id_equipo,
      e.numero_serie,
      e.numero_sticker,
      a.nombre AS nombre_articulo,
      COALESCE(
        NULLIF(a.categoria, ''),
        CASE 
          WHEN a.articulo IN (1001, 1002) THEN 'BOMBA_INFUSION'
          WHEN a.articulo IN (2001, 2002) THEN 'RESPIRADOR'
          ELSE 'OTRO'
        END
      ) AS categoria,
      m.ubicacion_origen_id,
      uo.nombre AS nombre_ubicacion_origen,
      m.ubicacion_destino_id,
      ud.nombre AS nombre_ubicacion_destino,
      ud.sector_piso AS sector_piso_destino,
      m.ubicacion_retorno_id,
      urt.nombre AS nombre_ubicacion_retorno,
      m.fecha_salida,
      m.fecha_retorno_estimada,
      m.fecha_retorno_real,
      m.desinfeccion_realizada = 1 AS desinfeccion_realizada,
      m.usuario_envia_id,
      ue.nombre AS nombre_usuario_envia,
      m.usuario_recibe_id,
      ur.nombre AS nombre_usuario_recibe,
      m.estado_movimiento,
      m.observaciones
    FROM movimientos_equipos m
    INNER JOIN equipos_biomedicos e ON m.id_equipo = e.id_equipo
    INNER JOIN articulos a ON e.articulo_id = a.articulo
    INNER JOIN ubicaciones uo ON m.ubicacion_origen_id = uo.id_ubicacion
    INNER JOIN ubicaciones ud ON m.ubicacion_destino_id = ud.id_ubicacion
    LEFT JOIN ubicaciones urt ON m.ubicacion_retorno_id = urt.id_ubicacion
    LEFT JOIN usuarios ue ON m.usuario_envia_id = ue.id_usuarios
    LEFT JOIN usuarios ur ON m.usuario_recibe_id = ur.id_usuarios
  `;

  findActiveByEquipmentId(id_equipo: number): Movement | null {
    const sql = `
      ${this.baseSelect}
      WHERE m.id_equipo = ? AND m.estado_movimiento = 'EN_CURSO'
      ORDER BY m.fecha_salida DESC
      LIMIT 1
    `;
    return db.queryOne<Movement>(sql, [id_equipo]);
  }

  findAllActive(): Movement[] {
    const sql = `
      ${this.baseSelect}
      WHERE m.estado_movimiento = 'EN_CURSO'
      ORDER BY m.fecha_salida DESC
    `;
    return db.query<Movement>(sql);
  }

  /** Sin usuario autenticado no hay movimiento: nunca se atribuye a otra persona. */
  private requireUserId(usuarioId?: number): number {
    if (!usuarioId) {
      throw UnauthorizedError('Debe iniciar sesión para registrar movimientos de equipos.');
    }
    return usuarioId;
  }

  /** Movimientos (abiertos y cerrados) cuya salida o retorno cae en el rango [desde, hasta]. */
  findInRange(desde?: string, hasta?: string, usuarioId?: number, limit = 500): Movement[] {
    const conditions: string[] = [];
    const params: any[] = [];
    if (desde) {
      conditions.push('(m.fecha_salida >= ? OR m.fecha_retorno_real >= ?)');
      params.push(desde, desde);
    }
    if (hasta) {
      conditions.push('(m.fecha_salida <= ? OR m.fecha_retorno_real <= ?)');
      params.push(hasta, hasta);
    }
    if (usuarioId) {
      conditions.push('(m.usuario_envia_id = ? OR m.usuario_recibe_id = ?)');
      params.push(usuarioId, usuarioId);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(limit);
    return db.query<Movement>(`${this.baseSelect} ${where} ORDER BY m.fecha_salida DESC LIMIT ?`, params);
  }

  findHistory(id_equipo?: number, limit = 50): Movement[] {
    let sql = this.baseSelect;
    const params: any[] = [];
    const conditions = ["m.estado_movimiento != 'EN_CURSO'"];

    if (id_equipo) {
      conditions.push('m.id_equipo = ?');
      params.push(id_equipo);
    }

    sql += ` WHERE ${conditions.join(' AND ')} ORDER BY m.fecha_retorno_real DESC, m.fecha_salida DESC LIMIT ?`;
    params.push(limit);

    return db.query<Movement>(sql, params);
  }

  /**
   * Resuelve la ubicación física a la que vuelve un equipo.
   * Si el operador eligió un destino, se valida y se usa ese. Si no,
   * se busca la ubicación mapeada al depósito propietario (legacy).
   */
  private resolveReturnLocation(explicitUbicacionId?: number, depositoPropietarioId?: number): number {
    if (explicitUbicacionId) {
      const ub = db.queryOne<{ id_ubicacion: number; tipo_ubicacion: string }>(
        'SELECT id_ubicacion, tipo_ubicacion FROM ubicaciones WHERE id_ubicacion = ? AND activo = 1',
        [explicitUbicacionId]
      );
      if (!ub) {
        throw NotFoundError(`Ubicación de destino ${explicitUbicacionId} no encontrada o inactiva.`);
      }
      return ub.id_ubicacion;
    }

    if (depositoPropietarioId) {
      const mapped = db.queryOne<{ id_ubicacion: number }>(
        'SELECT id_ubicacion FROM ubicaciones WHERE id_deposito_legacy = ? AND activo = 1 LIMIT 1',
        [depositoPropietarioId]
      );
      if (mapped) return mapped.id_ubicacion;
    }

    throw BadRequestError('No se pudo determinar la ubicación de destino para el reingreso.');
  }

  createLoan(dto: CreateLoanDTO): Movement {
    return db.transaction(() => {
      // 1. Obtener datos actuales del equipo
      const eq = db.queryOne<{
        id_equipo: number;
        estado_operativo: string;
        deposito_propietario_id: number;
        ubicacion_actual_id: number;
      }>('SELECT id_equipo, estado_operativo, deposito_propietario_id, ubicacion_actual_id FROM equipos_biomedicos WHERE id_equipo = ?', [dto.id_equipo]);

      if (!eq) {
        throw NotFoundError(`Equipo con ID ${dto.id_equipo} no encontrado.`);
      }

      if (eq.estado_operativo === 'EN_USO') {
        throw ConflictError('El equipo ya se encuentra registrado EN_USO.', { id_equipo: dto.id_equipo });
      }

      if (eq.estado_operativo === 'EN_MANTENIMIENTO' || eq.estado_operativo === 'PENDIENTE_TALLER') {
        // MNT-04: el bloqueo menciona la orden de mantenimiento activa
        const orden = db.queryOne<{ id_mantenimiento: number; estado_orden: string; falla_declarada: string }>(
          `SELECT id_mantenimiento, estado_orden, falla_declarada FROM mantenimientos_equipos
           WHERE id_equipo = ? AND estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION')`,
          [dto.id_equipo]
        );
        throw ConflictError(
          orden
            ? `El equipo no se puede asignar: tiene la orden de mantenimiento #${orden.id_mantenimiento} (${orden.estado_orden}) por "${orden.falla_declarada}".`
            : 'El equipo está EN_MANTENIMIENTO y no puede ser prestado.',
          { id_equipo: dto.id_equipo, id_mantenimiento: orden?.id_mantenimiento ?? null },
          'EQUIPMENT_IN_MAINTENANCE'
        );
      }

      if (eq.estado_operativo === 'DE_BAJA') {
        throw ConflictError('El equipo está dado de baja patrimonial.', { id_equipo: dto.id_equipo });
      }

      const destLoc = db.queryOne<{ id_ubicacion: number; activo: number }>(
        'SELECT id_ubicacion, activo FROM ubicaciones WHERE id_ubicacion = ?',
        [dto.ubicacion_destino_id]
      );
      if (!destLoc || destLoc.activo !== 1) {
        throw NotFoundError(`Ubicación de destino ${dto.ubicacion_destino_id} inexistente o inactiva.`);
      }

      const origenId = eq.ubicacion_actual_id;
      // MNT-03: el movimiento queda siempre a nombre del usuario autenticado.
      const usuarioEnviaId = this.requireUserId(dto.usuario_id);
      const horasEstimadas = dto.horas_retorno_estimado || 24;
      const ahora = nowDbTimestamp();
      const retornoEstimado = addHoursDbTimestamp(horasEstimadas);

      // 2. Insertar movimiento
      const insertSql = `
        INSERT INTO movimientos_equipos (
          id_equipo,
          ubicacion_origen_id,
          ubicacion_destino_id,
          fecha_salida,
          fecha_retorno_estimada,
          desinfeccion_realizada,
          usuario_envia_id,
          estado_movimiento,
          observaciones
        ) VALUES (
          ?,
          ?,
          ?,
          ?,
          ?,
          0,
          ?,
          'EN_CURSO',
          ?
        )
      `;

      const res = db.execute(insertSql, [
        dto.id_equipo,
        origenId,
        dto.ubicacion_destino_id,
        ahora,
        retornoEstimado,
        usuarioEnviaId,
        dto.observaciones || 'Préstamo operativo rápido'
      ]);

      // 3. Actualizar estado y ubicación actual del equipo
      db.execute(`
        UPDATE equipos_biomedicos
        SET estado_operativo = 'EN_USO',
            ubicacion_actual_id = ?,
            actualizado_el = ?
        WHERE id_equipo = ?
      `, [dto.ubicacion_destino_id, ahora, dto.id_equipo]);

      // 4. Retornar el movimiento creado
      const movimientoCreado = db.queryOne<Movement>(`${this.baseSelect} WHERE m.id_movimiento = ?`, [res.lastInsertRowid]);
      if (!movimientoCreado) {
        throw new Error('Error al recuperar el movimiento recién registrado.');
      }
      return movimientoCreado;
    });
  }

  createReturn(dto: CreateReturnDTO): Movement {
    if (!dto.desinfeccion_realizada) {
      throw BadRequestError(
        `Bioseguridad obligatoria: Se requiere certificar la desinfección con producto LT8 (Protocolo ${this.config.getLt8Minutes()} min).`
      );
    }

    // Texto con el que se certifica el reingreso: queda guardado tal cual en el
    // historial aunque luego cambie la configuración (MNT-22).
    const lt8Label = this.config.getLt8Label();

    return db.transaction(() => {
      // 1. Obtener datos actuales del equipo
      const eq = db.queryOne<{
        id_equipo: number;
        estado_operativo: string;
        deposito_propietario_id: number;
        ubicacion_actual_id: number;
      }>('SELECT id_equipo, estado_operativo, deposito_propietario_id, ubicacion_actual_id FROM equipos_biomedicos WHERE id_equipo = ?', [dto.id_equipo]);

      if (!eq) {
        throw NotFoundError(`Equipo con ID ${dto.id_equipo} no encontrado.`);
      }

      // 2. Resolver la ubicación física de destino del reingreso
      const destinoUbicacionId = this.resolveReturnLocation(
        dto.ubicacion_destino_id,
        eq.deposito_propietario_id
      );
      const destinoUbicacion = db.queryOne<{ tipo_ubicacion: string }>(
        'SELECT tipo_ubicacion FROM ubicaciones WHERE id_ubicacion = ?',
        [destinoUbicacionId]
      );
      const nuevoEstado = destinoUbicacion?.tipo_ubicacion === 'TALLER' ? 'EN_MANTENIMIENTO' : 'DISPONIBLE';

      // 3. Buscar movimiento activo
      const activo = this.findActiveByEquipmentId(dto.id_equipo);
      // MNT-03: el reingreso queda siempre a nombre del usuario autenticado.
      const usuarioRecibeId = this.requireUserId(dto.usuario_id);
      const ahora = nowDbTimestamp();

      let movId: number | bigint;
      if (activo) {
        // Cerrar movimiento existente
        db.execute(`
          UPDATE movimientos_equipos
          SET fecha_retorno_real = ?,
              desinfeccion_realizada = 1,
              usuario_recibe_id = ?,
              estado_movimiento = 'DEVUELTO',
              ubicacion_retorno_id = ?,
              observaciones = CASE 
                WHEN ? IS NOT NULL AND ? != '' THEN COALESCE(observaciones || ' | ', '') || ?
                ELSE observaciones 
              END
          WHERE id_movimiento = ?
        `, [
          ahora,
          usuarioRecibeId,
          destinoUbicacionId,
          dto.observaciones || null,
          dto.observaciones || null,
          `Retorno con ${lt8Label}: ${dto.observaciones || 'Conforme'}`,
          activo.id_movimiento
        ]);
        movId = activo.id_movimiento;
      } else {
        // Si por alguna razón no había movimiento registrado (ej. legacy), creamos el registro de retorno/cierre
        const insertRes = db.execute(`
          INSERT INTO movimientos_equipos (
            id_equipo,
            ubicacion_origen_id,
            ubicacion_destino_id,
            ubicacion_retorno_id,
            fecha_salida,
            fecha_retorno_real,
            desinfeccion_realizada,
            usuario_envia_id,
            usuario_recibe_id,
            estado_movimiento,
            observaciones
          ) VALUES (
            ?,
            ?,
            ?,
            ?,
            ?,
            ?,
            1,
            NULL,
            ?,
            'DEVUELTO',
            ?
          )
        `, [
          dto.id_equipo,
          eq.ubicacion_actual_id,
          destinoUbicacionId,
          destinoUbicacionId,
          ahora,
          ahora,
          usuarioRecibeId,
          `Reingreso directo con desinfección ${lt8Label}. ${dto.observaciones || ''}`
        ]);
        movId = insertRes.lastInsertRowid;
      }

      // 4. Restaurar el equipo en la ubicación de destino elegida
      db.execute(`
        UPDATE equipos_biomedicos
        SET estado_operativo = ?,
            ubicacion_actual_id = ?,
            actualizado_el = ?
        WHERE id_equipo = ?
      `, [nuevoEstado, destinoUbicacionId, ahora, dto.id_equipo]);

      // 4. Retornar movimiento cerrado
      const movimientoActualizado = db.queryOne<Movement>(`${this.baseSelect} WHERE m.id_movimiento = ?`, [movId]);
      return movimientoActualizado!;
    });
  }
}
