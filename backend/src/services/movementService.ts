import { MovementRepository } from '../repositories/movementRepository';
import { Movement, CreateLoanDTO, CreateReturnDTO } from '../models/types';
import { ConfigService } from './configService';
import { BadRequestError } from '../errors/AppError';
import { calcularTurno, Turno, TURNOS } from '../utils/turno';

export interface ShiftReportFilters {
  turno?: Turno;
  desde?: string;
  hasta?: string;
  usuario_id?: number;
}

export interface ShiftReportEvent {
  tipo: 'SALIDA' | 'RETORNO';
  fecha: string;
  turno: Turno;
  usuario_id: number | null;
  nombre_usuario: string | null;
  movimiento: Movement;
}

export interface ShiftReportGroup {
  usuario_id: number | null;
  nombre_usuario: string;
  salidas: number;
  retornos: number;
  total: number;
}

/** Agrega el turno calculado a un movimiento. */
export function withTurno(m: Movement): Movement {
  const diurno = new ConfigService().getDayShiftMinutes();
  return {
    ...m,
    turno_salida: calcularTurno(m.fecha_salida, undefined, diurno),
    turno_retorno: calcularTurno(m.fecha_retorno_real, undefined, diurno),
  };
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

    return withTurno(this.repository.createLoan(dto));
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

    return withTurno(this.repository.createReturn(dto));
  }

  getActiveMovements(): Movement[] {
    return this.repository.findAllActive().map(withTurno);
  }

  getHistory(id_equipo?: number, limit = 50): Movement[] {
    return this.repository.findHistory(id_equipo, limit).map(withTurno);
  }

  getActiveLoanByEquipment(id_equipo: number): Movement | null {
    const m = this.repository.findActiveByEquipmentId(id_equipo);
    return m ? withTurno(m) : null;
  }

  /**
   * Reporte por turno (MNT-03): cada salida y cada retorno es un evento con su
   * turno y su usuario. Se filtra en el servicio porque el turno es derivado.
   */
  getShiftReport(filters: ShiftReportFilters): { eventos: ShiftReportEvent[]; por_usuario: ShiftReportGroup[] } {
    if (filters.turno && !TURNOS.includes(filters.turno)) {
      throw BadRequestError(`Turno inválido. Permitidos: ${TURNOS.join(', ')}`);
    }
    const desde = normalizeBound(filters.desde, false);
    const hasta = normalizeBound(filters.hasta, true);
    const movimientos = this.repository.findInRange(desde, hasta, filters.usuario_id);

    const eventos: ShiftReportEvent[] = [];
    for (const raw of movimientos) {
      const m = withTurno(raw);
      const candidatos: ShiftReportEvent[] = [];
      if (m.fecha_salida && m.turno_salida && m.usuario_envia_id) {
        candidatos.push({
          tipo: 'SALIDA', fecha: m.fecha_salida, turno: m.turno_salida,
          usuario_id: m.usuario_envia_id ?? null, nombre_usuario: m.nombre_usuario_envia ?? null, movimiento: m,
        });
      }
      if (m.fecha_retorno_real && m.turno_retorno) {
        candidatos.push({
          tipo: 'RETORNO', fecha: m.fecha_retorno_real, turno: m.turno_retorno,
          usuario_id: m.usuario_recibe_id ?? null, nombre_usuario: m.nombre_usuario_recibe ?? null, movimiento: m,
        });
      }
      for (const ev of candidatos) {
        if (filters.turno && ev.turno !== filters.turno) continue;
        if (desde && ev.fecha < desde) continue;
        if (hasta && ev.fecha > hasta) continue;
        if (filters.usuario_id && ev.usuario_id !== filters.usuario_id) continue;
        eventos.push(ev);
      }
    }
    eventos.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

    const grupos = new Map<string, ShiftReportGroup>();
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
