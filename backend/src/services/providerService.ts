import { db, normalizarProveedor } from '../config/database';
import { Provider, ProviderRepository, ProviderWritable } from '../repositories/providerRepository';
import { AuditRepository } from '../repositories/auditRepository';
import { AuthUser } from '../models/types';
import { BadRequestError, ConflictError, NotFoundError } from '../errors/AppError';
import { nowDbTimestamp } from '../utils/turno';

const CUIT_RE = /^\d{2}-?\d{8}-?\d$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const texto = (v: unknown, max: number): string | null => {
  if (v === undefined || v === null) return null;
  const t = String(v).trim().replace(/\s+/g, ' ');
  return t ? t.slice(0, max) : null;
};

/** MNT-25 (#51): ABM del catálogo de proveedores de service externo con auditoría. */
export class ProviderService {
  private repo = new ProviderRepository();
  private audit = new AuditRepository();

  list(incluirInactivos = false): Provider[] {
    return this.repo.findAll(incluirInactivos);
  }

  get(id: number): Provider {
    const p = this.repo.findById(id);
    if (!p) throw NotFoundError(`Proveedor ${id} no encontrado.`);
    return p;
  }

  /** Proveedor activo para usar en una derivación. */
  requireActive(id: number): Provider {
    const p = this.get(id);
    if (!p.activo) throw ConflictError(`El proveedor "${p.nombre}" está dado de baja: elegí otro del catálogo.`, { id_proveedor: id });
    return p;
  }

  private validar(dto: Record<string, unknown>, parcial: boolean, excluirId?: number): ProviderWritable {
    const out: ProviderWritable = {};
    if (!parcial || dto.nombre !== undefined) {
      const nombre = texto(dto.nombre, 100);
      if (!nombre || nombre.length < 2) throw BadRequestError('Indicá el nombre del proveedor.');
      const dup = this.repo.findByNormalizedName(normalizarProveedor(nombre), excluirId);
      if (dup) throw ConflictError(`Ya existe el proveedor "${dup.nombre}".`, { id_proveedor: dup.id_proveedor }, 'DUPLICATE');
      out.nombre = nombre;
    }
    if (!parcial || dto.cuit !== undefined) {
      const cuit = texto(dto.cuit, 13);
      if (cuit && !CUIT_RE.test(cuit)) throw BadRequestError('El CUIT debe tener 11 dígitos (formato 30-12345678-9).');
      out.cuit = cuit;
    }
    if (!parcial || dto.email !== undefined) {
      const email = texto(dto.email, 120);
      if (email && !EMAIL_RE.test(email)) throw BadRequestError('El email no es válido.');
      out.email = email;
    }
    if (!parcial || dto.telefono !== undefined) out.telefono = texto(dto.telefono, 40);
    if (!parcial || dto.contacto !== undefined) out.contacto = texto(dto.contacto, 100);
    return out;
  }

  private log(accion: 'INSERT' | 'UPDATE' | 'SOFT_DELETE' | 'RESTORE' | 'DELETE', id: number, actor: AuthUser | undefined, antes: unknown, despues: unknown, motivo: string, correlationId?: string) {
    this.audit.log({
      entidad: 'proveedores_service',
      entidad_id: id,
      accion,
      usuario_id: actor?.id_usuarios,
      usuario_nombre: actor?.nombre,
      datos_anteriores: antes,
      datos_nuevos: despues,
      motivo,
      correlation_id: correlationId,
    });
  }

  create(dto: Record<string, unknown>, actor?: AuthUser, correlationId?: string): Provider {
    const data = this.validar(dto, false) as Required<ProviderWritable>;
    return db.transaction(() => {
      const id = this.repo.insert(data, nowDbTimestamp());
      const creado = this.get(id);
      this.log('INSERT', id, actor, null, creado, `Alta de proveedor ${creado.nombre}`, correlationId);
      return creado;
    });
  }

  update(id: number, dto: Record<string, unknown>, actor?: AuthUser, correlationId?: string): Provider {
    return db.transaction(() => {
      const antes = this.get(id);
      const data = this.validar(dto, true, id);
      if (Object.keys(data).length === 0) throw BadRequestError('No se indicó ningún dato para actualizar.');
      this.repo.update(id, data);
      const despues = this.get(id);
      this.log('UPDATE', id, actor, antes, despues, `Edición de proveedor ${despues.nombre}`, correlationId);
      return despues;
    });
  }

  /** Baja lógica o reactivación (un proveedor con órdenes nunca se elimina). */
  setActive(id: number, activo: boolean, actor?: AuthUser, correlationId?: string): Provider {
    return db.transaction(() => {
      const antes = this.get(id);
      this.repo.setActive(id, activo);
      const despues = this.get(id);
      this.log(activo ? 'RESTORE' : 'SOFT_DELETE', id, actor, { activo: antes.activo }, { activo }, `${activo ? 'Reactivación' : 'Baja lógica'} de proveedor ${antes.nombre}`, correlationId);
      return despues;
    });
  }

  delete(id: number, actor?: AuthUser, correlationId?: string): void {
    db.transaction(() => {
      const p = this.get(id);
      if (p.ordenes_count > 0) {
        throw ConflictError(
          `"${p.nombre}" tiene ${p.ordenes_count} órdenes de service: no se puede eliminar, solo dar de baja.`,
          { ordenes: p.ordenes_count },
          'HISTORY_EXISTS'
        );
      }
      this.repo.delete(id);
      this.log('DELETE', id, actor, p, null, `Eliminación de proveedor sin órdenes ${p.nombre}`, correlationId);
    });
  }
}
