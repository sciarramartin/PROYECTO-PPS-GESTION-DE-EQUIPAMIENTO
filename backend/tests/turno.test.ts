import { describe, expect, it } from 'vitest';
import { calcularTurno, nowDbTimestamp, parseDbTimestamp } from '../src/utils/turno';

// Córdoba es UTC-3 todo el año: hora local = hora UTC - 3.
const TZ = 'America/Argentina/Cordoba';
const local = (isoLocal: string) => new Date(`${isoLocal}-03:00`);

describe('MNT-03: cálculo de turno', () => {
  it('lunes a viernes de 07:00 a 18:59 es DIURNO', () => {
    expect(calcularTurno(local('2026-12-07T07:00:00'), TZ)).toBe('DIURNO'); // lunes
    expect(calcularTurno(local('2026-12-11T18:59:59'), TZ)).toBe('DIURNO'); // viernes
  });

  it('bordes: viernes 19:00 NOCTURNO, sábado 00:00 y domingo 23:59 FIN_DE_SEMANA', () => {
    expect(calcularTurno(local('2026-12-11T19:00:00'), TZ)).toBe('NOCTURNO');
    expect(calcularTurno(local('2026-12-12T00:00:00'), TZ)).toBe('FIN_DE_SEMANA');
    expect(calcularTurno(local('2026-12-13T23:59:00'), TZ)).toBe('FIN_DE_SEMANA');
    expect(calcularTurno(local('2026-12-14T00:00:00'), TZ)).toBe('NOCTURNO'); // lunes 00:00
    expect(calcularTurno(local('2026-12-14T06:59:00'), TZ)).toBe('NOCTURNO');
  });

  it('interpreta los timestamps de la base como UTC', () => {
    // 2026-12-12 02:30 UTC = viernes 23:30 en Córdoba -> NOCTURNO (no fin de semana)
    expect(calcularTurno('2026-12-12 02:30:00', TZ)).toBe('NOCTURNO');
    expect(parseDbTimestamp('2026-12-12 02:30:00').toISOString()).toBe('2026-12-12T02:30:00.000Z');
    expect(nowDbTimestamp(new Date('2026-12-12T02:30:00.123Z'))).toBe('2026-12-12 02:30:00');
    expect(calcularTurno(null, TZ)).toBeNull();
  });
});
