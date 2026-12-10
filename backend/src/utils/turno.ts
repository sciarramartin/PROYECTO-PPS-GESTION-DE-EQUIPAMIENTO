/**
 * MNT-03 (#29): turno de un movimiento u orden, derivado del timestamp.
 *
 * - DIURNO: lunes a viernes de 07:00 a 18:59 (hora de la clínica).
 * - NOCTURNO: lunes a viernes fuera de ese horario (incluye viernes desde las 19:00).
 * - FIN_DE_SEMANA: sábado y domingo completos.
 *
 * El turno no se guarda en la base: se calcula en el servidor (no es editable)
 * y funciona igual con SQLite y SQL Server. Los límites horarios están
 * pendientes de validar con la usuaria: se editan en la configuración del
 * sistema (TURNO_DIURNO_DESDE / TURNO_DIURNO_HASTA, MNT-27).
 */
export type Turno = 'DIURNO' | 'NOCTURNO' | 'FIN_DE_SEMANA';

export const TURNOS: Turno[] = ['DIURNO', 'NOCTURNO', 'FIN_DE_SEMANA'];

/** Límites por defecto del turno diurno, en minutos desde las 00:00 (07:00 a 19:00, fin exclusivo). */
export const TURNO_DIURNO_DEFAULT = { desde: 7 * 60, hasta: 19 * 60 };

/** Zona horaria de la clínica (Córdoba, Argentina). Se puede cambiar con CLINICA_TZ. */
export function clinicTimeZone(): string {
  return process.env.CLINICA_TZ || 'America/Argentina/Cordoba';
}

/**
 * Interpreta los timestamps que guarda la app. Los de SQLite vienen como
 * "YYYY-MM-DD HH:MM:SS" en UTC (sin zona); los ISO con "Z" se respetan.
 */
export function parseDbTimestamp(value: string | Date): Date {
  if (value instanceof Date) return value;
  const trimmed = value.trim();
  const iso = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(iso);
  return new Date(hasZone ? iso : `${iso}Z`);
}

const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function calcularTurno(
  value: string | Date | null | undefined,
  timeZone = clinicTimeZone(),
  diurno: { desde: number; hasta: number } = TURNO_DIURNO_DEFAULT
): Turno | null {
  if (!value) return null;
  const date = parseDbTimestamp(value);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const weekday = WEEKDAY_INDEX[parts.find((p) => p.type === 'weekday')?.value || ''];
  const hour = Number(parts.find((p) => p.type === 'hour')?.value);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value);
  const minutes = hour * 60 + minute;

  if (weekday === 0 || weekday === 6) return 'FIN_DE_SEMANA';
  if (minutes >= diurno.desde && minutes < diurno.hasta) return 'DIURNO';
  return 'NOCTURNO';
}

/** Marca de tiempo actual en el formato que ya usa la base ("YYYY-MM-DD HH:MM:SS", UTC). */
export function nowDbTimestamp(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function addHoursDbTimestamp(hours: number, date: Date = new Date()): string {
  return nowDbTimestamp(new Date(date.getTime() + hours * 3600 * 1000));
}
