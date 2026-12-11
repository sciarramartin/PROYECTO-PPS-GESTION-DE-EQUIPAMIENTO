import { db } from '../config/database';
import { logger } from '../config/logger';
import {
  ActiveOrderRow,
  AlertRepository,
  AlertRow,
  AlertSeverity,
  NewAlert,
  OpenMovementRow,
  ServiceDueRow,
} from '../repositories/alertRepository';
import { diasEntre, fechaClinica } from '../utils/fechas';
import { AuthUser, UserRole } from '../models/types';
import { NotFoundError, UnauthorizedError } from '../errors/AppError';
import { nowDbTimestamp, parseDbTimestamp } from '../utils/tiempo';
import { ConfigService } from './configService';

/** Tipos que el evaluador calcula hoy (el resto queda reservado para otras issues). */
export const EVALUATED_ALERT_TYPES = [
  'RETENIDO_48H',
  'RETENIDO_72H',
  'TALLER_RECORDATORIO_7D',
  'TALLER_LIMITE',
  'SERIE_INCONSISTENTE',
  'SERVICE_PROXIMO',
] as const;

/** Destinatarios (MNT-10, regla 3): ADMIN recibe todas; Supervisor General, retención y serie. */
const VISIBLES: Record<UserRole, readonly string[]> = {
  ADMIN: EVALUATED_ALERT_TYPES,
  SUPERVISOR_GENERAL: ['RETENIDO_48H', 'RETENIDO_72H', 'SERIE_INCONSISTENTE'],
  SUPERVISOR_AREA: [],
  TECNICO: [],
};

const TITULOS: Record<string, string> = {
  RETENIDO_48H: 'Equipo retenido en sala',
  RETENIDO_72H: 'Retención crítica en sala',
  TALLER_RECORDATORIO_7D: 'Recordatorio: equipo en taller',
  TALLER_LIMITE: 'Taller: límite de días superado',
  SERIE_INCONSISTENTE: 'Serie inconsistente en reingreso',
  SERVICE_PROXIMO: 'Service programado próximo',
};

export type AlertAction = 'REINGRESO' | 'TALLER' | 'INVENTARIO';

export interface AlertDTO {
  id_alerta: number;
  tipo: string;
  titulo: string;
  severidad: AlertSeverity;
  mensaje: string;
  id_equipo: number | null;
  id_mantenimiento: number | null;
  id_movimiento: number | null;
  numero_serie: string | null;
  numero_sticker: string | null;
  nombre_articulo: string | null;
  creada_el: string;
  resuelta_el: string | null;
  leida: boolean;
  accion: AlertAction;
}

const HORA = 3600000;
const DIA = 86400000;

const nombreEquipo = (r: { numero_sticker: string | null; numero_serie: string; nombre_articulo: string }) =>
  `${r.nombre_articulo} ${r.numero_sticker ? (/^\d+$/.test(r.numero_sticker) ? `#${r.numero_sticker.padStart(2, '0')}` : r.numero_sticker) : r.numero_serie}`;

/** Retención en sala: aviso desde \`avisoHoras\` y crítica desde \`criticaHoras\` (una sola abierta por traslado). */
export function evaluarRetencion(movs: OpenMovementRow[], ahora: Date, avisoHoras: number, criticaHoras: number): NewAlert[] {
  const out: NewAlert[] = [];
  for (const m of movs) {
    if (!m.fecha_salida) continue;
    const horas = (ahora.getTime() - parseDbTimestamp(m.fecha_salida).getTime()) / HORA;
    const base = {
      id_equipo: Number(m.id_equipo),
      id_mantenimiento: null,
      id_movimiento: Number(m.id_movimiento),
    };
    const lugar = m.nombre_ubicacion_destino ?? 'sala';
    if (horas >= criticaHoras) {
      out.push({
        ...base,
        tipo: 'RETENIDO_72H',
        severidad: 'CRITICA',
        mensaje: `${nombreEquipo(m)} lleva ${Math.floor(horas)} h en ${lugar}: superó las ${criticaHoras} h. Coordiná el retiro y el reingreso con LT8.`,
        clave_unica: `RETENIDO_72H:${m.id_movimiento}`,
      });
    } else if (horas >= avisoHoras) {
      out.push({
        ...base,
        tipo: 'RETENIDO_48H',
        severidad: 'AVISO',
        mensaje: `${nombreEquipo(m)} lleva ${Math.floor(horas)} h en ${lugar} (aviso desde ${avisoHoras} h).`,
        clave_unica: `RETENIDO_48H:${m.id_movimiento}`,
      });
    }
  }
  return out;
}

/** Taller: un recordatorio cada \`recordatorioDias\` (7, 14, 21...) y una alerta al llegar al límite. */
export function evaluarTaller(ordenes: ActiveOrderRow[], ahora: Date, recordatorioDias: number, limiteDias: number): NewAlert[] {
  const out: NewAlert[] = [];
  for (const o of ordenes) {
    const desde = o.fecha_envio || o.fecha_reporte;
    if (!desde) continue;
    const dias = Math.max(0, Math.floor((ahora.getTime() - parseDbTimestamp(desde).getTime()) / DIA));
    const base = { id_equipo: Number(o.id_equipo), id_mantenimiento: Number(o.id_mantenimiento), id_movimiento: null };
    const n = recordatorioDias > 0 ? Math.floor(dias / recordatorioDias) : 0;
    for (let i = 1; i <= n; i++) {
      out.push({
        ...base,
        tipo: 'TALLER_RECORDATORIO_7D',
        severidad: 'AVISO',
        mensaje: `Recordatorio ${i}: ${nombreEquipo(o)} lleva ${i * recordatorioDias} días en taller (orden #${o.id_mantenimiento}). Reclamá al taller o al proveedor.`,
        clave_unica: `TALLER_RECORDATORIO_7D:${o.id_mantenimiento}:${i}`,
      });
    }
    if (dias >= limiteDias) {
      out.push({
        ...base,
        tipo: 'TALLER_LIMITE',
        severidad: 'CRITICA',
        mensaje: `${nombreEquipo(o)} superó el límite de ${limiteDias} días en taller (orden #${o.id_mantenimiento}, ${dias} días).`,
        clave_unica: `TALLER_LIMITE:${o.id_mantenimiento}`,
      });
    }
  }
  return out;
}

/** Serie inconsistente: mientras la orden siga activa con el intento marcado. */
export function evaluarSerie(ordenes: ActiveOrderRow[]): NewAlert[] {
  return ordenes
    .filter((o) => Number(o.inconsistencia_serie) === 1)
    .map((o) => ({
      tipo: 'SERIE_INCONSISTENTE',
      severidad: 'CRITICA' as AlertSeverity,
      id_equipo: Number(o.id_equipo),
      id_mantenimiento: Number(o.id_mantenimiento),
      id_movimiento: null,
      mensaje: `Se intentó recibir del taller la orden #${o.id_mantenimiento} con la serie ${o.serie_intento_fallido ?? '(sin dato)'}, distinta de la de ${nombreEquipo(o)}. Verificá que sea el mismo equipo.`,
      clave_unica: `SERIE_INCONSISTENTE:${o.id_mantenimiento}`,
    }));
}

/**
 * MNT-11 (#37): aviso `avisoDias` antes del próximo service; vencido pasa a
 * crítica (otra clave: el aviso se resuelve solo).
 */
export function evaluarServiceProximo(equipos: ServiceDueRow[], hoy: string, avisoDias: number): NewAlert[] {
  const out: NewAlert[] = [];
  for (const e of equipos) {
    const fecha = String(e.proximo_service_fecha).slice(0, 10);
    const dias = diasEntre(hoy, fecha);
    if (dias > avisoDias) continue;
    const vencido = dias < 0;
    out.push({
      tipo: 'SERVICE_PROXIMO',
      severidad: vencido ? 'CRITICA' : 'AVISO',
      id_equipo: Number(e.id_equipo),
      id_mantenimiento: null,
      id_movimiento: null,
      mensaje: vencido
        ? `El service de ${nombreEquipo(e)} venció el ${fecha} (hace ${-dias} días).`
        : `El service de ${nombreEquipo(e)} vence el ${fecha} (en ${dias} días).`,
      clave_unica: `SERVICE_PROXIMO:${e.id_equipo}:${fecha}${vencido ? ':VENCIDO' : ''}`,
    });
  }
  return out;
}

/**
 * MNT-10 (#36): alertas operativas calculadas con datos reales. El evaluador
 * crea las que faltan (sin duplicar por clave única) y resuelve solas las que
 * perdieron su causa. Corre al consultar, después de cada movimiento u orden y
 * cada hora desde el servidor.
 */
export class AlertService {
  private repo = new AlertRepository();
  private config = new ConfigService();

  evaluar(ahora = new Date()): { creadas: number; resueltas: number } {
    const movs = this.repo.openMovements();
    const ordenes = this.repo.activeOrders();
    const avisoService = this.config.getOptionalNumber('SERVICE_AVISO_DIAS');
    const deseadas = [
      ...evaluarRetencion(movs, ahora, this.config.getNumber('RETENCION_AVISO_HORAS'), this.config.getNumber('RETENCION_CRITICA_HORAS')),
      ...evaluarTaller(ordenes, ahora, this.config.getNumber('TALLER_RECORDATORIO_DIAS'), this.config.getNumber('TALLER_LIMITE_DIAS')),
      ...evaluarSerie(ordenes),
      // Sin intervalo configurado no hay aviso de service (no existe un valor por defecto).
      ...(avisoService !== null ? evaluarServiceProximo(this.repo.servicesDue(), fechaClinica(ahora), avisoService) : []),
    ];
    const claves = new Set(deseadas.map((d) => d.clave_unica));
    const marca = nowDbTimestamp(ahora);
    return db.transaction(() => {
      let creadas = 0;
      let resueltas = 0;
      for (const d of deseadas) {
        if (this.repo.existsKey(d.clave_unica)) continue; // una alerta resuelta no se reabre
        this.repo.insert(d, marca);
        creadas++;
      }
      for (const abierta of this.repo.openByTypes(EVALUATED_ALERT_TYPES)) {
        if (!claves.has(abierta.clave_unica)) {
          this.repo.resolve(abierta.id_alerta, marca);
          resueltas++;
        }
      }
      return { creadas, resueltas };
    });
  }

  /** Evalúa sin propagar errores (lo usan las rutas de escritura y el temporizador). */
  evaluarSeguro(ahora = new Date()): void {
    try {
      this.evaluar(ahora);
    } catch (error) {
      logger.warn({ err: error }, '[Alertas] No se pudo evaluar las alertas operativas.');
    }
  }

  visibleTypes(rol: UserRole): readonly string[] {
    return VISIBLES[rol] ?? [];
  }

  private toDTO(r: AlertRow): AlertDTO {
    const accion: AlertAction = r.tipo.startsWith('RETENIDO') ? 'REINGRESO' : r.id_mantenimiento ? 'TALLER' : 'INVENTARIO';
    return {
      id_alerta: r.id_alerta,
      tipo: r.tipo,
      titulo: TITULOS[r.tipo] ?? r.tipo,
      severidad: r.severidad,
      mensaje: r.mensaje,
      id_equipo: r.id_equipo,
      id_mantenimiento: r.id_mantenimiento,
      id_movimiento: r.id_movimiento,
      numero_serie: r.numero_serie,
      numero_sticker: r.numero_sticker,
      nombre_articulo: r.nombre_articulo,
      creada_el: r.creada_el,
      resuelta_el: r.resuelta_el,
      leida: !!r.leida_el,
      accion,
    };
  }

  list(
    actor: AuthUser | undefined,
    opts: { soloNoLeidas?: boolean; incluirResueltas?: boolean; limit?: number; offset?: number } = {}
  ): { data: AlertDTO[]; no_leidas: number } {
    if (!actor) throw UnauthorizedError('Debe iniciar sesión para ver las alertas.');
    this.evaluarSeguro();
    const tipos = this.visibleTypes(actor.rol);
    const data = this.repo.listForUser(actor.id_usuarios, tipos, opts).map((r) => this.toDTO(r));
    const noLeidas = this.repo.listForUser(actor.id_usuarios, tipos, { soloNoLeidas: true, limit: 1000 }).length;
    return { data, no_leidas: noLeidas };
  }

  markRead(idAlerta: number, actor: AuthUser | undefined): void {
    if (!actor) throw UnauthorizedError('Debe iniciar sesión para marcar alertas.');
    const alerta = this.repo.findById(idAlerta);
    if (!alerta || !this.visibleTypes(actor.rol).includes(alerta.tipo)) {
      throw NotFoundError(`Alerta ${idAlerta} no encontrada.`);
    }
    this.repo.markRead(idAlerta, actor.id_usuarios, nowDbTimestamp());
  }

  markAllRead(actor: AuthUser | undefined): number {
    if (!actor) throw UnauthorizedError('Debe iniciar sesión para marcar alertas.');
    const pendientes = this.repo.listForUser(actor.id_usuarios, this.visibleTypes(actor.rol), { soloNoLeidas: true, limit: 1000 });
    const ahora = nowDbTimestamp();
    db.transaction(() => {
      for (const a of pendientes) this.repo.markRead(a.id_alerta, actor.id_usuarios, ahora);
    });
    return pendientes.length;
  }
}
