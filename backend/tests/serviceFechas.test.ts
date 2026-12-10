import { beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = process.env.DB_PATH || ':memory:';

let fechas: typeof import('../src/utils/fechas');
let alertas: typeof import('../src/services/alertService');

beforeAll(async () => {
  fechas = await import('../src/utils/fechas');
  alertas = await import('../src/services/alertService');
});

describe('MNT-11: fechas de service', () => {
  it('calcula el próximo service sumando la frecuencia (con cambio de mes y año)', () => {
    expect(fechas.calcularProximoService('2026-12-10', 30)).toBe('2027-01-09');
    expect(fechas.calcularProximoService('2026-01-31', 1)).toBe('2026-02-01');
    expect(fechas.calcularProximoService('2028-02-28', 1)).toBe('2028-02-29');
    expect(fechas.calcularProximoService('2026-06-15', 365)).toBe('2027-06-15');
  });

  it('valida fechas calendario reales', () => {
    expect(fechas.esFechaValida('2026-12-10')).toBe(true);
    expect(fechas.esFechaValida('2026-02-30')).toBe(false);
    expect(fechas.esFechaValida('10/12/2026')).toBe(false);
  });

  it('fecha de la clínica en formato AAAA-MM-DD', () => {
    expect(fechas.fechaClinica(new Date('2026-12-10T02:00:00Z'), 'America/Argentina/Cordoba')).toBe('2026-12-09');
    expect(fechas.fechaClinica(new Date('2026-12-10T15:00:00Z'), 'America/Argentina/Cordoba')).toBe('2026-12-10');
  });

  it('alerta de service próximo: 30 días antes aviso, vencido crítica', () => {
    const eq = (proximo: string) => ({ id_equipo: 5, proximo_service_fecha: proximo, numero_serie: 'S-1', numero_sticker: null, nombre_articulo: 'Monitor' });
    expect(alertas.evaluarServiceProximo([eq('2027-01-15')], '2026-12-10', 30)).toEqual([]);
    const aviso = alertas.evaluarServiceProximo([eq('2027-01-09')], '2026-12-10', 30);
    expect(aviso[0]).toMatchObject({ tipo: 'SERVICE_PROXIMO', severidad: 'AVISO', clave_unica: 'SERVICE_PROXIMO:5:2027-01-09' });
    const vencido = alertas.evaluarServiceProximo([eq('2026-12-01')], '2026-12-10', 30);
    expect(vencido[0]).toMatchObject({ severidad: 'CRITICA', clave_unica: 'SERVICE_PROXIMO:5:2026-12-01:VENCIDO' });
  });
});
