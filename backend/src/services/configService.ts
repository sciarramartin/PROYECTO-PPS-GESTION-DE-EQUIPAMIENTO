import { ConfigRepository, ConfigRow } from '../repositories/configRepository';

/** Valores por defecto si la clave no existe en `configuracion_sistema`. */
export const CONFIG_DEFAULTS = {
  LT8_MINUTOS: 15,
} as const;

export type PublicConfig = Record<string, string | number>;

function parseValue(row: ConfigRow): string | number {
  if (row.tipo === 'ENTERO') {
    const n = Number(row.valor);
    return Number.isFinite(n) ? n : row.valor;
  }
  return row.valor;
}

export class ConfigService {
  private repository = new ConfigRepository();

  getNumber(clave: keyof typeof CONFIG_DEFAULTS): number {
    const row = this.repository.findByKey(clave);
    const n = row ? Number(row.valor) : NaN;
    return Number.isFinite(n) && n > 0 ? n : CONFIG_DEFAULTS[clave];
  }

  /** Minutos de contacto del producto LT8 (MNT-22). */
  getLt8Minutes(): number {
    return this.getNumber('LT8_MINUTOS');
  }

  /** Texto corto del protocolo, p. ej. "LT8 (15 min)". */
  getLt8Label(): string {
    return `LT8 (${this.getLt8Minutes()} min)`;
  }

  /** Parámetros que el frontend puede leer sin iniciar sesión. */
  getPublicConfig(): PublicConfig {
    const result: PublicConfig = { ...CONFIG_DEFAULTS };
    for (const row of this.repository.findPublic()) {
      result[row.clave] = parseValue(row);
    }
    return result;
  }
}
