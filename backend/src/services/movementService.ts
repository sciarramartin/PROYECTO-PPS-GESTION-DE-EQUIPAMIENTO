import { MovementRepository } from '../repositories/movementRepository';
import { Movement, CreateLoanDTO, CreateReturnDTO } from '../models/types';
import { ConfigService } from './configService';
import { BadRequestError } from '../errors/AppError';

export interface MovementReportFilters {
  desde?: string;
  hasta?: string;
  usuario_id?: number;
}

export interface MovementReportEvent {
  tipo: 'SALIDA' | 'RETORNO';
  fecha: string;
  usuario_id: number | null;
  nombre_usuario: string | null;
  movimiento: Movement;
}

export interface MovementReportGroup {
  usuario_id: number | null;
  nombre_usuario: string;
  salidas: number;
  retornos: number;
  total: number;
}

export class MovementService {
  private repository = new MovementRepository();
  private config = new ConfigService();

  registerLoan(dto: CreateLoanDTO): Movement {
    if (!dto.id_equipo) {
      throw new Error('El ID de equipo es obligatorio.');
    }
    if (!dto.ubicacion_destino_id) {
      throw new Error('La ubicación de destino es obligatoria.');
    }

    return this.repository.createLoan(dto);
  }

  registerReturn(dto: CreateReturnDTO): Movement {
    if (!dto.id_equipo) {
      throw new Error('El ID de equipo es obligatorio.');
    }
    if (!dto.desinfeccion_realizada) {
      throw BadRequestError(
        `Es obligatorio certificar la desinfección con producto LT8 (Protocolo ${this.config.getLt8Minutes()} min).`
      );
    }

    return this.repository.createReturn(dto);
  }

  getActiveMovements(): Movement[] {
    return this.repository.findAllActive();
  }

  getHistory(id_equipo?: number, limit = 50): Movement[] {
    return this.repository.findHistory(id_equipo, limit);
  }

  getActiveLoanByEquipment(id_equipo: number): Movement | null {
    return this.repository.findActiveByEquipmentId(id_equipo);
  }

  /**
   * Reporte de movimientos por usuario (MNT-03): cada salida y cada retorno es
   * un evento con su usuario, para saber quién registró qué en un período.
   */
  getUserReport(filters: MovementReportFilters): { eventos: MovementReportEvent[]; por_usuario: MovementReportGroup[] } {
    const desde = normalizeBound(filters.desde, false);
    const hasta = normalizeBound(filters.hasta, true);
    const movimientos = this.repository.findInRange(desde, hasta, filters.usuario_id);

    const eventos: MovementReportEvent[] = [];
    for (const m of movimientos) {
      const candidatos: MovementReportEvent[] = [];
      if (m.fecha_salida && m.usuario_envia_id) {
        candidatos.push({
          tipo: 'SALIDA', fecha: m.fecha_salida,
          usuario_id: m.usuario_envia_id ?? null, nombre_usuario: m.nombre_usuario_envia ?? null, movimiento: m,
        });
      }
      if (m.fecha_retorno_real) {
        candidatos.push({
          tipo: 'RETORNO', fecha: m.fecha_retorno_real,
          usuario_id: m.usuario_recibe_id ?? null, nombre_usuario: m.nombre_usuario_recibe ?? null, movimiento: m,
        });
      }
      for (const ev of candidatos) {
        if (desde && ev.fecha < desde) continue;
        if (hasta && ev.fecha > hasta) continue;
        if (filters.usuario_id && ev.usuario_id !== filters.usuario_id) continue;
        eventos.push(ev);
      }
    }
    eventos.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

    const grupos = new Map<string, MovementReportGroup>();
    for (const ev of eventos) {
      const key = String(ev.usuario_id ?? 'sin-usuario');
      const g = grupos.get(key) || {
        usuario_id: ev.usuario_id,
        nombre_usuario: ev.nombre_usuario || 'Sin usuario (registro histórico)',
        salidas: 0,
        retornos: 0,
        total: 0,
      };
      if (ev.tipo === 'SALIDA') g.salidas++;
      else g.retornos++;
      g.total++;
      grupos.set(key, g);
    }
    const por_usuario = [...grupos.values()].sort((a, b) => b.total - a.total);
    return { eventos, por_usuario };
  }
}

/** Acepta "YYYY-MM-DD" o una fecha ISO y la lleva al formato de la base (UTC). */
function normalizeBound(value: string | undefined, endOfDay: boolean): string | undefined {
  if (!value) return undefined;
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${v} ${endOfDay ? '23:59:59' : '00:00:00'}`;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw BadRequestError(`Fecha inválida: ${value}`);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}
