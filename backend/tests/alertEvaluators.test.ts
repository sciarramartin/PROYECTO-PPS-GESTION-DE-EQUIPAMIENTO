import { beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = process.env.DB_PATH || ':memory:';

type Mod = typeof import('../src/services/alertService');
let m: Mod;

beforeAll(async () => {
  m = await import('../src/services/alertService');
});

// Reloj simulado: todas las fechas se calculan a partir de este instante.
const AHORA = new Date('2026-12-10T12:00:00Z');
const hace = (ms: number) => new Date(AHORA.getTime() - ms).toISOString().slice(0, 19).replace('T', ' ');
const H = 3600000;
const D = 24 * H;

const mov = (horas: number) => ({
  id_movimiento: 7,
  id_equipo: 3,
  fecha_salida: hace(horas * H),
  numero_serie: 'LX-1',
  numero_sticker: '3',
  nombre_articulo: 'Bomba',
  nombre_ubicacion_destino: 'UTI Cama 1',
});

const orden = (dias: number, extra: Record<string, unknown> = {}) => ({
  id_mantenimiento: 21,
  id_equipo: 3,
  estado_orden: 'ABIERTA',
  fecha_reporte: hace((dias + 1) * D),
  fecha_envio: hace(dias * D),
  inconsistencia_serie: 0,
  serie_intento_fallido: null,
  numero_serie: 'LX-1',
  numero_sticker: '3',
  nombre_articulo: 'Bomba',
  ...extra,
});

describe('MNT-10: evaluadores de alertas con reloj simulado', () => {
  it('retención: nada a las 47 h, aviso a las 49 h y crítica a las 73 h', () => {
    expect(m.evaluarRetencion([mov(47)], AHORA, 48, 72)).toEqual([]);
    const a49 = m.evaluarRetencion([mov(49)], AHORA, 48, 72);
    expect(a49).toHaveLength(1);
    expect(a49[0]).toMatchObject({ tipo: 'RETENIDO_48H', severidad: 'AVISO', clave_unica: 'RETENIDO_48H:7' });
    const a73 = m.evaluarRetencion([mov(73)], AHORA, 48, 72);
    expect(a73).toHaveLength(1);
    expect(a73[0]).toMatchObject({ tipo: 'RETENIDO_72H', severidad: 'CRITICA', clave_unica: 'RETENIDO_72H:7' });
  });

  it('taller: a los 15 días hay dos recordatorios (7 y 14) y la alerta de límite', () => {
    expect(m.evaluarTaller([orden(6) as any], AHORA, 7, 15)).toEqual([]);
    const a15 = m.evaluarTaller([orden(15) as any], AHORA, 7, 15);
    expect(a15.map((a) => a.clave_unica)).toEqual([
      'TALLER_RECORDATORIO_7D:21:1',
      'TALLER_RECORDATORIO_7D:21:2',
      'TALLER_LIMITE:21',
    ]);
    expect(a15[2].severidad).toBe('CRITICA');
  });

  it('taller: sin derivar se cuenta desde el reporte', () => {
    const a = m.evaluarTaller([orden(0, { fecha_envio: null, fecha_reporte: hace(8 * D) }) as any], AHORA, 7, 15);
    expect(a.map((x) => x.clave_unica)).toEqual(['TALLER_RECORDATORIO_7D:21:1']);
  });

  it('serie inconsistente: solo órdenes marcadas', () => {
    expect(m.evaluarSerie([orden(1) as any])).toEqual([]);
    const s = m.evaluarSerie([orden(1, { inconsistencia_serie: 1, serie_intento_fallido: 'XX-9' }) as any]);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ tipo: 'SERIE_INCONSISTENTE', severidad: 'CRITICA', clave_unica: 'SERIE_INCONSISTENTE:21' });
    expect(s[0].mensaje).toContain('XX-9');
  });
});
