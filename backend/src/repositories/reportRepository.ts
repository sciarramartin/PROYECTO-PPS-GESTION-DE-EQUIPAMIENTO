import { db } from '../config/database';

export interface HabilitacionRow {
  deposito_id: number;
  nombre_servicio: string;
  total: number;
  habilitados: number;
  en_tramite: number;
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
