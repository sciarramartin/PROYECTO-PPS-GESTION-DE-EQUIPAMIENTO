import { db } from '../config/database';

export interface HabilitacionRow {
  deposito_id: number;
  nombre_servicio: string;
  total: number;
  habilitados: number;
  en_tramite: number;
}

export interface PlanillaRow {
  id_equipo: number;
  nombre_servicio: string;
  deposito_id: number;
  id_sucursal: number | null;
  nombre_sede: string | null;
  articulo: string;
  categoria: string;
  familia: string | null;
  numero_serie: string;
  numero_sticker: string | null;
  estado_operativo: string;
  habilitado_ministerio: number;
  es_propio: number;
  propietario_tercero: string | null;
  cuit_tercero: string | null;
  tipo_ultimo_mantenimiento: string | null;
  ultimo_service_fecha: string | null;
  motivo_baja: string | null;
  orden_estado: string | null;
  orden_id: number | null;
  proveedor_externo: string | null;
  taller_contacto: string | null;
  marca: string | null;
  modelo: string | null;
  denominacion_oficial: string | null;
  mantenimiento_tipo: string | null;
  observaciones: string | null;
}

export interface QualityEquipmentRow {
  id_equipo: number;
  numero_serie: string;
  numero_sticker: string | null;
  codigo_qr: string;
  articulo: string;
  nombre_servicio: string;
  habilitado_ministerio: number;
  estado_operativo: string;
}

export interface QualityReviewRow {
  id_equipo: number;
  tipo: string;
  observacion: string | null;
  regularizado: number;
  actualizado_el: string;
  nombre_usuario: string | null;
}

const CATEGORIA_SQL = `COALESCE(NULLIF(a.categoria, ''), 'OTRO')`;

/**
 * Reportes de solo lectura. Consultas portables: CASE WHEN para contar
 * booleanos 0/1 y conversión con Number(...) en el mapper.
 */
export class ReportRepository {
  /** MNT-12 (#38): habilitación ministerial por servicio dueño (sin bajas). */
  habilitacionPorServicio(): HabilitacionRow[] {
    return db
      .query<Record<string, unknown>>(
        `SELECT d.id_depositos AS deposito_id, d.nombre AS nombre_servicio,
                COUNT(e.id_equipo) AS total,
                SUM(CASE WHEN e.habilitado_ministerio = 1 THEN 1 ELSE 0 END) AS habilitados,
                SUM(CASE WHEN e.habilitado_ministerio = 0 THEN 1 ELSE 0 END) AS en_tramite
         FROM depositos d
         INNER JOIN equipos_biomedicos e ON e.deposito_propietario_id = d.id_depositos AND e.estado_operativo <> 'DE_BAJA'
         GROUP BY d.id_depositos, d.nombre
         ORDER BY d.nombre`
      )
      .map((r) => ({
        deposito_id: Number(r.deposito_id),
        nombre_servicio: String(r.nombre_servicio).trim(),
        total: Number(r.total || 0),
        habilitados: Number(r.habilitados || 0),
        en_tramite: Number(r.en_tramite || 0),
      }));
  }

  /**
   * MNT-13 (#39): datos de la planilla ministerial. La sede es la de la
   * ubicación base del servicio dueño; la orden activa aporta el taller y su contacto.
   */
  planilla(filtros: { deposito_id?: number; id_sucursal?: number; incluir_bajas?: boolean }): PlanillaRow[] {
    const where: string[] = [];
    const params: Array<number> = [];
    if (!filtros.incluir_bajas) where.push("e.estado_operativo <> 'DE_BAJA'");
    if (filtros.deposito_id) {
      where.push('e.deposito_propietario_id = ?');
      params.push(filtros.deposito_id);
    }
    if (filtros.id_sucursal) {
      where.push('sb.id_sucursal = ?');
      params.push(filtros.id_sucursal);
    }
    return db
      .query<Record<string, unknown>>(
        `SELECT e.id_equipo, d.nombre AS nombre_servicio, d.id_depositos AS deposito_id,
                sb.id_sucursal, sb.nombre AS nombre_sede,
                a.nombre AS articulo, ${CATEGORIA_SQL} AS categoria, te.nombre AS familia,
                e.numero_serie, e.numero_sticker, e.estado_operativo, e.habilitado_ministerio, e.es_propio,
                e.propietario_tercero, e.cuit_tercero, e.tipo_ultimo_mantenimiento, e.ultimo_service_fecha, e.motivo_baja,
                mo.estado_orden AS orden_estado, mo.id_mantenimiento AS orden_id, mo.proveedor_externo,
                mo.taller_contacto, e.marca, e.modelo, e.denominacion_oficial, e.mantenimiento_tipo, e.observaciones
         FROM equipos_biomedicos e
         INNER JOIN articulos a ON a.articulo = e.articulo_id
         INNER JOIN depositos d ON d.id_depositos = e.deposito_propietario_id
         LEFT JOIN tipos_equipo te ON te.codigo = UPPER(${CATEGORIA_SQL})
         LEFT JOIN (
           SELECT u.id_deposito_legacy, MIN(u.id_sucursal) AS id_sucursal
           FROM ubicaciones u WHERE u.id_deposito_legacy IS NOT NULL GROUP BY u.id_deposito_legacy
         ) base ON base.id_deposito_legacy = d.id_depositos
         LEFT JOIN sucursales sb ON sb.id_sucursal = base.id_sucursal
         LEFT JOIN mantenimientos_equipos mo
           ON mo.id_equipo = e.id_equipo AND mo.estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION')
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY d.nombre, a.nombre, e.numero_serie`,
        params
      )
      .map((r) => ({
        ...(r as unknown as PlanillaRow),
        id_equipo: Number(r.id_equipo),
        deposito_id: Number(r.deposito_id),
        id_sucursal: r.id_sucursal === null || r.id_sucursal === undefined ? null : Number(r.id_sucursal),
        habilitado_ministerio: Number(r.habilitado_ministerio),
        es_propio: Number(r.es_propio),
        orden_id: r.orden_id === null || r.orden_id === undefined ? null : Number(r.orden_id),
        nombre_servicio: String(r.nombre_servicio).trim(),
      }));
  }

  /** MNT-14 (#40): equipos activos para evaluar la calidad de los datos. */
  qualityEquipment(): QualityEquipmentRow[] {
    return db
      .query<Record<string, unknown>>(
        `SELECT e.id_equipo, e.numero_serie, e.numero_sticker, e.codigo_qr, a.nombre AS articulo,
                d.nombre AS nombre_servicio, e.habilitado_ministerio, e.estado_operativo
         FROM equipos_biomedicos e
         INNER JOIN articulos a ON a.articulo = e.articulo_id
         LEFT JOIN depositos d ON d.id_depositos = e.deposito_propietario_id
         WHERE e.estado_operativo <> 'DE_BAJA'
         ORDER BY e.id_equipo`
      )
      .map((r) => ({
        ...(r as unknown as QualityEquipmentRow),
        id_equipo: Number(r.id_equipo),
        habilitado_ministerio: Number(r.habilitado_ministerio),
        nombre_servicio: r.nombre_servicio ? String(r.nombre_servicio).trim() : '',
      }));
  }

  qualityReviews(): QualityReviewRow[] {
    return db
      .query<Record<string, unknown>>(
        `SELECT r.id_equipo, r.tipo, r.observacion, r.regularizado, r.actualizado_el, u.nombre AS nombre_usuario
         FROM calidad_datos_revisiones r
         LEFT JOIN usuarios u ON u.id_usuarios = r.actualizado_por`
      )
      .map((r) => ({
        ...(r as unknown as QualityReviewRow),
        id_equipo: Number(r.id_equipo),
        regularizado: Number(r.regularizado),
      }));
  }

  /** Guarda la revisión (verifica existencia en vez de INSERT OR IGNORE / UPSERT). */
  saveQualityReview(idEquipo: number, tipo: string, observacion: string | null, regularizado: boolean, usuario: number, ahora: string): void {
    const existe = db.queryOne('SELECT id_equipo FROM calidad_datos_revisiones WHERE id_equipo = ? AND tipo = ?', [idEquipo, tipo]);
    if (existe) {
      db.execute(
        `UPDATE calidad_datos_revisiones SET observacion = ?, regularizado = ?, actualizado_por = ?, actualizado_el = ?
         WHERE id_equipo = ? AND tipo = ?`,
        [observacion, regularizado ? 1 : 0, usuario, ahora, idEquipo, tipo]
      );
    } else {
      db.execute(
        `INSERT INTO calidad_datos_revisiones (id_equipo, tipo, observacion, regularizado, actualizado_por, actualizado_el)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [idEquipo, tipo, observacion, regularizado ? 1 : 0, usuario, ahora]
      );
    }
  }

  /** MNT-12: habilitación por familia de equipo (bombas, respiradores...). */
  habilitacionPorFamilia(): Array<{ categoria: string; nombre: string; total: number; habilitados: number; en_tramite: number }> {
    return db
      .query<Record<string, unknown>>(
        `SELECT ${CATEGORIA_SQL} AS categoria, COALESCE(te.nombre, ${CATEGORIA_SQL}) AS nombre,
                COUNT(e.id_equipo) AS total,
                SUM(CASE WHEN e.habilitado_ministerio = 1 THEN 1 ELSE 0 END) AS habilitados,
                SUM(CASE WHEN e.habilitado_ministerio = 0 THEN 1 ELSE 0 END) AS en_tramite
         FROM equipos_biomedicos e
         INNER JOIN articulos a ON a.articulo = e.articulo_id
         LEFT JOIN tipos_equipo te ON te.codigo = UPPER(${CATEGORIA_SQL})
         WHERE e.estado_operativo <> 'DE_BAJA'
         GROUP BY ${CATEGORIA_SQL}, COALESCE(te.nombre, ${CATEGORIA_SQL})
         ORDER BY total DESC`
      )
      .map((r) => ({
        categoria: String(r.categoria),
        nombre: String(r.nombre).trim(),
        total: Number(r.total || 0),
        habilitados: Number(r.habilitados || 0),
        en_tramite: Number(r.en_tramite || 0),
      }));
  }
}
