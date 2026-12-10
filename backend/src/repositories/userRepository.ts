import { db } from '../config/database';
import { AuthUser, TurnoAsignado, UserRole } from '../models/types';
import { ConflictError, NotFoundError } from '../errors/AppError';

export interface UserRow {
  id_usuarios: number;
  login_name: string;
  clave: string | null;
  nombre: string | null;
  email: string | null;
  activo: 'S' | 'N';
  rol: UserRole;
  turno_asignado?: TurnoAsignado | null;
}

export class UserRepository {
  findAll(): AuthUser[] {
    const rows = db.query<UserRow>(
      `SELECT id_usuarios, login_name, nombre, email, activo, rol, turno_asignado
       FROM usuarios
       ORDER BY activo = 'S' DESC, id_usuarios ASC`
    );
    return rows.map((row) => ({
      id_usuarios: row.id_usuarios,
      login_name: row.login_name,
      nombre: row.nombre || row.login_name,
      email: row.email,
      rol: row.rol,
      activo: row.activo,
      turno_asignado: row.turno_asignado ?? null,
    }));
  }

  findByLogin(loginName: string): UserRow | null {
    return db.queryOne<UserRow>(
      `SELECT id_usuarios, login_name, clave, nombre, email, activo, rol, turno_asignado
       FROM usuarios
       WHERE LOWER(login_name) = LOWER(?)`,
      [loginName.trim()]
    );
  }

  findById(id: number): AuthUser | null {
    const row = db.queryOne<UserRow>(
      `SELECT id_usuarios, login_name, nombre, email, activo, rol, turno_asignado
       FROM usuarios
       WHERE id_usuarios = ?`,
      [id]
    );
    if (!row) return null;
    return {
      id_usuarios: row.id_usuarios,
      login_name: row.login_name,
      nombre: row.nombre || row.login_name,
      email: row.email,
      rol: row.rol,
      activo: row.activo,
      turno_asignado: row.turno_asignado ?? null,
    };
  }

  countActiveAdmins(): number {
    const row = db.queryOne<{ cnt: number }>(
      "SELECT COUNT(*) AS cnt FROM usuarios WHERE rol = 'ADMIN' AND activo = 'S'"
    );
    return Number(row?.cnt || 0);
  }

  create(data: {
    login_name: string;
    passwordHash: string;
    nombre: string;
    email?: string | null;
    rol: UserRole;
    turno_asignado?: TurnoAsignado | null;
  }): AuthUser {
    const cleanLogin = data.login_name.trim().toLowerCase();
    const existing = this.findByLogin(cleanLogin);
    if (existing) {
      throw ConflictError(`El nombre de usuario "${cleanLogin}" ya está en uso.`);
    }

    const res = db.execute(
      `INSERT INTO usuarios (login_name, clave, nombre, email, activo, rol, turno_asignado)
       VALUES (?, ?, ?, ?, 'S', ?, ?)`,
      [cleanLogin, data.passwordHash, data.nombre.trim(), data.email?.trim() || null, data.rol, data.turno_asignado ?? null]
    );

    return this.findById(Number(res.lastInsertRowid))!;
  }

  update(
    id: number,
    data: {
      nombre?: string;
      email?: string | null;
      rol?: UserRole;
      turno_asignado?: TurnoAsignado | null;
      passwordHash?: string;
    }
  ): AuthUser {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Usuario con ID ${id} no encontrado.`);
    }

    db.execute(
      `UPDATE usuarios
       SET nombre = ?,
           email = ?,
           rol = ?,
           turno_asignado = ?
       WHERE id_usuarios = ?`,
      [
        data.nombre !== undefined ? data.nombre.trim() : current.nombre,
        data.email !== undefined ? (data.email ? data.email.trim() : null) : current.email,
        data.rol ?? current.rol,
        data.turno_asignado !== undefined ? data.turno_asignado : current.turno_asignado ?? null,
        id,
      ]
    );

    if (data.passwordHash) {
      this.updatePasswordHash(id, data.passwordHash);
    }

    return this.findById(id)!;
  }

  setActive(id: number, activo: 'S' | 'N'): AuthUser {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Usuario con ID ${id} no encontrado.`);
    }
    db.execute('UPDATE usuarios SET activo = ? WHERE id_usuarios = ?', [activo, id]);
    return this.findById(id)!;
  }

  updatePasswordHash(id: number, hash: string): void {
    db.execute('UPDATE usuarios SET clave = ? WHERE id_usuarios = ?', [hash, id]);
  }
}
