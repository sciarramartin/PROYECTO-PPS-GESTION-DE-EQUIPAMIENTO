import { beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = process.env.DB_PATH || ':memory:';

let calcularSemaforo: (dias: number, recordatorio: number, limite: number) => string;
let recordatoriosGenerados: (dias: number, recordatorio: number) => number;

beforeAll(async () => {
  ({ calcularSemaforo, recordatoriosGenerados } = await import('../src/services/maintenanceService'));
});

describe('MNT-08: semáforo de permanencia en taller', () => {
  it('con los umbrales por defecto (7 y 15): 6 verde, 7 a 14 ámbar, 15 o más rojo', () => {
    expect(calcularSemaforo(0, 7, 15)).toBe('VERDE');
    expect(calcularSemaforo(6, 7, 15)).toBe('VERDE');
    expect(calcularSemaforo(7, 7, 15)).toBe('AMBAR');
    expect(calcularSemaforo(14, 7, 15)).toBe('AMBAR');
    expect(calcularSemaforo(15, 7, 15)).toBe('ROJO');
    expect(calcularSemaforo(40, 7, 15)).toBe('ROJO');
  });

  it('respeta umbrales configurados distintos', () => {
    expect(calcularSemaforo(4, 5, 10)).toBe('VERDE');
    expect(calcularSemaforo(5, 5, 10)).toBe('AMBAR');
    expect(calcularSemaforo(10, 5, 10)).toBe('ROJO');
  });

  it('genera un recordatorio cada 7 días: a los 14 días ya van dos', () => {
    expect(recordatoriosGenerados(6, 7)).toBe(0);
    expect(recordatoriosGenerados(7, 7)).toBe(1);
    expect(recordatoriosGenerados(13, 7)).toBe(1);
    expect(recordatoriosGenerados(14, 7)).toBe(2);
    expect(recordatoriosGenerados(21, 7)).toBe(3);
  });
});
