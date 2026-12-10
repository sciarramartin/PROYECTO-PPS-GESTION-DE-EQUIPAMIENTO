import { db } from '../config/database';
import { MaintenanceOrder, MaintenanceStatus, WorkshopType } from '../models/types';

export interface MaintenanceOrderView extends MaintenanceOrder {
  numero_serie: string;
  numero_sticker: string | null;
  nombre_articulo: string;
  estado_operativo: string;
  /** MNT-08: servicio dueño del equipo (filtro de la pantalla Taller). */
  deposito_propietario_id: number;
  nombre_servicio_propietario: string | null;
  nombre_usuario_reporta: string | null;
  nombre_usuario_entrego: string | null;
  nombre_usuario_recibio: string | null;
  nombre_ubicacion_origen: string | null;
  nombre_libro_servicio: string | null;
}

export interface MaintenanceFilters {
  estados?: MaintenanceStatus[];
  tipo_taller?: WorkshopType;
  id_equipo?: number;
  /** MNT-05: búsqueda por remito, folio del acta o número de serie. */
  remito?: string;
  folio?: string;
  serie?: string;
  /** MNT-08: servicio dueño del equipo. */
  deposito_id?: number;
  /** MNT-25: proveedor del catálogo. */
  id_proveedor?: number;
  limit?: number;
  offset?: number;
}

/** Columnas que se pueden escribir con update(). */
export type MaintenanceWritable = Partial<Omit<MaintenanceOrder, 'id_mantenimiento' | 'id_equipo'>>;

const WRITABLE: Array<keyof MaintenanceWritable> = [
  'estado_orden', 'criticidad', 'tipo_mantenimiento', 'falla_codigo', 'falla_declarada', 'fecha_reporte', 'usuario_reporta_id',
  'ubicacion_origen_id', 'tipo_taller', 'id_proveedor', 'proveedor_externo', 'numero_remito_externo',
  'motivo_excepcion_remito', 'libro_servicio_id', 'numero_acta_papel', 'fecha_envio', 'usuario_entrego_id', 'motivo_demora',
  'fecha_ultimo_recordatorio', 'fecha_reclamo', 'nota_reclamo', 'fecha_devolucion', 'numero_serie_devuelto',
  'inconsistencia_serie', 'serie_intento_fallido', 'fecha_inconsistencia', 'motivo_excepcion_serie',
  'usuario_recibio_id', 'resultado', 'fecha_cierre', 'observaciones',
];

/**
 * MNT-02 (#28): acceso a órdenes de mantenimiento. Consultas portables:
 * sin funciones de fecha del motor ni LIMIT crudo (usa db.paginate).
 */
export class MaintenanceRepository {
  private baseSelect = `
    SELECT
      m.*,
      e.numero_serie,
      e.numero_sticker,
      e.estado_operativo,
      e.deposito_propietario_id,
      d.nombre AS nombre_servicio_propietario,
      a.nombre AS nombre_articulo,
      ur.nombre AS nombre_usuario_reporta,
      ue.nombre AS nombre_usuario_entrego,
      urc.nombre AS nombre_usuario_recibio,
      uo.nombre AS nombre_ubicacion_origen,
      ul.nombre AS nombre_libro_servicio
    FROM mantenimientos_equipos m
    INNER JOIN equipos_biomedicos e ON e.id_equipo = m.id_equipo
    INNER JOIN articulos a ON a.articulo = e.articulo_id
    LEFT JOIN depositos d ON d.id_depositos = e.deposito_propietario_id
    LEFT JOIN usuarios ur ON ur.id_usuarios = m.usuario_reporta_id
    LEFT JOIN usuarios ue ON ue.id_usuarios = m.usuario_entrego_id
    LEFT JOIN usuarios urc ON urc.id_usuarios = m.usuario_recibio_id
    LEFT JOIN ubicaciones uo ON uo.id_ubicacion = m.ubicacion_origen_id
    LEFT JOIN ubicaciones ul ON ul.id_ubicacion = m.libro_servicio_id
  `;

  findById(id: number): MaintenanceOrderView | null {
    return db.queryOne<MaintenanceOrderView>(`${this.baseSelect} WHERE m.id_mantenimiento = ?`, [id]);
  }

  findActiveByEquipment(idEquipo: number): MaintenanceOrderView | null {
    return db.queryOne<MaintenanceOrderView>(
      `${this.baseSelect}
       WHERE m.id_equipo = ? AND m.estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION')
       ORDER BY m.id_mantenimiento DESC`,
      [idEquipo]
    );
  }

  findMany(filters: MaintenanceFilters): MaintenanceOrderView[] {
    const where: string[] = [];
    const params: any[] = [];
    if (filters.estados && filters.estados.length > 0) {
      where.push(`m.estado_orden IN (${filters.estados.map(() => '?').join(', ')})`);
      params.push(...filters.estados);
    }
    if (filters.tipo_taller) {
      where.push('m.tipo_taller = ?');
      params.push(filters.tipo_taller);
    }
    if (filters.id_equipo) {
      where.push('m.id_equipo = ?');
      params.push(filters.id_equipo);
    }
    if (filters.id_proveedor) {
      where.push('m.id_proveedor = ?');
      params.push(filters.id_proveedor);
    }
    if (filters.deposito_id) {
      where.push('e.deposito_propietario_id = ?');
      params.push(filters.deposito_id);
    }
    if (filters.remito) {
      where.push('UPPER(m.numero_remito_externo) LIKE ?');
      params.push(`%${filters.remito.toUpperCase()}%`);
    }
    if (filters.folio) {
      where.push('UPPER(m.numero_acta_papel) LIKE ?');
      params.push(`%${filters.folio.toUpperCase()}%`);
    }
    if (filters.serie) {
      where.push('UPPER(e.numero_serie) LIKE ?');
      params.push(`%${filters.serie.toUpperCase()}%`);
    }
    const page = db.paginate(filters.limit ?? 500, filters.offset ?? 0);
    const sql = `${this.baseSelect}
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY m.fecha_reporte ASC, m.id_mantenimiento ASC
      ${page.sql}`;
    return db.query<MaintenanceOrderView>(sql, [...params, ...page.params]);
  }

  insert(data: {
    id_equipo: number;
    estado_orden: MaintenanceStatus;
    criticidad: string | null;
    tipo_mantenimiento?: string;
    falla_codigo: string | null;
    falla_declarada: string;
    fecha_reporte: string;
    usuario_reporta_id: number;
    ubicacion_origen_id: number | null;
    observaciones: string | null;
  }): number {
    const res = db.execute(
      `INSERT INTO mantenimientos_equipos (
        id_equipo, estado_orden, criticidad, tipo_mantenimiento, falla_codigo, falla_declarada,
        fecha_reporte, usuario_reporta_id, ubicacion_origen_id, observaciones
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.id_equipo, data.estado_orden, data.criticidad, data.tipo_mantenimiento ?? 'CORRECTIVO', data.falla_codigo, data.falla_declarada,
        data.fecha_reporte, data.usuario_reporta_id, data.ubicacion_origen_id, data.observaciones,
      ]
    );
    return Number(res.lastInsertRowid);
  }

  update(id: number, fields: MaintenanceWritable): void {
    const keys = (Object.keys(fields) as Array<keyof MaintenanceWritable>).filter((k) => WRITABLE.includes(k));
    if (keys.length === 0) return;
    db.execute(
      `UPDATE mantenimientos_equipos SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id_mantenimiento = ?`,
      [
        ...keys.map((k) => {
          const v = fields[k];
          if (v === undefined) return null;
          return typeof v === 'boolean' ? (v ? 1 : 0) : v; // bit 0/1 portable
        }),
        id,
      ]
    );
  }
}
