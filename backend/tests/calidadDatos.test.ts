import { beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = process.env.DB_PATH || ':memory:';

let m: typeof import('../src/services/reportService');

beforeAll(async () => {
  m = await import('../src/services/reportService');
});

describe('MNT-14: detección de datos dudosos', () => {
  it('series ficticias o ilegibles', () => {
    for (const s of ['S/N 01', 'S/N 04', 'SN-02', 'Sin serie', 'N/A', '0000', 'XX', 'TEST-123']) {
      expect(m.esSerieFicticia(s)).toBe(true);
    }
    for (const s of ['LX-2024-001', 'NG-TS-2025', 'LF-0982', 'MR-BF-5033']) {
      expect(m.esSerieFicticia(s)).toBe(false);
    }
  });

  it('códigos atípicos o de prueba (R-033333, R-10000)', () => {
    expect(m.esCodigoAtipico('R-033333', 'QR-1')).toBe(true);
    expect(m.esCodigoAtipico('R-10000', 'QR-1')).toBe(true);
    expect(m.esCodigoAtipico('R-01', 'QR-R01')).toBe(false);
    expect(m.esCodigoAtipico('42', 'QR-42')).toBe(false);
    expect(m.esCodigoAtipico('7', 'QR-PRUEBA-7')).toBe(true);
  });

  it('servicio dueño genérico', () => {
    expect(m.esServicioGenerico('Taller / Mantenimiento')).toBe(true);
    expect(m.esServicioGenerico('Sin asignar')).toBe(true);
    expect(m.esServicioGenerico('UTI Adultos')).toBe(false);
    expect(m.esServicioGenerico('Guardia Central y Shockroom')).toBe(false);
  });
});
