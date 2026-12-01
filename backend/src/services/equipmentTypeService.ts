import { db } from '../config/database';
import { EquipmentTypeRepository } from '../repositories/equipmentTypeRepository';
import { AuditRepository } from '../repositories/auditRepository';
import { AuthUser, CreateEquipmentTypeDTO, EquipmentType, UpdateEquipmentTypeDTO } from '../models/types';
import { BadRequestError, NotFoundError } from '../errors/AppError';

export class EquipmentTypeService {
  private repo = new EquipmentTypeRepository();
  private auditRepo = new AuditRepository();

  getAll(incluirInactivos = false): EquipmentType[] {
    return this.repo.findAll(incluirInactivos);
  }

  create(dto: CreateEquipmentTypeDTO, actor?: AuthUser, correlationId?: string): EquipmentType {
    if (!dto.nombre || dto.nombre.trim().length < 2) {
      throw BadRequestError('El nombre del tipo de equipo es obligatorio.');
    }

    return db.transaction(() => {
      const created = this.repo.create(dto);
      this.auditRepo.log({
        entidad: 'tipos_equipo',
        accion: 'INSERT',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_nuevos: created,
        motivo: `Alta de tipo de equipo ${created.nombre} (${created.codigo})`,
        correlation_id: correlationId,
      });
      return created;
    });
  }

  update(codigo: string, dto: UpdateEquipmentTypeDTO, actor?: AuthUser, correlationId?: string): EquipmentType {
    if (!dto.nombre || dto.nombre.trim().length < 2) {
      throw BadRequestError('El nombre del tipo de equipo es obligatorio.');
    }

    return db.transaction(() => {
      const before = this.repo.findByCode(codigo);
      if (!before) throw NotFoundError(`Tipo de equipo "${codigo}" no encontrado.`);
      const updated = this.repo.update(codigo, dto);
      this.auditRepo.log({
        entidad: 'tipos_equipo',
        accion: 'UPDATE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        datos_nuevos: updated,
        motivo: `Edición de tipo de equipo ${updated.nombre} (${updated.codigo})`,
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  toggleStatus(codigo: string, activo: boolean, actor?: AuthUser, correlationId?: string): EquipmentType {
    return db.transaction(() => {
      const before = this.repo.findByCode(codigo);
      if (!before) throw NotFoundError(`Tipo de equipo "${codigo}" no encontrado.`);
      const updated = this.repo.setActive(codigo, activo);
      this.auditRepo.log({
        entidad: 'tipos_equipo',
        accion: activo ? 'RESTORE' : 'SOFT_DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: { activo: before.activo },
        datos_nuevos: { activo: updated.activo },
        motivo: activo
          ? `Reactivación de tipo ${updated.nombre}`
          : `Desactivación de tipo ${updated.nombre}`,
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  hardDelete(codigo: string, actor?: AuthUser, correlationId?: string): void {
    db.transaction(() => {
      const before = this.repo.findByCode(codigo);
      if (!before) throw NotFoundError(`Tipo de equipo "${codigo}" no encontrado.`);
      this.repo.hardDelete(codigo);
      this.auditRepo.log({
        entidad: 'tipos_equipo',
        accion: 'DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        motivo: `Eliminación de tipo de equipo ${before.nombre} (${before.codigo})`,
        correlation_id: correlationId,
      });
    });
  }
}
