import { db } from '../config/database';
import { EquipmentRepository } from '../repositories/equipmentRepository';
import { AuditRepository } from '../repositories/auditRepository';
import { AuthUser, CreateEquipmentDTO, Equipment, UpdateEquipmentDTO } from '../models/types';
import { BadRequestError, NotFoundError } from '../errors/AppError';

export class EquipmentService {
  private repo = new EquipmentRepository();
  private auditRepo = new AuditRepository();

  getAllEquipment(filters?: {
    estado?: string;
    categoria?: string;
    deposito_id?: number;
    incluir_baja?: boolean;
  }): Equipment[] {
    return this.repo.findAll(filters);
  }

  getEquipmentById(id: number): Equipment | null {
    return this.repo.findById(id);
  }

  searchEquipment(query: string): Equipment[] {
    if (!query || query.trim() === '') {
      return this.repo.findAll();
    }
    return this.repo.findByQuery(query.trim());
  }

  getMeta() {
    return this.repo.getMeta();
  }

  createEquipment(dto: CreateEquipmentDTO, actor?: AuthUser, correlationId?: string): Equipment {
    if (!dto.articulo_id || !dto.numero_serie?.trim() || !dto.deposito_propietario_id) {
      throw BadRequestError('Modelo (artículo), N° de Serie y Servicio Propietario son obligatorios.');
    }

    return db.transaction(() => {
      const created = this.repo.create(dto);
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
      const updated = this.repo.update(id, dto);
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
