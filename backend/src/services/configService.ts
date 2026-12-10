import { ConfigRepository, ConfigRow } from '../repositories/configRepository';
import { AuditRepository } from '../repositories/auditRepository';
import { db } from '../config/database';
import { AuthUser } from '../models/types';
import { BadRequestError, NotFoundError } from '../errors/AppError';
import { nowDbTimestamp } from '../utils/turno';

/**
 * MNT-27 (#53): parámetros del sistema editables desde el Backoffice.
 * Cada clave tiene tipo, rango y valor por defecto. Los valores se leen de
 * `configuracion_sistema` y se cachean en memoria; un cambio invalida la caché,
 * así que se refleja sin reiniciar el backend.
 */
type ConfigDef =
  | { tipo: 'ENTERO'; defecto: number; min: number; max: number; grupo: string; etiqueta: string; unidad: string }
  | { tipo: 'HORA'; defecto: string; grupo: string; etiqueta: string };

export const CONFIG_DEFS = {
  LT8_MINUTOS: { tipo: 'ENTERO', defecto: 15, min: 1, max: 120, grupo: 'Bioseguridad', etiqueta: 'Tiempo de contacto del LT8', unidad: 'minutos' },
  TALLER_RECORDATORIO_DIAS: { tipo: 'ENTERO', defecto: 7, min: 1, max: 60, grupo: 'Taller', etiqueta: 'Recordatorio de reclamo al taller', unidad: 'días' },
  TALLER_LIMITE_DIAS: { tipo: 'ENTERO', defecto: 15, min: 1, max: 365, grupo: 'Taller', etiqueta: 'Límite de permanencia en taller', unidad: 'días' },
  TALLER_REINCIDENCIA_INGRESOS: { tipo: 'ENTERO', defecto: 3, min: 2, max: 20, grupo: 'Taller', etiqueta: 'Reincidencia: ingresos a taller en 12 meses', unidad: 'ingresos' },
  RETENCION_AVISO_HORAS: { tipo: 'ENTERO', defecto: 48, min: 1, max: 720, grupo: 'Retención en sala', etiqueta: 'Aviso de retención', unidad: 'horas' },
  RETENCION_CRITICA_HORAS: { tipo: 'ENTERO', defecto: 72, min: 1, max: 720, grupo: 'Retención en sala', etiqueta: 'Retención crítica', unidad: 'horas' },
  SERVICE_AVISO_DIAS: { tipo: 'ENTERO', defecto: 30, min: 1, max: 365, grupo: 'Service', etiqueta: 'Aviso de próximo service', unidad: 'días' },
  TURNO_DIURNO_DESDE: { tipo: 'HORA', defecto: '07:00', grupo: 'Turnos', etiqueta: 'Inicio del turno diurno (L-V)' },
  TURNO_DIURNO_HASTA: { tipo: 'HORA', defecto: '19:00', grupo: 'Turnos', etiqueta: 'Fin del turno diurno (L-V)' },
} satisfies Record<string, ConfigDef>;

export type ConfigKey = keyof typeof CONFIG_DEFS;
type IntKey = { [K in ConfigKey]: (typeof CONFIG_DEFS)[K]['tipo'] extends 'ENTERO' ? K : never }[ConfigKey];

/** Compatibilidad con MNT-22: valores por defecto expuestos al frontend. */
export const CONFIG_DEFAULTS = Object.fromEntries(
  Object.entries(CONFIG_DEFS).map(([k, d]) => [k, d.defecto])
) as Record<ConfigKey, string | number>;

export type PublicConfig = Record<string, string | number>;

export interface ConfigItem {
  clave: ConfigKey;
  valor: string | number;
  tipo: 'ENTERO' | 'HORA';
  grupo: string;
  etiqueta: string;
  unidad?: string;
  min?: number;
  max?: number;
  descripcion: string | null;
  actualizado_por: number | null;
  nombre_actualizado_por: string | null;
  actualizado_el: string | null;
}

const HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

let cache: Map<string, ConfigRow> | null = null;

export function invalidateConfigCache(): void {
  cache = null;
}

function isKey(clave: string): clave is ConfigKey {
  return Object.prototype.hasOwnProperty.call(CONFIG_DEFS, clave);
}

function parseStored(clave: ConfigKey, raw: string | undefined): string | number {
  const def = CONFIG_DEFS[clave] as ConfigDef;
  if (raw === undefined) return def.defecto;
  if (def.tipo === 'ENTERO') {
    const n = Number(raw);
    return Number.isInteger(n) && n >= def.min && n <= def.max ? n : def.defecto;
  }
  return HORA_RE.test(raw) ? raw : def.defecto;
}

export class ConfigService {
  private repository = new ConfigRepository();
  private auditRepo = new AuditRepository();

  private rows(): Map<string, ConfigRow> {
    if (!cache) {
      cache = new Map(this.repository.findAll().map((r) => [r.clave, r]));
    }
    return cache;
  }

  get(clave: ConfigKey): string | number {
    return parseStored(clave, this.rows().get(clave)?.valor);
  }

  getNumber(clave: IntKey): number {
    return Number(this.get(clave));
  }

  /** Minutos de contacto del producto LT8 (MNT-22). */
  getLt8Minutes(): number {
    return this.getNumber('LT8_MINUTOS');
  }

  /** Texto corto del protocolo, p. ej. "LT8 (15 min)". */
  getLt8Label(): string {
    return `LT8 (${this.getLt8Minutes()} min)`;
  }

  /** Límites del turno diurno en minutos desde las 00:00 (MNT-03). */
  getDayShiftMinutes(): { desde: number; hasta: number } {
    const toMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    return {
      desde: toMin(String(this.get('TURNO_DIURNO_DESDE'))),
      hasta: toMin(String(this.get('TURNO_DIURNO_HASTA'))),
    };
  }

  /** Parámetros que el frontend puede leer sin iniciar sesión. */
  getPublicConfig(): PublicConfig {
    const result: PublicConfig = {};
    const rows = this.rows();
    for (const clave of Object.keys(CONFIG_DEFS) as ConfigKey[]) {
      const row = rows.get(clave);
      if (row && row.publico !== 1) continue;
      result[clave] = this.get(clave);
    }
    return result;
  }

  /** Listado completo para el Backoffice (ADMIN). */
  getAll(): ConfigItem[] {
    const rows = this.repository.findAllWithUser();
    const byKey = new Map(rows.map((r) => [r.clave, r]));
    return (Object.keys(CONFIG_DEFS) as ConfigKey[]).map((clave) => {
      const def = CONFIG_DEFS[clave] as ConfigDef;
      const row = byKey.get(clave);
      return {
        clave,
        valor: this.get(clave),
        tipo: def.tipo,
        grupo: def.grupo,
        etiqueta: def.etiqueta,
        ...(def.tipo === 'ENTERO' ? { unidad: def.unidad, min: def.min, max: def.max } : {}),
        descripcion: row?.descripcion ?? null,
        actualizado_por: row?.actualizado_por ?? null,
        nombre_actualizado_por: row?.nombre_actualizado_por ?? null,
        actualizado_el: row?.actualizado_el ?? null,
      };
    });
  }

  update(clave: string, rawValue: unknown, actor?: AuthUser, correlationId?: string): ConfigItem {
    if (!isKey(clave)) {
      throw NotFoundError(`El parámetro "${clave}" no existe.`);
    }
    const def = CONFIG_DEFS[clave] as ConfigDef;
    let valor: string;
    if (def.tipo === 'ENTERO') {
      const n = typeof rawValue === 'number' ? rawValue : Number(String(rawValue ?? '').trim());
      if (!Number.isInteger(n) || String(rawValue ?? '').trim() === '') {
        throw BadRequestError(`${def.etiqueta}: el valor debe ser un número entero.`);
      }
      if (n < def.min || n > def.max) {
        throw BadRequestError(`${def.etiqueta}: el valor debe estar entre ${def.min} y ${def.max} ${def.unidad}.`);
      }
      valor = String(n);
    } else {
      const h = String(rawValue ?? '').trim();
      if (!HORA_RE.test(h)) {
        throw BadRequestError(`${def.etiqueta}: usá el formato HH:MM (por ejemplo 07:00).`);
      }
      valor = h;
    }

    // Reglas entre parámetros relacionados
    const next = (k: ConfigKey) => (k === clave ? (def.tipo === 'ENTERO' ? Number(valor) : valor) : this.get(k));
    if (Number(next('RETENCION_AVISO_HORAS')) >= Number(next('RETENCION_CRITICA_HORAS'))) {
      throw BadRequestError('El aviso de retención debe ser menor que la retención crítica.');
    }
    if (Number(next('TALLER_RECORDATORIO_DIAS')) > Number(next('TALLER_LIMITE_DIAS'))) {
      throw BadRequestError('El recordatorio de taller no puede ser mayor que el límite de permanencia.');
    }
    if (String(next('TURNO_DIURNO_DESDE')) >= String(next('TURNO_DIURNO_HASTA'))) {
      throw BadRequestError('El inicio del turno diurno debe ser anterior a su fin.');
    }

    const anterior = this.get(clave);
    db.transaction(() => {
      this.repository.upsert(clave, valor, def.tipo === 'ENTERO' ? 'ENTERO' : 'TEXTO', actor?.id_usuarios ?? null, nowDbTimestamp());
      this.auditRepo.log({
        entidad: 'configuracion_sistema',
        entidad_id: null,
        accion: 'UPDATE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: { clave, valor: anterior },
        datos_nuevos: { clave, valor: def.tipo === 'ENTERO' ? Number(valor) : valor },
        motivo: `Cambio de parámetro ${clave}`,
        correlation_id: correlationId,
      });
    });
    invalidateConfigCache();
    return this.getAll().find((i) => i.clave === clave)!;
  }
}
