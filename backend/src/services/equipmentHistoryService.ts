import { db } from '../config/database';
import { EquipmentHistoryRepository } from '../repositories/equipmentHistoryRepository';
import { BadRequestError, NotFoundError } from '../errors/AppError';
import { calcularTurno, nowDbTimestamp, parseDbTimestamp, Turno } from '../utils/turno';
import { ConfigService } from './configService';

export type HistoryCategory = 'TRASLADO' | 'MANTENIMIENTO' | 'FICHA';
export type HistoryType =
  | 'PRESTAMO'
  | 'DEVOLUCION'
  | 'FALLA'
  | 'DERIVACION'
  | 'RECLAMO'
  | 'RECEPCION'
  | 'ANULACION'
  | 'ALTA'
  | 'CAMBIO_FICHA'
  | 'BAJA'
  | 'REACTIVACION';

const CATEGORIA: Record<HistoryType, HistoryCategory> = {
  PRESTAMO: 'TRASLADO',
  DEVOLUCION: 'TRASLADO',
  FALLA: 'MANTENIMIENTO',
  DERIVACION: 'MANTENIMIENTO',
  RECLAMO: 'MANTENIMIENTO',
  RECEPCION: 'MANTENIMIENTO',
  ANULACION: 'MANTENIMIENTO',
  ALTA: 'FICHA',
  CAMBIO_FICHA: 'FICHA',
  BAJA: 'FICHA',
  REACTIVACION: 'FICHA',
};

/** Cumplimiento del protocolo LT8 en una devolución. */
export type Lt8Status = 'CUMPLIDO' | 'NO_CUMPLIDO' | 'NO_APLICA';

export interface HistoryEvent {
  tipo: HistoryType;
  categoria: HistoryCategory;
  fecha: string;
  usuario: string | null;
  turno: Turno | null;
  origen: string | null;
  destino: string | null;
  detalle: string;
  /** Solo en devoluciones. */
  lt8?: Lt8Status;
  id_movimiento?: number;
  id_mantenimiento?: number;
}

export interface Reincidencia {
  ingresos_12m: number;
  umbral: number;
  reincidente: boolean;
}

export interface HistoryResult {
  data: HistoryEvent[];
  total: number;
  limit: number;
  offset: number;
  orden: 'asc' | 'desc';
  reincidencia: Reincidencia;
}

const CAMPOS_FICHA: Record<string, string> = {
  articulo_id: 'modelo',
  numero_serie: 'N° de serie',
  numero_sticker: 'sticker',
  codigo_qr: 'código QR',
  deposito_propietario_id: 'servicio propietario',
  habilitado_ministerio: 'habilitación ministerial',
  es_propio: 'propiedad',
  propietario_tercero: 'propietario tercero',
  cuit_tercero: 'CUIT del tercero',
};

const RESULTADO_TEXTO: Record<string, string> = { REPARADO: 'reparado', IRREPARABLE: 'irreparable' };

function parseJson(value: string | null): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const v = JSON.parse(value);
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Campos de la ficha que cambiaron entre dos fotos de la auditoría. */
export function camposModificados(antes: string | null, despues: string | null): string[] {
  const a = parseJson(antes);
  const d = parseJson(despues);
  if (!a || !d) return [];
  const norm = (v: unknown) => (v === null || v === undefined || v === '' ? null : typeof v === 'boolean' ? Number(v) : String(v));
  return Object.keys(CAMPOS_FICHA).filter((k) => k in d && norm(a[k]) !== norm(d[k])).map((k) => CAMPOS_FICHA[k]);
}

/**
 * MNT-09 (#35): línea de tiempo por equipo. Une traslados, órdenes de
 * mantenimiento y cambios de ficha (auditoría) en el servicio, ordena por
 * fecha y pagina. Es de solo lectura.
 */
export class EquipmentHistoryService {
  private repo = new EquipmentHistoryRepository();
  private config = new ConfigService();

  /** Ingresos a taller en los últimos 12 meses por equipo y umbral de reincidencia. */
  reincidencias(ahora = new Date()): { umbral: number; porEquipo: Map<number, number> } {
    const desde = new Date(ahora);
    desde.setFullYear(desde.getFullYear() - 1);
    const filas = this.repo.workshopEntriesSince(nowDbTimestamp(desde));
    return {
      umbral: this.config.getNumber('TALLER_REINCIDENCIA_INGRESOS'),
      porEquipo: new Map(filas.map((f) => [f.id_equipo, f.n])),
    };
  }

  reincidenciaDe(idEquipo: number, cache?: { umbral: number; porEquipo: Map<number, number> }): Reincidencia {
    const r = cache ?? this.reincidencias();
    const n = r.porEquipo.get(idEquipo) ?? 0;
    return { ingresos_12m: n, umbral: r.umbral, reincidente: n >= r.umbral };
  }

  getHistory(
    idEquipo: number,
    opts: { categoria?: string; limit?: number; offset?: number; orden?: string } = {}
  ): HistoryResult {
    const eq = db.queryOne<{ id_equipo: number }>('SELECT id_equipo FROM equipos_biomedicos WHERE id_equipo = ?', [idEquipo]);
    if (!eq) throw NotFoundError(`Equipo con ID ${idEquipo} no encontrado.`);

    const categorias = opts.categoria
      ? opts.categoria.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean)
      : undefined;
    const validas: HistoryCategory[] = ['TRASLADO', 'MANTENIMIENTO', 'FICHA'];
    if (categorias?.some((c) => !validas.includes(c as HistoryCategory))) {
      throw BadRequestError(`Categoría inválida. Permitidas: ${validas.join(', ')}`);
    }
    const orden = (opts.orden ?? 'asc').toLowerCase();
    if (orden !== 'asc' && orden !== 'desc') throw BadRequestError('Orden inválido. Permitidos: asc, desc.');
    const limit = Math.min(Math.max(Number(opts.limit) || 50, 1), 200);
    const offset = Math.max(Number(opts.offset) || 0, 0);

    const turnoDe = (fecha: string) => calcularTurno(fecha, undefined, this.config.getDayShiftMinutes());
    const eventos: HistoryEvent[] = [];
    const push = (e: Omit<HistoryEvent, 'categoria' | 'turno'>) => {
      eventos.push({ ...e, categoria: CATEGORIA[e.tipo], turno: turnoDe(e.fecha) });
    };

    for (const m of this.repo.movements(idEquipo)) {
      if (m.fecha_salida) {
        push({
          tipo: 'PRESTAMO',
          fecha: m.fecha_salida,
          usuario: m.nombre_usuario_envia,
          origen: m.nombre_ubicacion_origen,
          destino: m.nombre_ubicacion_destino,
          detalle: `Préstamo a ${m.nombre_ubicacion_destino ?? 'sala'}`,
          id_movimiento: Number(m.id_movimiento),
        });
      }
      if (m.fecha_retorno_real) {
        const porFalla = (m.observaciones ?? '').includes('Cierre por falla');
        const lt8: Lt8Status = porFalla ? 'NO_APLICA' : Number(m.desinfeccion_realizada) === 1 ? 'CUMPLIDO' : 'NO_CUMPLIDO';
        push({
          tipo: 'DEVOLUCION',
          fecha: m.fecha_retorno_real,
          usuario: m.nombre_usuario_recibe,
          origen: m.nombre_ubicacion_destino,
          destino: m.nombre_ubicacion_retorno ?? m.nombre_ubicacion_origen,
          detalle: porFalla
            ? 'Devolución por falla: el equipo pasó a mantenimiento (no requiere LT8)'
            : lt8 === 'CUMPLIDO'
              ? 'Devolución con desinfección LT8'
              : 'Devolución sin registro de desinfección LT8',
          lt8,
          id_movimiento: Number(m.id_movimiento),
        });
      }
    }

    for (const o of this.repo.maintenance(idEquipo)) {
      const id = Number(o.id_mantenimiento);
      push({
        tipo: 'FALLA',
        fecha: o.fecha_reporte,
        usuario: o.nombre_usuario_reporta,
        origen: o.nombre_ubicacion_origen,
        destino: null,
        detalle: `Orden #${id}: ${o.falla_declarada}${o.criticidad === 'CRITICA' ? ' (falla crítica)' : ''}`,
        id_mantenimiento: id,
      });
      if (o.fecha_envio) {
        const taller = o.tipo_taller === 'EXTERNO' ? `service externo ${o.proveedor_externo ?? ''}`.trim() : 'taller interno';
        const datos = [o.numero_remito_externo ? `remito ${o.numero_remito_externo}` : null, o.numero_acta_papel ? `folio ${o.numero_acta_papel}` : null]
          .filter(Boolean)
          .join(', ');
        push({
          tipo: 'DERIVACION',
          fecha: o.fecha_envio,
          usuario: o.nombre_usuario_entrego,
          origen: o.nombre_ubicacion_origen,
          destino: o.tipo_taller ? taller : 'taller',
          detalle: `Orden #${id}: entregado a ${o.tipo_taller ? taller : 'taller'}${datos ? ` (${datos})` : ''}`,
          id_mantenimiento: id,
        });
      }
      if (o.fecha_reclamo) {
        push({
          tipo: 'RECLAMO',
          fecha: o.fecha_reclamo,
          usuario: null,
          origen: null,
          destino: null,
          detalle: `Orden #${id}: reclamo${o.nota_reclamo ? ` — ${o.nota_reclamo}` : ''}`,
          id_mantenimiento: id,
        });
      }
      if (o.fecha_cierre && o.estado_orden === 'CERRADA') {
        push({
          tipo: 'RECEPCION',
          fecha: o.fecha_cierre,
          usuario: o.nombre_usuario_recibio,
          origen: o.tipo_taller === 'EXTERNO' ? o.proveedor_externo : 'taller',
          destino: null,
          detalle: `Orden #${id}: recibido del taller, ${RESULTADO_TEXTO[o.resultado ?? ''] ?? 'cerrada'}${
            Number(o.inconsistencia_serie) === 1 ? ' (hubo un intento con otra serie)' : ''
          }${o.motivo_excepcion_serie ? ` — excepción de serie: ${o.motivo_excepcion_serie}` : ''}`,
          id_mantenimiento: id,
        });
      }
      if (o.fecha_cierre && o.estado_orden === 'ANULADA') {
        push({
          tipo: 'ANULACION',
          fecha: o.fecha_cierre,
          usuario: null,
          origen: null,
          destino: null,
          detalle: `Orden #${id} anulada${o.observaciones ? `: ${o.observaciones}` : ''}`,
          id_mantenimiento: id,
        });
      }
    }

    for (const a of this.repo.equipmentAudit(idEquipo)) {
      if (!a.creado_el) continue;
      if (a.accion === 'INSERT') {
        push({ tipo: 'ALTA', fecha: a.creado_el, usuario: a.usuario_nombre, origen: null, destino: null, detalle: a.motivo || 'Alta del equipo' });
      } else if (a.accion === 'UPDATE') {
        const campos = camposModificados(a.datos_anteriores, a.datos_nuevos);
        push({
          tipo: 'CAMBIO_FICHA',
          fecha: a.creado_el,
          usuario: a.usuario_nombre,
          origen: null,
          destino: null,
          detalle: campos.length ? `Cambio de ficha: ${campos.join(', ')}` : a.motivo || 'Edición de la ficha',
        });
      } else if (a.accion === 'SOFT_DELETE') {
        push({ tipo: 'BAJA', fecha: a.creado_el, usuario: a.usuario_nombre, origen: null, destino: null, detalle: `Baja patrimonial: ${a.motivo ?? ''}`.trim() });
      } else if (a.accion === 'RESTORE') {
        push({ tipo: 'REACTIVACION', fecha: a.creado_el, usuario: a.usuario_nombre, origen: null, destino: null, detalle: a.motivo || 'Reactivación' });
      }
    }

    const filtrados = categorias ? eventos.filter((e) => categorias.includes(e.categoria)) : eventos;
    // Orden cronológico estable: por fecha y, a igual fecha, por el orden en que se generaron.
    const ordenados = filtrados
      .map((e, i) => ({ e, i, t: parseDbTimestamp(e.fecha).getTime() }))
      .sort((x, y) => (orden === 'asc' ? x.t - y.t || x.i - y.i : y.t - x.t || y.i - x.i))
      .map((x) => x.e);

    return {
      data: ordenados.slice(offset, offset + limit),
      total: ordenados.length,
      limit,
      offset,
      orden: orden as 'asc' | 'desc',
      reincidencia: this.reincidenciaDe(idEquipo),
    };
  }
}
