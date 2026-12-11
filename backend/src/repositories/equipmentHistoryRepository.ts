import { db } from '../config/database';

export interface HistoryMovementRow {
  id_movimiento: number;
  fecha_salida: string | null;
  fecha_retorno_real: string | null;
  desinfeccion_realizada: number | string | null;
  estado_movimiento: string;
  observaciones: string | null;
  nombre_ubicacion_origen: string | null;
  nombre_ubicacion_destino: string | null;
  nombre_ubicacion_retorno: string | null;
  nombre_usuario_envia: string | null;
  nombre_usuario_recibe: string | null;
}

export interface HistoryMaintenanceRow {
  id_mantenimiento: number;
  estado_orden: string;
  falla_declarada: string;
  fecha_reporte: string;
  fecha_envio: string | null;
  fecha_reclamo: string | null;
  nota_reclamo: string | null;
  fecha_cierre: string | null;
  proveedor_externo: string | null;
  taller_contacto: string | null;
  resultado: string | null;
  inconsistencia_serie: number | string | null;
  motivo_excepcion_serie: string | null;
  observaciones: string | null;
  nombre_ubicacion_origen: string | null;
  nombre_ubicacion_espera: string | null;
  nombre_usuario_reporta: string | null;
  nombre_usuario_entrego: string | null;
  nombre_usuario_recibio: string | null;
}

export interface HistoryAuditRow {
  id_auditoria: number;
  accion: string;
  usuario_nombre: string | null;
  datos_anteriores: string | null;
  datos_nuevos: string | null;
  motivo: string | null;
  creado_el: string | null;
}

/**
 * MNT-09 (#35): lecturas del historial por equipo. Tres consultas simples (sin
 * UNION entre tablas de tipos distintos): el servicio las une y ordena. Solo
 * lectura: este repositorio no tiene métodos de escritura.
 */
export class EquipmentHistoryRepository {
  movements(idEquipo: number): HistoryMovementRow[] {
    return db.query<HistoryMovementRow>(
      `SELECT m.id_movimiento, m.fecha_salida, m.fecha_retorno_real, m.desinfeccion_realizada,
              m.estado_movimiento, m.observaciones,
              uo.nombre AS nombre_ubicacion_origen, ud.nombre AS nombre_ubicacion_destino,
              urt.nombre AS nombre_ubicacion_retorno,
              ue.nombre AS nombre_usuario_envia, ur.nombre AS nombre_usuario_recibe
       FROM movimientos_equipos m
       LEFT JOIN ubicaciones uo ON uo.id_ubicacion = m.ubicacion_origen_id
       LEFT JOIN ubicaciones ud ON ud.id_ubicacion = m.ubicacion_destino_id
       LEFT JOIN ubicaciones urt ON urt.id_ubicacion = m.ubicacion_retorno_id
       LEFT JOIN usuarios ue ON ue.id_usuarios = m.usuario_envia_id
       LEFT JOIN usuarios ur ON ur.id_usuarios = m.usuario_recibe_id
       WHERE m.id_equipo = ?
       ORDER BY m.id_movimiento`,
      [idEquipo]
    );
  }

  maintenance(idEquipo: number): HistoryMaintenanceRow[] {
    return db.query<HistoryMaintenanceRow>(
      `SELECT m.id_mantenimiento, m.estado_orden, m.falla_declarada, m.fecha_reporte,
              m.fecha_envio, m.fecha_reclamo, m.nota_reclamo, m.fecha_cierre,
              m.proveedor_externo, m.taller_contacto, m.resultado,
              m.inconsistencia_serie, m.motivo_excepcion_serie, m.observaciones,
              uo.nombre AS nombre_ubicacion_origen, uesp.nombre AS nombre_ubicacion_espera,
              ur.nombre AS nombre_usuario_reporta, ue.nombre AS nombre_usuario_entrego,
              urc.nombre AS nombre_usuario_recibio
       FROM mantenimientos_equipos m
       LEFT JOIN ubicaciones uo ON uo.id_ubicacion = m.ubicacion_origen_id
       LEFT JOIN ubicaciones uesp ON uesp.id_ubicacion = m.ubicacion_espera_id
       LEFT JOIN usuarios ur ON ur.id_usuarios = m.usuario_reporta_id
       LEFT JOIN usuarios ue ON ue.id_usuarios = m.usuario_entrego_id
       LEFT JOIN usuarios urc ON urc.id_usuarios = m.usuario_recibio_id
       WHERE m.id_equipo = ?
       ORDER BY m.id_mantenimiento`,
      [idEquipo]
    );
  }

  /** Cambios de ficha, alta, baja y reactivación del equipo. */
  equipmentAudit(idEquipo: number): HistoryAuditRow[] {
    return db.query<HistoryAuditRow>(
      `SELECT id_auditoria, accion, usuario_nombre, datos_anteriores, datos_nuevos, motivo, creado_el
       FROM auditoria_cambios
       WHERE entidad = 'equipos_biomedicos' AND entidad_id = ?
         AND accion IN ('INSERT', 'UPDATE', 'SOFT_DELETE', 'RESTORE')
       ORDER BY id_auditoria`,
      [idEquipo]
    );
  }

  /** Ingresos a taller (órdenes no anuladas) desde una fecha, por equipo. */
  workshopEntriesSince(desde: string, idEquipo?: number): Array<{ id_equipo: number; n: number }> {
    const params: Array<string | number> = [desde];
    let filtro = '';
    if (idEquipo) {
      filtro = ' AND id_equipo = ?';
      params.push(idEquipo);
    }
    return db
      .query<{ id_equipo: number | string; n: number | string }>(
        `SELECT id_equipo, COUNT(*) AS n FROM mantenimientos_equipos
         WHERE estado_orden <> 'ANULADA' AND fecha_reporte >= ?${filtro}
         GROUP BY id_equipo`,
        params
      )
      .map((r) => ({ id_equipo: Number(r.id_equipo), n: Number(r.n) }));
  }
}
