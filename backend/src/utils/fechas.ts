import { clinicTimeZone } from './tiempo';

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

/** MNT-11: fecha calendario (YYYY-MM-DD) en la zona horaria de la clínica. */
export function fechaClinica(date: Date = new Date(), timeZone = clinicTimeZone()): string {
  // en-CA formatea como YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Valida una fecha calendario YYYY-MM-DD real (rechaza 2026-02-30). */
export function esFechaValida(value: string): boolean {
  if (!FECHA_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** MNT-11: próximo service = último service + frecuencia en días. */
export function calcularProximoService(ultimo: string, frecuenciaDias: number): string {
  const d = new Date(`${ultimo}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + frecuenciaDias);
  return d.toISOString().slice(0, 10);
}

/** Días calendario de `desde` a `hasta` (negativo si `hasta` ya pasó). */
export function diasEntre(desde: string, hasta: string): number {
  const a = new Date(`${desde}T00:00:00Z`).getTime();
  const b = new Date(`${hasta}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}
