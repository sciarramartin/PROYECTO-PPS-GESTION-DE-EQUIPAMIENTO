import { db } from '../config/database';
import { LocationRepository } from '../repositories/locationRepository';
import { AuditRepository } from '../repositories/auditRepository';
import {
  AuthUser,
  Branch,
  CreateBranchDTO,
  CreateLocationDTO,
  Location,
  UpdateBranchDTO,
  UpdateLocationDTO,
} from '../models/types';
import { BadRequestError, NotFoundError } from '../errors/AppError';

export class LocationService {
  private repo = new LocationRepository();
  private auditRepo = new AuditRepository();

  getAllLocations(filters?: { tipo?: string; sucursal_id?: number; incluir_inactivos?: boolean }): Location[] {
    return this.repo.findAll(filters);
  }

  getLocationById(id: number): Location | null {
    return this.repo.findById(id);
  }

  getBranches(incluirInactivas = false): Branch[] {
    return this.repo.getBranches(incluirInactivas);
  }

  createBranch(dto: CreateBranchDTO, actor?: AuthUser, correlationId?: string): Branch {
    if (!dto.nombre || dto.nombre.trim().length < 2) {
      throw BadRequestError('El nombre de la sede es obligatorio.');
    }
    return db.transaction(() => {
      const created = this.repo.createBranch(dto);
      this.auditRepo.log({
        entidad: 'sucursales',
        entidad_id: created.id_sucursal,
        accion: 'INSERT',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_nuevos: created,
        motivo: `Alta de sede ${created.nombre}`,
        correlation_id: correlationId,
      });
      return created;
    });
  }

  updateBranch(id: number, dto: UpdateBranchDTO, actor?: AuthUser, correlationId?: string): Branch {
    return db.transaction(() => {
      const before = this.repo.findBranchById(id);
      if (!before) throw NotFoundError(`Sede con ID ${id} no encontrada.`);
      const updated = this.repo.updateBranch(id, dto);
      this.auditRepo.log({
        entidad: 'sucursales',
        entidad_id: id,
        accion: 'UPDATE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        datos_nuevos: updated,
        motivo: `Edición de sede ${updated.nombre}`,
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  toggleBranchStatus(id: number, activo: boolean, actor?: AuthUser, correlationId?: string): Branch {
    return db.transaction(() => {
      const before = this.repo.findBranchById(id);
      if (!before) throw NotFoundError(`Sede con ID ${id} no encontrada.`);
      const updated = this.repo.setBranchActive(id, activo);
      this.auditRepo.log({
        entidad: 'sucursales',
        entidad_id: id,
        accion: activo ? 'RESTORE' : 'SOFT_DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: { activo: before.activo },
        datos_nuevos: { activo: updated.activo },
        motivo: activo ? `Reactivación de sede ${updated.nombre}` : `Desactivación de sede ${updated.nombre}`,
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  hardDeleteBranch(id: number, actor?: AuthUser, correlationId?: string): void {
    db.transaction(() => {
      const before = this.repo.findBranchById(id);
      if (!before) throw NotFoundError(`Sede con ID ${id} no encontrada.`);
      this.repo.hardDeleteBranch(id);
      this.auditRepo.log({
        entidad: 'sucursales',
        entidad_id: id,
        accion: 'DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        motivo: `Eliminación física de sede ${before.nombre}`,
        correlation_id: correlationId,
      });
    });
  }

  getServicesAndDeposits(): Location[] {
    return this.repo
      .findAll()
      .filter((l) => l.tipo_ubicacion === 'SERVICIO' || l.tipo_ubicacion === 'DEPOSITO' || l.tipo_ubicacion === 'TALLER');
  }

  getRooms(): Location[] {
    return this.repo.findAll({ tipo: 'HABITACION' });
  }

  createLocation(dto: CreateLocationDTO, actor?: AuthUser, correlationId?: string): Location {
    if (!dto.nombre || dto.nombre.trim().length < 2) {
      throw BadRequestError('El nombre de la ubicación es obligatorio (mínimo 2 caracteres).');
    }
    if (!dto.tipo_ubicacion) {
      throw BadRequestError('Debe especificar el tipo de ubicación.');
    }

    return db.transaction(() => {
      const created = this.repo.create(dto);
      this.auditRepo.log({
        entidad: 'ubicaciones',
        entidad_id: created.id_ubicacion,
        accion: 'INSERT',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_nuevos: created,
        motivo: `Alta de ubicación ${created.nombre} (${created.tipo_ubicacion})`,
        correlation_id: correlationId,
      });
      return created;
    });
  }

  updateLocation(id: number, dto: UpdateLocationDTO, actor?: AuthUser, correlationId?: string): Location {
    return db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) {
        throw NotFoundError(`Ubicación con ID ${id} no encontrada.`);
      }
      const updated = this.repo.update(id, dto);
      this.auditRepo.log({
        entidad: 'ubicaciones',
        entidad_id: id,
        accion: 'UPDATE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        datos_nuevos: updated,
        motivo: `Edición de ubicación ${updated.nombre}`,
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  toggleLocationStatus(id: number, activo: boolean, actor?: AuthUser, correlationId?: string): Location {
    return db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) {
        throw NotFoundError(`Ubicación con ID ${id} no encontrada.`);
      }
      const updated = this.repo.setActive(id, activo);
      this.auditRepo.log({
        entidad: 'ubicaciones',
        entidad_id: id,
        accion: activo ? 'RESTORE' : 'SOFT_DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: { activo: before.activo },
        datos_nuevos: { activo: updated.activo },
        motivo: activo ? `Reactivación de ubicación ${updated.nombre}` : `Desactivación de ubicación ${updated.nombre}`,
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  hardDeleteLocation(id: number, actor?: AuthUser, correlationId?: string): void {
    db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) {
        throw NotFoundError(`Ubicación con ID ${id} no encontrada.`);
      }
      this.repo.hardDelete(id);
      this.auditRepo.log({
        entidad: 'ubicaciones',
        entidad_id: id,
        accion: 'DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        motivo: `Eliminación física de ubicación ${before.nombre}`,
        correlation_id: correlationId,
      });
    });
  }
}
