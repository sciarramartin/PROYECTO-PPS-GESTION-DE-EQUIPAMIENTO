import { db } from '../config/database';
import { MaintenanceRepository, MaintenanceOrderView, MaintenanceWritable } from '../repositories/maintenanceRepository';
import { AuditRepository } from '../repositories/auditRepository';
import {
  ACTIVE_MAINTENANCE_STATUSES,
  AuthUser,
  CreateFailureReportDTO,
  DeriveToWorkshopDTO,
  MaintenanceResult,
  MaintenanceStatus,
} from '../models/types';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../errors/AppError';
import { nowDbTimestamp, parseDbTimestamp } from '../utils/tiempo';
import { ConfigService } from './configService';
import { EquipmentHistoryService } from './equipmentHistoryService';
import { calcularProximoService, esFechaValida, fechaClinica } from '../utils/fechas';

const STATUSES: MaintenanceStatus[] = ['REPORTADA', 'ABIERTA', 'EN_REPARACION', 'CERRADA', 'ANULADA'];
const RESULTADOS: MaintenanceResult[] = ['REPARADO', 'IRREPARABLE'];
const TIPOS_MANTENIMIENTO = ['PREVENTIVO', 'CORRECTIVO'];
export const FALLA_PREVENTIVO = 'Service preventivo programado';

/**
 * Máquina de estados (MNT-02):
 *   REPORTADA -> ABIERTA -> EN_REPARACION -> CERRADA
 *   ABIERTA -> CERRADA (reingreso directo sin pasar por EN_REPARACION)
 *   REPORTADA | ABIERTA -> ANULADA (error de carga)
 */
const TRANSITIONS: Record<MaintenanceStatus, MaintenanceStatus[]> = {
  REPORTADA: ['ABIERTA', 'ANULADA'],
  ABIERTA: ['EN_REPARACION', 'CERRADA', 'ANULADA'],
  EN_REPARACION: ['CERRADA'],
  CERRADA: [],
  ANULADA: [],
};

/** MNT-08 (#34): semáforo de permanencia en taller. */
export type Semaforo = 'VERDE' | 'AMBAR' | 'ROJO';
const SEMAFOROS: Semaforo[] = ['VERDE', 'AMBAR', 'ROJO'];
const ACTIVAS: MaintenanceStatus[] = ['REPORTADA', 'ABIERTA', 'EN_REPARACION'];

/**
 * Verde por debajo del recordatorio (7 días), ámbar hasta el límite esperado
 * y rojo desde el límite (15 días). Los umbrales salen de la configuración.
 */
export function calcularSemaforo(dias: number, recordatorioDias: number, limiteDias: number): Semaforo {
  if (dias >= limiteDias) return 'ROJO';
  if (dias >= recordatorioDias) return 'AMBAR';
  return 'VERDE';
}

/** Recordatorios ya generados: uno cada `recordatorioDias` (a los 7, 14, 21...). */
export function recordatoriosGenerados(dias: number, recordatorioDias: number): number {
  if (recordatorioDias <= 0) return 0;
  return Math.floor(Math.max(0, dias) / recordatorioDias);
}

export interface MaintenanceOrderDTO extends MaintenanceOrderView {
  /** Días desde la entrega al taller (o desde el reporte si aún no se entregó). */
  dias_en_taller: number;
  /** MNT-08: solo en órdenes activas; null en cerradas o anuladas. */
  semaforo: Semaforo | null;
  recordatorios_generados: number;
  /** Días que faltan para el próximo recordatorio (null si la orden no está activa). */
  proximo_recordatorio_en_dias: number | null;
  /** MNT-09: ingresos a taller del equipo en 12 meses y marca de reincidencia (listado y detalle). */
  ingresos_taller_12m?: number;
  reincidente?: boolean;
  /** MNT-05: services anteriores del mismo equipo (solo en el detalle). */
  services_anteriores?: MaintenanceOrderDTO[];
}

export interface MaintenanceListFilters {
  estado?: string;
  id_equipo?: number;
  serie?: string;
  /** Búsqueda por nombre del taller. */
  taller?: string;
  antiguedad_min?: number;
  /** MNT-08: VERDE, AMBAR o ROJO (separados por coma). */
  semaforo?: string;
  /** MNT-08: servicio dueño del equipo. */
  deposito_id?: number;
  /** MNT-08: solo "antiguedad" (más antiguas primero, por defecto). */
  orden?: string;
  limit?: number;
  offset?: number;
}

interface EquipmentRow {
  id_equipo: number;
  numero_serie: string;
  estado_operativo: string;
  deposito_propietario_id: number;
  ubicacion_actual_id: number;
  codigo_qr: string | null;
  numero_sticker: string | null;
}

function cleanText(value: unknown, max = 255): string | null {
  if (value === undefined || value === null) return null;
  const t = String(value).trim();
  if (!t) return null;
  return t.slice(0, max);
}

function normalizeSerial(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

export class MaintenanceService {
  private repo = new MaintenanceRepository();
  private audit = new AuditRepository();
  private config = new ConfigService();

  // ---------------------------------------------------------------- lectura
  private toDTO(o: MaintenanceOrderView, now = new Date()): MaintenanceOrderDTO {
    const desde = o.fecha_envio || o.fecha_reporte;
    const hasta = o.fecha_devolucion || o.fecha_cierre;
    const fin = hasta ? parseDbTimestamp(hasta) : now;
    const ini = desde ? parseDbTimestamp(desde) : now;
    const dias = Math.max(0, Math.floor((fin.getTime() - ini.getTime()) / 86400000));
    const activa = ACTIVAS.includes(o.estado_orden);
    const recordatorio = this.config.getNumber('TALLER_RECORDATORIO_DIAS');
    const limite = this.config.getNumber('TALLER_LIMITE_DIAS');
    const generados = recordatoriosGenerados(dias, recordatorio);
    return {
      ...o,
      id_mantenimiento: Number(o.id_mantenimiento),
      id_equipo: Number(o.id_equipo),
      deposito_propietario_id: Number(o.deposito_propietario_id),
      inconsistencia_serie: Number(o.inconsistencia_serie) === 1,
      dias_en_taller: dias,
      semaforo: activa ? calcularSemaforo(dias, recordatorio, limite) : null,
      recordatorios_generados: activa ? generados : 0,
      proximo_recordatorio_en_dias: activa ? (generados + 1) * recordatorio - dias : null,
    };
  }

  getById(id: number): MaintenanceOrderDTO {
    const o = this.repo.findById(id);
    if (!o) throw NotFoundError(`Orden de mantenimiento ${id} no encontrada.`);
    const anteriores = this.repo
      .findMany({ id_equipo: o.id_equipo })
      .filter((x) => x.id_mantenimiento !== o.id_mantenimiento && x.estado_orden !== 'ANULADA')
      .sort((a, b) => b.id_mantenimiento - a.id_mantenimiento)
      .map((x) => this.toDTO(x));
    const reinc = new EquipmentHistoryService().reincidenciaDe(o.id_equipo);
    return {
      ...this.toDTO(o),
      ingresos_taller_12m: reinc.ingresos_12m,
      reincidente: reinc.reincidente,
      services_anteriores: anteriores,
    };
  }

  list(filters: MaintenanceListFilters): MaintenanceOrderDTO[] {
    // MNT-08: "activas" equivale a REPORTADA, ABIERTA y EN_REPARACION.
    const estados = filters.estado
      ? filters.estado
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
          .flatMap((s) => (s === 'ACTIVAS' ? ACTIVAS : [s]))
      : undefined;
    const semaforos = filters.semaforo
      ? filters.semaforo.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
      : undefined;
    if (semaforos?.some((s) => !SEMAFOROS.includes(s as Semaforo))) {
      throw BadRequestError(`Semáforo inválido. Permitidos: ${SEMAFOROS.join(', ')}`);
    }
    if (filters.orden && filters.orden.toLowerCase() !== 'antiguedad') {
      throw BadRequestError('Orden inválido. Permitido: antiguedad.');
    }
    if (estados?.some((e) => !STATUSES.includes(e as MaintenanceStatus))) {
      throw BadRequestError(`Estado inválido. Permitidos: ${STATUSES.join(', ')}`);
    }
    const rows = this.repo
      .findMany({
        estados: estados as MaintenanceStatus[] | undefined,
        id_equipo: filters.id_equipo,
        serie: cleanText(filters.serie, 50) ?? undefined,
        taller: cleanText(filters.taller, 100) ?? undefined,
        deposito_id: filters.deposito_id && Number.isFinite(filters.deposito_id) ? filters.deposito_id : undefined,
        limit: filters.limit,
        offset: filters.offset,
      })
      .map((o) => this.toDTO(o));
    const min = filters.antiguedad_min;
    const reinc = new EquipmentHistoryService().reincidencias();
    for (const o of rows) {
      const n = reinc.porEquipo.get(o.id_equipo) ?? 0;
      o.ingresos_taller_12m = n;
      o.reincidente = n >= reinc.umbral;
    }
    const filtered = rows
      .filter((o) => (min !== undefined && Number.isFinite(min) ? o.dias_en_taller >= min : true))
      .filter((o) => (semaforos ? o.semaforo !== null && semaforos.includes(o.semaforo) : true));
    // Más antiguas primero (la antigüedad se calcula en el servicio, no en SQL)
    return filtered.sort((a, b) => b.dias_en_taller - a.dias_en_taller || a.id_mantenimiento - b.id_mantenimiento);
  }

  listByEquipment(idEquipo: number): MaintenanceOrderDTO[] {
    this.getEquipment(idEquipo);
    return this.repo
      .findMany({ id_equipo: idEquipo })
      .map((o) => this.toDTO(o))
      .sort((a, b) => b.id_mantenimiento - a.id_mantenimiento);
  }

  // ---------------------------------------------------------------- helpers
  private requireActor(actor?: AuthUser): AuthUser {
    if (!actor) throw UnauthorizedError('Debe iniciar sesión para operar órdenes de mantenimiento.');
    return actor;
  }

  private getEquipment(idEquipo: number): EquipmentRow {
    const eq = db.queryOne<EquipmentRow>(
      `SELECT id_equipo, numero_serie, estado_operativo, deposito_propietario_id, ubicacion_actual_id, codigo_qr, numero_sticker
       FROM equipos_biomedicos WHERE id_equipo = ?`,
      [idEquipo]
    );
    if (!eq) throw NotFoundError(`Equipo con ID ${idEquipo} no encontrado.`);
    return eq;
  }

  private getOrder(id: number): MaintenanceOrderView {
    const o = this.repo.findById(id);
    if (!o) throw NotFoundError(`Orden de mantenimiento ${id} no encontrada.`);
    return o;
  }

  private assertTransition(o: MaintenanceOrderView, to: MaintenanceStatus): void {
    if (!TRANSITIONS[o.estado_orden].includes(to)) {
      throw ConflictError(
        `La orden #${o.id_mantenimiento} está ${o.estado_orden} y no puede pasar a ${to}.`,
        { estado_actual: o.estado_orden, estado_pedido: to, permitidos: TRANSITIONS[o.estado_orden] },
        'INVALID_TRANSITION'
      );
    }
  }

  private setEquipment(idEquipo: number, estado: string, ubicacionId: number | null, ahora: string): void {
    if (ubicacionId) {
      db.execute(
        'UPDATE equipos_biomedicos SET estado_operativo = ?, ubicacion_actual_id = ?, actualizado_el = ? WHERE id_equipo = ?',
        [estado, ubicacionId, ahora, idEquipo]
      );
    } else {
      db.execute('UPDATE equipos_biomedicos SET estado_operativo = ?, actualizado_el = ? WHERE id_equipo = ?', [
        estado, ahora, idEquipo,
      ]);
    }
  }

  /** Ubicación del depósito del servicio propietario (mismo criterio que el reingreso). */
  private ownerLocation(eq: EquipmentRow): number | null {
    const row = db.queryOne<{ id_ubicacion: number }>(
      `SELECT id_ubicacion FROM ubicaciones WHERE id_deposito_legacy = ? AND activo = 1 ORDER BY id_ubicacion`,
      [eq.deposito_propietario_id]
    );
    return row?.id_ubicacion ?? null;
  }

  /** Valida que la ubicación elegida exista y esté activa. */
  private requireLocation(id: unknown, que: string): number {
    const n = Number(id);
    const row = n
      ? db.queryOne<{ id_ubicacion: number }>('SELECT id_ubicacion FROM ubicaciones WHERE id_ubicacion = ? AND activo = 1', [n])
      : undefined;
    if (!row) throw BadRequestError(`${que} no existe o está inactiva.`);
    return row.id_ubicacion;
  }

  private workshopLocation(): number | null {
    const row = db.queryOne<{ id_ubicacion: number }>(
      `SELECT id_ubicacion FROM ubicaciones WHERE tipo_ubicacion = 'TALLER' AND activo = 1 ORDER BY id_ubicacion`
    );
    return row?.id_ubicacion ?? null;
  }

  private log(
    accion: 'INSERT' | 'UPDATE' | 'STATUS_CHANGE',
    id: number,
    actor: AuthUser,
    antes: unknown,
    despues: unknown,
    motivo: string,
    correlationId?: string
  ): void {
    this.audit.log({
      entidad: 'mantenimientos_equipos',
      entidad_id: id,
      accion,
      usuario_id: actor.id_usuarios,
      usuario_nombre: actor.nombre,
      datos_anteriores: antes,
      datos_nuevos: despues,
      motivo,
      correlation_id: correlationId,
    });
  }

  // ------------------------------------------------------- 1. reporte de falla
  reportFailure(dto: CreateFailureReportDTO, actorIn?: AuthUser, correlationId?: string): MaintenanceOrderDTO {
    const actor = this.requireActor(actorIn);
    const idEquipo = Number(dto.id_equipo);
    if (!idEquipo) throw BadRequestError('Debe indicar el equipo con falla.');
    // MNT-11: una falla es CORRECTIVO; un service programado se carga como PREVENTIVO.
    const tipoMant = dto.tipo_mantenimiento ? String(dto.tipo_mantenimiento).toUpperCase() : 'CORRECTIVO';
    if (!TIPOS_MANTENIMIENTO.includes(tipoMant)) {
      throw BadRequestError(`Tipo de mantenimiento inválido. Permitidos: ${TIPOS_MANTENIMIENTO.join(', ')}`);
    }
    // La falla es solo una observación de texto libre (sin catálogo ni criticidad).
    const texto = cleanText(dto.falla_declarada, 500);
    if (!texto && tipoMant !== 'PREVENTIVO') {
      throw BadRequestError('Escribí la observación de la falla del equipo.');
    }
    const falla = texto || FALLA_PREVENTIVO;
    const hayEspera = dto.ubicacion_espera_id !== undefined && dto.ubicacion_espera_id !== null;

    return db.transaction(() => {
      const esperaId = hayEspera ? this.requireLocation(dto.ubicacion_espera_id, 'La ubicación de espera') : null;
      const eq = this.getEquipment(idEquipo);
      if (eq.estado_operativo === 'DE_BAJA') {
        throw ConflictError('El equipo está dado de baja patrimonial: no se puede reportar una falla.', { id_equipo: idEquipo });
      }
      const activa = this.repo.findActiveByEquipment(idEquipo);
      if (activa) {
        throw ConflictError(
          `El equipo ya tiene la orden #${activa.id_mantenimiento} en estado ${activa.estado_orden}.`,
          { id_mantenimiento: activa.id_mantenimiento, estado_orden: activa.estado_orden },
          'ACTIVE_ORDER_EXISTS'
        );
      }

      const ahora = nowDbTimestamp();
      const id = this.repo.insert({
        id_equipo: idEquipo,
        estado_orden: 'REPORTADA',
        tipo_mantenimiento: tipoMant,
        falla_declarada: falla,
        fecha_reporte: ahora,
        usuario_reporta_id: actor.id_usuarios,
        ubicacion_origen_id: eq.ubicacion_actual_id,
        ubicacion_espera_id: esperaId,
        observaciones: cleanText(dto.observaciones, 500),
      });

      // Si estaba en una cama, se cierra el traslado (el taller no exige tilde LT8).
      const mov = db.queryOne<{ id_movimiento: number; observaciones: string | null }>(
        `SELECT id_movimiento, observaciones FROM movimientos_equipos
         WHERE id_equipo = ? AND estado_movimiento = 'EN_CURSO' ORDER BY id_movimiento DESC`,
        [idEquipo]
      );
      if (mov) {
        const nota = `Cierre por falla (orden de mantenimiento #${id})`;
        db.execute(
          `UPDATE movimientos_equipos
           SET estado_movimiento = 'DEVUELTO', desinfeccion_realizada = 0, fecha_retorno_real = ?,
               usuario_recibe_id = ?, ubicacion_retorno_id = ?, observaciones = ?
           WHERE id_movimiento = ?`,
          [ahora, actor.id_usuarios, eq.ubicacion_actual_id, mov.observaciones ? `${mov.observaciones} | ${nota}` : nota, mov.id_movimiento]
        );
      }

      // El equipo queda en la ubicación de espera elegida hasta que se lo entregue al taller.
      this.setEquipment(idEquipo, 'EN_MANTENIMIENTO', esperaId, ahora);
      const creada = this.getOrder(id);
      this.log('INSERT', id, actor, { estado_operativo: eq.estado_operativo, movimiento_cerrado: mov?.id_movimiento ?? null }, creada, `Reporte de falla del equipo ${eq.numero_serie}`, correlationId);
      return this.toDTO(creada);
    });
  }

  // ------------------------------------------------------- 2. derivación
  derive(id: number, dto: DeriveToWorkshopDTO, actorIn?: AuthUser, correlationId?: string): MaintenanceOrderDTO {
    const actor = this.requireActor(actorIn);
    // La derivación pide solo el nombre del taller y su contacto; el equipo y la falla ya están en la orden.
    const nombre = cleanText(dto.taller_nombre, 100);
    if (!nombre) throw BadRequestError('Indicá el nombre del taller.');
    const contacto = cleanText(dto.taller_contacto, 150);
    const nota = cleanText(dto.observaciones, 500);

    return db.transaction(() => {
      const o = this.getOrder(id);
      this.assertTransition(o, 'ABIERTA');

      const ahora = nowDbTimestamp();
      const cambios: MaintenanceWritable = {
        estado_orden: 'ABIERTA',
        proveedor_externo: nombre,
        taller_contacto: contacto,
        ...(nota ? { observaciones: o.observaciones ? `${o.observaciones} | ${nota}` : nota } : {}),
        fecha_envio: ahora,
        usuario_entrego_id: actor.id_usuarios,
      };
      this.repo.update(id, cambios);
      this.setEquipment(o.id_equipo, 'EN_MANTENIMIENTO', this.workshopLocation(), ahora);
      const despues = this.getOrder(id);
      this.log('STATUS_CHANGE', id, actor, o, despues, `Derivación al taller ${nombre}`, correlationId);
      return this.toDTO(despues);
    });
  }

  // ------------------------------------------------------- 3. reingreso y cierre
  receive(
    id: number,
    dto: {
      numero_serie_verificado?: string;
      /** Código leído de la etiqueta QR del equipo: alcanza para verificar que es el mismo equipo. */
      codigo_etiqueta?: string;
      /** Deja al equipo reparado donde está (en el taller) para llevarlo enseguida con un traslado. */
      mantener_ubicacion?: boolean;
      resultado?: string;
      observaciones?: string | null;
      motivo_demora?: string | null;
      /** MNT-06: excepción por serie ilegible o inexistente (solo ADMIN, con motivo). */
      serie_ilegible?: boolean;
      motivo_excepcion_serie?: string | null;
      /** Ubicación donde queda el equipo reparado (por defecto, su servicio base). */
      ubicacion_destino_id?: number | null;
      /** MNT-11: tipo de mantenimiento realizado (por defecto, el de la orden). */
      tipo_mantenimiento?: string;
      /** MNT-11: fecha del service (YYYY-MM-DD); por defecto, hoy. */
      fecha_service?: string;
    },
    actorIn?: AuthUser,
    correlationId?: string
  ): MaintenanceOrderDTO {
    const actor = this.requireActor(actorIn);
    const serie = cleanText(dto.numero_serie_verificado, 50);
    const codigoEtiqueta = serie ? null : cleanText(dto.codigo_etiqueta, 200);
    const ingresado = serie ?? codigoEtiqueta;
    const excepcion = dto.serie_ilegible === true;
    const motivoExcepcion = cleanText(dto.motivo_excepcion_serie, 255);
    if (excepcion) {
      if (actor.rol !== 'ADMIN') {
        throw ForbiddenError('Solo un ADMIN puede recibir un equipo con la serie ilegible o inexistente.');
      }
      if (!motivoExcepcion) throw BadRequestError('Indicá el motivo por el que no se puede verificar la serie.');
    } else if (!ingresado) {
      throw BadRequestError('Escaneá la etiqueta QR del equipo o ingresá su número de serie.');
    }
    const resultado = dto.resultado ? (String(dto.resultado).toUpperCase() as MaintenanceResult) : undefined;
    if (!resultado || !RESULTADOS.includes(resultado)) {
      throw BadRequestError(`Indicá el resultado: ${RESULTADOS.join(' o ')}.`);
    }
    const tipoIn = dto.tipo_mantenimiento ? String(dto.tipo_mantenimiento).toUpperCase() : undefined;
    if (tipoIn && !TIPOS_MANTENIMIENTO.includes(tipoIn)) {
      throw BadRequestError(`Tipo de mantenimiento inválido. Permitidos: ${TIPOS_MANTENIMIENTO.join(', ')}`);
    }
    const fechaService = dto.fecha_service ? String(dto.fecha_service).trim().slice(0, 10) : fechaClinica();
    if (!esFechaValida(fechaService)) throw BadRequestError('La fecha del service no es válida (formato AAAA-MM-DD).');
    if (fechaService > fechaClinica()) throw BadRequestError('La fecha del service no puede ser futura.');

    const r = db.transaction(() => {
      const o = this.getOrder(id);
      this.assertTransition(o, 'CERRADA');
      const eq = this.getEquipment(o.id_equipo);
      const ahora = nowDbTimestamp();
      // La etiqueta se valida acá, contra la del propio equipo (el cliente no decide si coincide).
      const normalizada = excepcion ? '' : normalizeSerial(ingresado!);
      const coincide = serie
        ? normalizada === normalizeSerial(eq.numero_serie)
        : [eq.codigo_qr, eq.numero_sticker].some((x) => {
            const v = x ? normalizeSerial(String(x)) : '';
            return v.length >= 3 && (normalizada === v || normalizada.includes(v));
          });
      if (!excepcion && !coincide) {
        // Se bloquea el cierre pero el intento queda guardado: la orden se marca
        // con inconsistencia patrimonial y se audita (alerta MNT-10 / #36).
        this.repo.update(id, { inconsistencia_serie: true, serie_intento_fallido: ingresado, fecha_inconsistencia: ahora });
        this.log(
          'UPDATE',
          id,
          actor,
          o,
          this.getOrder(id),
          serie
            ? `Reingreso bloqueado: serie ingresada ${serie}, esperada ${eq.numero_serie}`
            : `Reingreso bloqueado: la etiqueta escaneada (${codigoEtiqueta}) no es la del equipo ${eq.numero_serie}`,
          correlationId
        );
        return { mismatch: true as const, esperada: eq.numero_serie };
      }
      this.repo.update(id, {
        estado_orden: 'CERRADA',
        resultado,
        numero_serie_devuelto: serie,
        motivo_excepcion_serie: excepcion ? motivoExcepcion : null,
        fecha_devolucion: ahora,
        fecha_cierre: ahora,
        usuario_recibio_id: actor.id_usuarios,
        ...(tipoIn ? { tipo_mantenimiento: tipoIn as MaintenanceOrderView['tipo_mantenimiento'] } : {}),
        ...(dto.motivo_demora !== undefined ? { motivo_demora: cleanText(dto.motivo_demora) } : {}),
        ...(dto.observaciones || codigoEtiqueta
          ? {
              observaciones: [dto.observaciones ? cleanText(dto.observaciones, 500) : null, codigoEtiqueta ? 'Equipo verificado por la etiqueta QR (no se ingresó la serie)' : null]
                .filter(Boolean)
                .join(' | '),
            }
          : {}),
      });
      if (resultado === 'REPARADO') {
        // mantener_ubicacion: queda donde está (taller) y el traslado siguiente lo registra con ese origen.
        const destino = dto.mantener_ubicacion === true
          ? null
          : dto.ubicacion_destino_id
            ? this.requireLocation(dto.ubicacion_destino_id, 'La ubicación de destino')
            : this.ownerLocation(eq);
        this.setEquipment(o.id_equipo, 'DISPONIBLE', destino, ahora);
        this.registrarService(o.id_equipo, fechaService, (tipoIn ?? o.tipo_mantenimiento ?? 'CORRECTIVO') as string, ahora);
      }
      // IRREPARABLE: el equipo queda EN_MANTENIMIENTO hasta la baja patrimonial (MNT-24).
      const despues = this.getOrder(id);
      this.log(
        'STATUS_CHANGE',
        id,
        actor,
        o,
        despues,
        excepcion
          ? `Reingreso desde taller: ${resultado} (excepción ADMIN, serie no verificable: ${motivoExcepcion})`
          : `Reingreso desde taller: ${resultado}${codigoEtiqueta ? ' (verificado por etiqueta QR)' : ''}`,
        correlationId
      );
      return { mismatch: false as const, dto: this.toDTO(despues) };
    });
    if (r.mismatch) {
      throw ConflictError(
        serie
          ? 'El número de serie no coincide con el del equipo enviado al taller. Verificá que sea el mismo equipo.'
          : 'La etiqueta escaneada no es la del equipo enviado al taller. Verificá que sea el mismo equipo.',
        { id_mantenimiento: id, serie_esperada: r.esperada, serie_ingresada: ingresado },
        'SERIAL_MISMATCH'
      );
    }
    return r.dto;
  }

  /** MNT-08: cantidad de órdenes activas por color del semáforo (contador del Tablero). */
  countBySemaforo(): Record<Semaforo, number> {
    const counts: Record<Semaforo, number> = { VERDE: 0, AMBAR: 0, ROJO: 0 };
    for (const o of this.repo.findMany({ estados: ACTIVAS, limit: 5000 })) {
      const s = this.toDTO(o).semaforo;
      if (s) counts[s] += 1;
    }
    return counts;
  }

  // ------------------------------------------------------- reclamo (MNT-08)
  claim(id: number, notaIn: unknown, actorIn?: AuthUser, correlationId?: string): MaintenanceOrderDTO {
    const actor = this.requireActor(actorIn);
    const nota = cleanText(notaIn, 255);
    if (!nota || nota.length < 3) {
      throw BadRequestError('Indicá una nota del reclamo (a quién se reclamó y qué respondió).');
    }
    return db.transaction(() => {
      const o = this.getOrder(id);
      if (o.estado_orden !== 'ABIERTA' && o.estado_orden !== 'EN_REPARACION') {
        throw ConflictError(
          o.estado_orden === 'REPORTADA'
            ? `La orden #${id} todavía no se entregó al taller: no hay a quién reclamar.`
            : `La orden #${id} está ${o.estado_orden}: ya no se puede reclamar.`,
          { estado_actual: o.estado_orden },
          'INVALID_TRANSITION'
        );
      }
      const ahora = nowDbTimestamp();
      this.repo.update(id, { fecha_reclamo: ahora, nota_reclamo: nota });
      const despues = this.getOrder(id);
      this.log('UPDATE', id, actor, o, despues, `Reclamo al taller: ${nota}`, correlationId);
      return this.toDTO(despues);
    });
  }

  /**
   * MNT-11 (#37): al cerrar reparada una orden se actualizan el último service
   * y su tipo; con frecuencia cargada se calcula el próximo. Sin frecuencia,
   * un próximo service ya cumplido se limpia.
   */
  private registrarService(idEquipo: number, fecha: string, tipo: string, ahora: string): void {
    const eq = db.queryOne<{ frecuencia_service_dias: number | string | null; proximo_service_fecha: string | null }>(
      'SELECT frecuencia_service_dias, proximo_service_fecha FROM equipos_biomedicos WHERE id_equipo = ?',
      [idEquipo]
    );
    const frecuencia = eq?.frecuencia_service_dias ? Number(eq.frecuencia_service_dias) : null;
    const proximo = frecuencia
      ? calcularProximoService(fecha, frecuencia)
      : eq?.proximo_service_fecha && eq.proximo_service_fecha > fecha
        ? eq.proximo_service_fecha
        : null;
    db.execute(
      `UPDATE equipos_biomedicos
       SET ultimo_service_fecha = ?, tipo_ultimo_mantenimiento = ?, proximo_service_fecha = ?, actualizado_el = ?
       WHERE id_equipo = ?`,
      [fecha, tipo, proximo, ahora, idEquipo]
    );
  }

  // ------------------------------------------------------- anulación
  cancel(id: number, motivo: string | undefined, actorIn?: AuthUser, correlationId?: string): MaintenanceOrderDTO {
    const actor = this.requireActor(actorIn);
    const texto = cleanText(motivo, 255);
    if (!texto) throw BadRequestError('Indicá el motivo de la anulación.');
    return db.transaction(() => {
      const o = this.getOrder(id);
      this.assertTransition(o, 'ANULADA');
      const eq = this.getEquipment(o.id_equipo);
      const ahora = nowDbTimestamp();
      this.repo.update(id, {
        estado_orden: 'ANULADA',
        fecha_cierre: ahora,
        observaciones: o.observaciones ? `${o.observaciones} | Anulada: ${texto}` : `Anulada: ${texto}`,
      });
      // Carga errónea: el equipo vuelve a estar disponible en su servicio.
      this.setEquipment(o.id_equipo, 'DISPONIBLE', this.ownerLocation(eq) ?? o.ubicacion_origen_id, ahora);
      const despues = this.getOrder(id);
      this.log('STATUS_CHANGE', id, actor, o, despues, `Anulación: ${texto}`, correlationId);
      return this.toDTO(despues);
    });
  }

  // ------------------------------------------------------- datos complementarios
  patch(
    id: number,
    dto: {
      estado_orden?: string;
      motivo_demora?: string | null;
      taller_nombre?: string | null;
      taller_contacto?: string | null;
      reclamo?: boolean;
      recordatorio?: boolean;
      observaciones?: string | null;
    },
    actorIn?: AuthUser,
    correlationId?: string
  ): MaintenanceOrderDTO {
    const actor = this.requireActor(actorIn);
    return db.transaction(() => {
      const o = this.getOrder(id);
      if (o.estado_orden === 'CERRADA' || o.estado_orden === 'ANULADA') {
        throw ConflictError(`La orden #${id} está ${o.estado_orden}: ya no se puede modificar.`, undefined, 'INVALID_TRANSITION');
      }
      const ahora = nowDbTimestamp();
      const cambios: MaintenanceWritable = {};
      if (dto.estado_orden !== undefined) {
        const to = String(dto.estado_orden).toUpperCase() as MaintenanceStatus;
        if (to !== 'EN_REPARACION') {
          throw BadRequestError('Por esta vía solo se puede marcar la orden EN_REPARACION; usá derivar, recibir o anular para el resto.');
        }
        this.assertTransition(o, to);
        cambios.estado_orden = to;
      }
      if (dto.motivo_demora !== undefined) cambios.motivo_demora = cleanText(dto.motivo_demora);
      if (dto.taller_nombre !== undefined) cambios.proveedor_externo = cleanText(dto.taller_nombre, 100);
      if (dto.taller_contacto !== undefined) cambios.taller_contacto = cleanText(dto.taller_contacto, 150);
      if (dto.observaciones !== undefined) cambios.observaciones = cleanText(dto.observaciones, 500);
      if (dto.reclamo) cambios.fecha_reclamo = ahora;
      if (dto.recordatorio) cambios.fecha_ultimo_recordatorio = ahora;
      if (Object.keys(cambios).length === 0) {
        throw BadRequestError('No se indicó ningún dato para actualizar.');
      }
      this.repo.update(id, cambios);
      const despues = this.getOrder(id);
      this.log(cambios.estado_orden ? 'STATUS_CHANGE' : 'UPDATE', id, actor, o, despues, 'Actualización de datos de la orden', correlationId);
      return this.toDTO(despues);
    });
  }
}

export { ACTIVE_MAINTENANCE_STATUSES };
