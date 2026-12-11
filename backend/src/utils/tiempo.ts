/**
 * Utilidades de tiempo del sistema (funcionan igual con SQLite y SQL Server).
 *
 * Los timestamps se generan en la capa de servicio y se pasan como parámetro;
 * no se usan funciones de fecha propias del motor dentro de las consultas.
 */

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

/** Marca de tiempo actual en el formato que ya usa la base ("YYYY-MM-DD HH:MM:SS", UTC). */
export function nowDbTimestamp(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function addHoursDbTimestamp(hours: number, date: Date = new Date()): string {
  return nowDbTimestamp(new Date(date.getTime() + hours * 3600 * 1000));
}
