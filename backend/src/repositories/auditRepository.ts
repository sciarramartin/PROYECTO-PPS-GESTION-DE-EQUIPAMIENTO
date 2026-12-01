import { db } from '../config/database';

export type AuditAction =
  | 'INSERT'
  | 'UPDATE'
  | 'SOFT_DELETE'
  | 'RESTORE'
  | 'DELETE'
  | 'STATUS_CHANGE'
  | 'LOGIN';

export interface AuditEntry {
  id_auditoria: number;
  entidad: string;
  entidad_id: number | null;
  accion: AuditAction;
  usuario_id: number | null;
  usuario_nombre: string | null;
  datos_anteriores: any;
  datos_nuevos: any;
  motivo: string | null;
  correlation_id: string | null;
  creado_el: string;
}

export interface CreateAuditDTO {
  entidad: string;
  entidad_id?: number | null;
  accion: AuditAction;
  usuario_id?: number | null;
  usuario_nombre?: string | null;
  datos_anteriores?: unknown;
  datos_nuevos?: unknown;
  motivo?: string | null;
  correlation_id?: string | null;
}

export class AuditRepository {
  log(dto: CreateAuditDTO): void {
    db.execute(
      `INSERT INTO auditoria_cambios (
        entidad, entidad_id, accion, usuario_id, usuario_nombre,
        datos_anteriores, datos_nuevos, motivo, correlation_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        dto.entidad,
        dto.entidad_id ?? null,
        dto.accion,
        dto.usuario_id ?? null,
        dto.usuario_nombre ?? null,
        dto.datos_anteriores !== undefined ? JSON.stringify(dto.datos_anteriores) : null,
        dto.datos_nuevos !== undefined ? JSON.stringify(dto.datos_nuevos) : null,
        dto.motivo ?? null,
        dto.correlation_id ?? null,
      ]
    );
  }

  findAll(filters?: { entidad?: string; accion?: string; limit?: number }): AuditEntry[] {
    let sql = `
      SELECT
        id_auditoria,
        entidad,
        entidad_id,
        accion,
        usuario_id,
        usuario_nombre,
        datos_anteriores,
        datos_nuevos,
        motivo,
        correlation_id,
        creado_el
      FROM auditoria_cambios
    `;
    const conditions: string[] = [];
    const params: any[] = [];

    if (filters?.entidad) {
      conditions.push('entidad = ?');
      params.push(filters.entidad);
    }
    if (filters?.accion) {
      conditions.push('accion = ?');
      params.push(filters.accion);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    const limit = Math.min(Math.max(filters?.limit || 100, 1), 500);
    sql += ' ORDER BY id_auditoria DESC LIMIT ?';
    params.push(limit);

    const rows = db.query<any>(sql, params);
    return rows.map((r) => ({
      ...r,
      datos_anteriores: safeJsonParse(r.datos_anteriores),
      datos_nuevos: safeJsonParse(r.datos_nuevos),
    }));
  }
}

function safeJsonParse(value: string | null): any {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
