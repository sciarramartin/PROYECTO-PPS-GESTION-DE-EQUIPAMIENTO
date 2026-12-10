import bcrypt from 'bcryptjs';
import { db } from '../config/database';
import { UserRepository } from '../repositories/userRepository';
import { AuditRepository } from '../repositories/auditRepository';
import { AuthUser, TurnoAsignado, UserRole } from '../models/types';
import { BadRequestError, ConflictError, NotFoundError } from '../errors/AppError';

const VALID_ROLES: UserRole[] = ['ADMIN', 'SUPERVISOR_GENERAL', 'SUPERVISOR_AREA', 'TECNICO'];
const VALID_TURNOS: TurnoAsignado[] = ['DIURNO', 'NOCTURNO', 'FIN_DE_SEMANA', 'ROTATIVO'];

/** '' o null limpian el turno; undefined lo deja como está. */
function parseTurno(value: unknown): TurnoAsignado | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const t = String(value).toUpperCase() as TurnoAsignado;
  if (!VALID_TURNOS.includes(t)) {
    throw BadRequestError(`Turno inválido. Permitidos: ${VALID_TURNOS.join(', ')}`);
  }
  return t;
}

export class UserService {
  private repo = new UserRepository();
  private auditRepo = new AuditRepository();

  getAllUsers(): AuthUser[] {
    return this.repo.findAll();
  }

  async createUser(
    dto: { login_name: string; password: string; nombre: string; email?: string | null; rol: UserRole; turno_asignado?: string | null },
    actor?: AuthUser,
    correlationId?: string
  ): Promise<AuthUser> {
    if (!dto.login_name || dto.login_name.trim().length < 3) {
      throw BadRequestError('El usuario (login) debe tener al menos 3 caracteres.');
    }
    if (!dto.password || dto.password.length < 4) {
      throw BadRequestError('La contraseña debe tener al menos 4 caracteres.');
    }
    if (!dto.nombre || dto.nombre.trim().length < 2) {
      throw BadRequestError('El nombre completo del operador es obligatorio.');
    }
    if (!VALID_ROLES.includes(dto.rol)) {
      throw BadRequestError(`Rol inválido. Permitidos: ${VALID_ROLES.join(', ')}`);
    }

    const turno = parseTurno(dto.turno_asignado);
    const passwordHash = await bcrypt.hash(dto.password, 10);

    return db.transaction(() => {
      const created = this.repo.create({
        login_name: dto.login_name,
        passwordHash,
        nombre: dto.nombre,
        email: dto.email,
        rol: dto.rol,
        turno_asignado: turno ?? null,
      });

      this.auditRepo.log({
        entidad: 'usuarios',
        entidad_id: created.id_usuarios,
        accion: 'INSERT',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_nuevos: created,
        motivo: `Alta de operador ${created.login_name} (${created.rol})`,
        correlation_id: correlationId,
      });

      return created;
    });
  }

  async updateUser(
    id: number,
    dto: { nombre?: string; email?: string | null; rol?: UserRole; password?: string; turno_asignado?: string | null },
    actor?: AuthUser,
    correlationId?: string
  ): Promise<AuthUser> {
    if (dto.rol && !VALID_ROLES.includes(dto.rol)) {
      throw BadRequestError(`Rol inválido. Permitidos: ${VALID_ROLES.join(', ')}`);
    }
    if (dto.password && dto.password.length < 4) {
      throw BadRequestError('La nueva contraseña debe tener al menos 4 caracteres.');
    }

    const turno = parseTurno(dto.turno_asignado);
    const passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : undefined;

    return db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) throw NotFoundError(`Usuario con ID ${id} no encontrado.`);

      if (before.rol === 'ADMIN' && before.activo === 'S' && dto.rol && dto.rol !== 'ADMIN') {
        if (this.repo.countActiveAdmins() <= 1) {
          throw ConflictError('No se puede cambiar el rol del último administrador activo del sistema.');
        }
      }

      const updated = this.repo.update(id, {
        nombre: dto.nombre,
        email: dto.email,
        rol: dto.rol,
        turno_asignado: turno,
        passwordHash,
      });

      this.auditRepo.log({
        entidad: 'usuarios',
        entidad_id: id,
        accion: 'UPDATE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        datos_nuevos: updated,
        motivo: dto.password
          ? `Actualización de datos y reseteo de clave (${updated.login_name})`
          : `Edición de usuario (${updated.login_name})`,
        correlation_id: correlationId,
      });

      return updated;
    });
  }

  toggleUserStatus(id: number, activo: boolean, actor?: AuthUser, correlationId?: string): AuthUser {
    return db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) throw NotFoundError(`Usuario con ID ${id} no encontrado.`);

      if (!activo && actor && actor.id_usuarios === id) {
        throw ConflictError('No podés bloquear tu propia cuenta: perderías el acceso al sistema.');
      }

      if (!activo && before.rol === 'ADMIN' && before.activo === 'S') {
        if (this.repo.countActiveAdmins() <= 1) {
          throw ConflictError('No se puede desactivar al último administrador activo del sistema.');
        }
      }

      const nextFlag: 'S' | 'N' = activo ? 'S' : 'N';
      const updated = this.repo.setActive(id, nextFlag);

      this.auditRepo.log({
        entidad: 'usuarios',
        entidad_id: id,
        accion: activo ? 'RESTORE' : 'SOFT_DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: { activo: before.activo },
        datos_nuevos: { activo: updated.activo },
        motivo: activo ? `Reactivación de cuenta ${updated.login_name}` : `Bloqueo de cuenta ${updated.login_name}`,
        correlation_id: correlationId,
      });

      return updated;
    });
  }
}
