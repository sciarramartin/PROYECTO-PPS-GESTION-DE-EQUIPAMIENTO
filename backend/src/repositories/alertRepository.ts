import { db } from '../config/database';

export type AlertSeverity = 'INFO' | 'AVISO' | 'CRITICA';

export interface AlertRow {
  id_alerta: number;
  tipo: string;
  id_equipo: number | null;
  id_mantenimiento: number | null;
  id_movimiento: number | null;
  severidad: AlertSeverity;
  mensaje: string;
  clave_unica: string;
  creada_el: string;
  resuelta_el: string | null;
  numero_serie: string | null;
  numero_sticker: string | null;
  nombre_articulo: string | null;
  leida_el: string | null;
}

export interface NewAlert {
  tipo: string;
  id_equipo: number | null;
  id_mantenimiento: number | null;
  id_movimiento: number | null;
  severidad: AlertSeverity;
  mensaje: string;
  clave_unica: string;
}

export interface OpenMovementRow {
  id_movimiento: number;
  id_equipo: number;
  fecha_salida: string | null;
  numero_serie: string;
  numero_sticker: string | null;
  nombre_articulo: string;
  nombre_ubicacion_destino: string | null;
}

export interface ActiveOrderRow {
  id_mantenimiento: number;
  id_equipo: number;
  estado_orden: string;
  fecha_reporte: string;
  fecha_envio: string | null;
  inconsistencia_serie: number | string | null;
  serie_intento_fallido: string | null;
  numero_serie: string;
  numero_sticker: string | null;
  nombre_articulo: string;
}

export interface ServiceDueRow {
  id_equipo: number;
  proximo_service_fecha: string;
  numero_serie: string;
  numero_sticker: string | null;
  nombre_articulo: string;
}

const toNum = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

/**
 * MNT-10 (#36): persistencia de alertas. Consultas portables: fechas como
 * parámetro, sin INSERT OR IGNORE (se verifica la clave antes), paginación con
 * db.paginate.
 */
export class AlertRepository {
  openMovements(): OpenMovementRow[] {
    return db.query<OpenMovementRow>(
      `SELECT m.id_movimiento, m.id_equipo, m.fecha_salida, e.numero_serie, e.numero_sticker,
              a.nombre AS nombre_articulo, ud.nombre AS nombre_ubicacion_destino
       FROM movimientos_equipos m
       INNER JOIN equipos_biomedicos e ON e.id_equipo = m.id_equipo
       INNER JOIN articulos a ON a.articulo = e.articulo_id
       LEFT JOIN ubicaciones ud ON ud.id_ubicacion = m.ubicacion_destino_id
       WHERE m.estado_movimiento = 'EN_CURSO'`
    );
  }

  activeOrders(): ActiveOrderRow[] {
    return db.query<ActiveOrderRow>(
      `SELECT o.id_mantenimiento, o.id_equipo, o.estado_orden, o.fecha_reporte, o.fecha_envio,
              o.inconsistencia_serie, o.serie_intento_fallido,
              e.numero_serie, e.numero_sticker, a.nombre AS nombre_articulo
       FROM mantenimientos_equipos o
       INNER JOIN equipos_biomedicos e ON e.id_equipo = o.id_equipo
       INNER JOIN articulos a ON a.articulo = e.articulo_id
       WHERE o.estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION')`
    );
  }

  /** MNT-11: equipos activos con próximo service cargado. */
  servicesDue(): ServiceDueRow[] {
    return db.query<ServiceDueRow>(
      `SELECT e.id_equipo, e.proximo_service_fecha, e.numero_serie, e.numero_sticker, a.nombre AS nombre_articulo
       FROM equipos_biomedicos e
       INNER JOIN articulos a ON a.articulo = e.articulo_id
       WHERE e.proximo_service_fecha IS NOT NULL AND e.estado_operativo <> 'DE_BAJA'`
    );
  }

  /** Alertas abiertas de los tipos indicados (para resolver las que ya no aplican). */
  openByTypes(tipos: readonly string[]): Array<{ id_alerta: number; clave_unica: string }> {
    if (tipos.length === 0) return [];
    return db
      .query<{ id_alerta: number | string; clave_unica: string }>(
        `SELECT id_alerta, clave_unica FROM alertas
         WHERE resuelta_el IS NULL AND tipo IN (${tipos.map(() => '?').join(', ')})`,
        [...tipos]
      )
      .map((r) => ({ id_alerta: Number(r.id_alerta), clave_unica: r.clave_unica }));
  }

  existsKey(clave: string): boolean {
    return !!db.queryOne('SELECT id_alerta FROM alertas WHERE clave_unica = ?', [clave]);
  }

  insert(a: NewAlert, ahora: string): number {
    const res = db.execute(
      `INSERT INTO alertas (tipo, id_equipo, id_mantenimiento, id_movimiento, severidad, mensaje, clave_unica, creada_el)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [a.tipo, a.id_equipo, a.id_mantenimiento, a.id_movimiento, a.severidad, a.mensaje, a.clave_unica, ahora]
    );
    return Number(res.lastInsertRowid);
  }

  resolve(idAlerta: number, ahora: string): void {
    db.execute('UPDATE alertas SET resuelta_el = ? WHERE id_alerta = ? AND resuelta_el IS NULL', [ahora, idAlerta]);
  }

  listForUser(
    idUsuario: number,
    tipos: readonly string[],
    opts: { soloNoLeidas?: boolean; incluirResueltas?: boolean; limit?: number; offset?: number }
  ): AlertRow[] {
    if (tipos.length === 0) return [];
    const where = [`al.tipo IN (${tipos.map(() => '?').join(', ')})`];
    if (!opts.incluirResueltas) where.push('al.resuelta_el IS NULL');
    if (opts.soloNoLeidas) where.push('l.leida_el IS NULL');
    const page = db.paginate(opts.limit ?? 100, opts.offset ?? 0);
    return db
      .query<AlertRow>(
        `SELECT al.id_alerta, al.tipo, al.id_equipo, al.id_mantenimiento, al.id_movimiento, al.severidad,
                al.mensaje, al.clave_unica, al.creada_el, al.resuelta_el,
                e.numero_serie, e.numero_sticker, a.nombre AS nombre_articulo, l.leida_el
         FROM alertas al
         LEFT JOIN equipos_biomedicos e ON e.id_equipo = al.id_equipo
         LEFT JOIN articulos a ON a.articulo = e.articulo_id
         LEFT JOIN alertas_lecturas l ON l.id_alerta = al.id_alerta AND l.id_usuario = ?
         WHERE ${where.join(' AND ')}
         ORDER BY al.creada_el DESC, al.id_alerta DESC
         ${page.sql}`,
        [idUsuario, ...tipos, ...page.params]
      )
      .map((r) => ({
        ...r,
        id_alerta: Number(r.id_alerta),
        id_equipo: toNum(r.id_equipo),
        id_mantenimiento: toNum(r.id_mantenimiento),
        id_movimiento: toNum(r.id_movimiento),
      }));
  }

  findById(idAlerta: number): { id_alerta: number; tipo: string } | null {
    const r = db.queryOne<{ id_alerta: number | string; tipo: string }>('SELECT id_alerta, tipo FROM alertas WHERE id_alerta = ?', [idAlerta]);
    return r ? { id_alerta: Number(r.id_alerta), tipo: r.tipo } : null;
  }

  isRead(idAlerta: number, idUsuario: number): boolean {
    return !!db.queryOne('SELECT id_alerta FROM alertas_lecturas WHERE id_alerta = ? AND id_usuario = ?', [idAlerta, idUsuario]);
  }

  markRead(idAlerta: number, idUsuario: number, ahora: string): void {
    if (this.isRead(idAlerta, idUsuario)) return;
    db.execute('INSERT INTO alertas_lecturas (id_alerta, id_usuario, leida_el) VALUES (?, ?, ?)', [idAlerta, idUsuario, ahora]);
  }
}
