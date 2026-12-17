import { db } from '../config/database';
import { EquipmentRepository } from '../repositories/equipmentRepository';
import { AuditRepository } from '../repositories/auditRepository';
import { AuthUser, CreateEquipmentDTO, Equipment, UpdateEquipmentDTO } from '../models/types';
import { BadRequestError, ConflictError, NotFoundError } from '../errors/AppError';
import { EquipmentHistoryService } from './equipmentHistoryService';
import { calcularProximoService, esFechaValida } from '../utils/fechas';
import { nowDbTimestamp } from '../utils/tiempo';

const TIPOS_MANT = ['PREVENTIVO', 'CORRECTIVO'];
const CAMPOS_SERVICE = ['ultimo_service_fecha', 'proximo_service_fecha', 'tipo_ultimo_mantenimiento', 'frecuencia_service_dias'] as const;

const MANTENIMIENTOS = ['INTERNO', 'EXTERNO', 'NO_REQUIERE'];
const CAMPOS_FICHA = ['marca', 'modelo', 'denominacion_oficial', 'mantenimiento_tipo', 'observaciones'] as const;
const LARGO_FICHA: Record<string, number> = { marca: 80, modelo: 80, denominacion_oficial: 200, observaciones: 1000 };

/**
 * Valida y normaliza los datos de la ficha técnica (marca, modelo, denominación oficial, mantenimiento y
 * observaciones). Texto vacío equivale a "sin dato". Devuelve null si el DTO no trae ninguno.
 */
export function normalizarFicha(
  dto: Partial<Record<(typeof CAMPOS_FICHA)[number], unknown>>,
  actual?: Partial<Equipment> | null
): {
  marca: string | null;
  modelo: string | null;
  denominacion_oficial: string | null;
  mantenimiento_tipo: string | null;
  observaciones: string | null;
} | null {
  if (!CAMPOS_FICHA.some((k) => dto[k] !== undefined)) return null;
  const valor = (k: (typeof CAMPOS_FICHA)[number]): string | null => {
    const v = dto[k] !== undefined ? dto[k] : actual?.[k];
    if (v === null || v === undefined) return null;
    const t = String(v).trim();
    if (!t) return null;
    if (k === 'mantenimiento_tipo') {
      const m = t.toUpperCase();
      if (!MANTENIMIENTOS.includes(m)) {
        throw BadRequestError('El mantenimiento debe ser Interno, Externo o No requiere.', { field: k });
      }
      return m;
    }
    if (t.length > LARGO_FICHA[k]) {
      throw BadRequestError(`El texto es demasiado largo (máximo ${LARGO_FICHA[k]} caracteres).`, { field: k });
    }
    return t;
  };
  return {
    marca: valor('marca'),
    modelo: valor('modelo'),
    denominacion_oficial: valor('denominacion_oficial'),
    mantenimiento_tipo: valor('mantenimiento_tipo'),
    observaciones: valor('observaciones'),
  };
}

/**
 * MNT-11 (#37): valida la carga manual de fechas de service y calcula el
 * próximo si hay frecuencia y no se indicó a mano. Devuelve null si el DTO
 * no trae ningún dato de service.
 */
export function normalizarService(
  dto: Partial<Record<(typeof CAMPOS_SERVICE)[number], unknown>>,
  actual?: Partial<Equipment> | null
): {
  ultimo_service_fecha: string | null;
  proximo_service_fecha: string | null;
  tipo_ultimo_mantenimiento: string | null;
  frecuencia_service_dias: number | null;
} | null {
  if (!CAMPOS_SERVICE.some((k) => dto[k] !== undefined)) return null;
  const fecha = (k: 'ultimo_service_fecha' | 'proximo_service_fecha'): string | null => {
    const v = dto[k] !== undefined ? dto[k] : actual?.[k];
    if (v === null || v === undefined || v === '') return null;
    const s = String(v).trim().slice(0, 10);
    if (!esFechaValida(s)) throw BadRequestError(`La fecha "${String(v)}" no es válida (formato AAAA-MM-DD).`, { field: k });
    return s;
  };
  const ultimo = fecha('ultimo_service_fecha');
  let proximo = fecha('proximo_service_fecha');
  const tipoRaw = dto.tipo_ultimo_mantenimiento !== undefined ? dto.tipo_ultimo_mantenimiento : actual?.tipo_ultimo_mantenimiento;
  const tipo = tipoRaw ? String(tipoRaw).toUpperCase() : null;
  if (tipo && !TIPOS_MANT.includes(tipo)) {
    throw BadRequestError(`Tipo de mantenimiento inválido. Permitidos: ${TIPOS_MANT.join(', ')}`, { field: 'tipo_ultimo_mantenimiento' });
  }
  const frecRaw = dto.frecuencia_service_dias !== undefined ? dto.frecuencia_service_dias : actual?.frecuencia_service_dias;
  let frecuencia: number | null = null;
  if (frecRaw !== null && frecRaw !== undefined && frecRaw !== '') {
    frecuencia = Number(frecRaw);
    if (!Number.isInteger(frecuencia) || frecuencia < 1 || frecuencia > 3650) {
      throw BadRequestError('La frecuencia de service debe ser un número de días entre 1 y 3650.', { field: 'frecuencia_service_dias' });
    }
  }
  if (ultimo && frecuencia && dto.proximo_service_fecha === undefined) {
    proximo = calcularProximoService(ultimo, frecuencia);
  }
  if (ultimo && proximo && proximo < ultimo) {
    throw BadRequestError('El próximo service no puede ser anterior al último.', { field: 'proximo_service_fecha' });
  }
  return { ultimo_service_fecha: ultimo, proximo_service_fecha: proximo, tipo_ultimo_mantenimiento: tipo, frecuencia_service_dias: frecuencia };
}

const ESTADOS_VALIDOS = ['DISPONIBLE', 'EN_USO', 'PENDIENTE_TALLER', 'EN_MANTENIMIENTO', 'DE_BAJA'];

/**
 * MNT-07 (#33): el estado operativo no se edita a mano. "En Paciente" y
 * "En Taller" solo cambian por sus flujos (traslados y órdenes de
 * mantenimiento); la baja y la reactivación tienen sus propias acciones.
 * Devuelve el motivo del rechazo o null si el cambio no toca el estado.
 */
function motivoCambioEstado(
  actual: Equipment,
  pedido: string
): { mensaje: string; flujo: string } | null {
  if (pedido === actual.estado_operativo) return null;
  const orden = actual.orden_activa_id ? ` (orden #${actual.orden_activa_id})` : '';
  if (pedido === 'EN_MANTENIMIENTO' || pedido === 'PENDIENTE_TALLER') {
    return {
      mensaje: 'Para enviar un equipo al taller usá "Reportar falla": el estado En Taller solo cambia con una orden de mantenimiento.',
      flujo: 'REPORTE_FALLA',
    };
  }
  if (pedido === 'EN_USO') {
    return {
      mensaje: 'Para asignar un equipo a un paciente registrá el préstamo en Traslados: el estado En Paciente solo cambia con un traslado.',
      flujo: 'PRESTAMO',
    };
  }
  if (actual.estado_operativo === 'PENDIENTE_TALLER') {
    return {
      mensaje: `El equipo está Esperando taller${orden}: sale de ese estado al entregarlo al taller o al anular la orden.`,
      flujo: 'ORDEN_MANTENIMIENTO',
    };
  }
  if (actual.estado_operativo === 'EN_MANTENIMIENTO') {
    return {
      mensaje: `El equipo está En Taller${orden}: sale de ese estado al recibirlo del taller o al anular la orden.`,
      flujo: 'ORDEN_MANTENIMIENTO',
    };
  }
  if (actual.estado_operativo === 'EN_USO') {
    return {
      mensaje: 'El equipo está En Paciente: sale de ese estado al registrar la devolución (reingreso con LT8) en Traslados.',
      flujo: 'DEVOLUCION',
    };
  }
  if (pedido === 'DE_BAJA') {
    return { mensaje: 'Para dar de baja un equipo usá "Baja patrimonial" e indicá el motivo.', flujo: 'BAJA' };
  }
  return { mensaje: 'Para volver a habilitar un equipo dado de baja usá "Reactivar".', flujo: 'REACTIVACION' };
}

export class EquipmentService {
  private repo = new EquipmentRepository();
  private auditRepo = new AuditRepository();
  private history = new EquipmentHistoryService();

  /** MNT-09: agrega ingresos a taller en 12 meses y la marca de reincidencia (cálculo en el servicio). */
  private withReincidencia(list: Equipment[]): Equipment[] {
    if (list.length === 0) return list;
    const r = this.history.reincidencias();
    return list.map((e) => {
      const n = r.porEquipo.get(Number(e.id_equipo)) ?? 0;
      return { ...e, ingresos_taller_12m: n, reincidente: n >= r.umbral };
    });
  }

  getAllEquipment(filters?: {
    estado?: string;
    categoria?: string;
    deposito_id?: number;
    incluir_baja?: boolean;
    habilitado?: 0 | 1;
  }): Equipment[] {
    return this.withReincidencia(this.repo.findAll(filters));
  }

  getEquipmentById(id: number): Equipment | null {
    const eq = this.repo.findById(id);
    return eq ? this.withReincidencia([eq])[0] : null;
  }

  searchEquipment(query: string): Equipment[] {
    if (!query || query.trim() === '') {
      return this.withReincidencia(this.repo.findAll());
    }
    return this.withReincidencia(this.repo.findByQuery(query.trim()));
  }

  getMeta() {
    return this.repo.getMeta();
  }

  createEquipment(dto: CreateEquipmentDTO, actor?: AuthUser, correlationId?: string): Equipment {
    if (!dto.articulo_id || !dto.numero_serie?.trim() || !dto.deposito_propietario_id) {
      throw BadRequestError('Modelo (artículo), N° de Serie y Servicio Propietario son obligatorios.');
    }
    // MNT-07: todo equipo nuevo entra Disponible; el resto de los estados llega por sus flujos.
    if (dto.estado_operativo !== undefined && dto.estado_operativo !== null && dto.estado_operativo !== 'DISPONIBLE') {
      throw BadRequestError(
        'Un equipo nuevo se da de alta Disponible. Para enviarlo al taller o a un paciente usá "Reportar falla" o Traslados.',
        { field: 'estado_operativo' },
        'STATUS_MANAGED_BY_FLOW'
      );
    }

    const service = normalizarService(dto as unknown as Record<string, unknown>);
    const ficha = normalizarFicha(dto as unknown as Record<string, unknown>);

    return db.transaction(() => {
      let created = this.repo.create({ ...dto, estado_operativo: 'DISPONIBLE' });
      if (ficha) {
        this.repo.updateFichaData(created.id_equipo, ficha, nowDbTimestamp());
        created = this.repo.findById(created.id_equipo)!;
      }
      if (service) {
        this.repo.updateServiceData(created.id_equipo, service, nowDbTimestamp());
        created = this.repo.findById(created.id_equipo)!;
      }
      this.auditRepo.log({
        entidad: 'equipos_biomedicos',
        entidad_id: created.id_equipo,
        accion: 'INSERT',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_nuevos: created,
        motivo: `Alta de equipo ${created.numero_serie}`,
        correlation_id: correlationId,
      });
      return created;
    });
  }

  updateEquipment(id: number, dto: UpdateEquipmentDTO, actor?: AuthUser, correlationId?: string): Equipment {
    return db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) {
        throw NotFoundError(`Equipo con ID ${id} no encontrado.`);
      }
      // MNT-07 (#33): el estado operativo no se cambia por la edición de la ficha.
      const { estado_operativo: estadoPedido, ...datos } = dto;
      if (estadoPedido !== undefined && estadoPedido !== null) {
        const pedido = String(estadoPedido).toUpperCase();
        if (!ESTADOS_VALIDOS.includes(pedido)) {
          throw BadRequestError(`Estado operativo inválido. Permitidos: ${ESTADOS_VALIDOS.join(', ')}`);
        }
        const rechazo = motivoCambioEstado(before, pedido);
        if (rechazo) {
          throw ConflictError(
            rechazo.mensaje,
            {
              estado_actual: before.estado_operativo,
              estado_pedido: pedido,
              flujo: rechazo.flujo,
              orden_activa_id: before.orden_activa_id ?? null,
            },
            'STATUS_MANAGED_BY_FLOW'
          );
        }
      }
      const service = normalizarService(datos as unknown as Record<string, unknown>, before);
      const ficha = normalizarFicha(datos as unknown as Record<string, unknown>, before);
      let updated = this.repo.update(id, datos);
      if (ficha) {
        this.repo.updateFichaData(id, ficha, nowDbTimestamp());
        updated = this.repo.findById(id)!;
      }
      if (service) {
        this.repo.updateServiceData(id, service, nowDbTimestamp());
        updated = this.repo.findById(id)!;
      }
      this.auditRepo.log({
        entidad: 'equipos_biomedicos',
        entidad_id: id,
        accion: 'UPDATE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        datos_nuevos: updated,
        motivo: `Edición de ficha técnica (${updated.numero_serie})`,
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  softDeleteEquipment(id: number, motivo: string, actor?: AuthUser, correlationId?: string): Equipment {
    if (!motivo || motivo.trim().length < 3) {
      throw BadRequestError('Debe indicar un motivo para registrar la Baja Patrimonial.');
    }

    return db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) {
        throw NotFoundError(`Equipo con ID ${id} no encontrado.`);
      }
      const updated = this.repo.softDelete(id, motivo);
      this.auditRepo.log({
        entidad: 'equipos_biomedicos',
        entidad_id: id,
        accion: 'SOFT_DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: { estado_operativo: before.estado_operativo },
        datos_nuevos: { estado_operativo: updated.estado_operativo, motivo_baja: updated.motivo_baja },
        motivo: motivo.trim(),
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  restoreEquipment(id: number, actor?: AuthUser, correlationId?: string): Equipment {
    return db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) {
        throw NotFoundError(`Equipo con ID ${id} no encontrado.`);
      }
      const restored = this.repo.restore(id);
      this.auditRepo.log({
        entidad: 'equipos_biomedicos',
        entidad_id: id,
        accion: 'RESTORE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: { estado_operativo: before.estado_operativo, motivo_baja: before.motivo_baja },
        datos_nuevos: { estado_operativo: restored.estado_operativo },
        motivo: `Reactivación de equipo ${restored.numero_serie}`,
        correlation_id: correlationId,
      });
      return restored;
    });
  }

  hardDeleteEquipment(id: number, actor?: AuthUser, correlationId?: string): void {
    db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) {
        throw NotFoundError(`Equipo con ID ${id} no encontrado.`);
      }
      this.repo.hardDelete(id);
      this.auditRepo.log({
        entidad: 'equipos_biomedicos',
        entidad_id: id,
        accion: 'DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        motivo: `Eliminación definitiva de equipo sin historial (${before.numero_serie})`,
        correlation_id: correlationId,
      });
    });
  }
}
