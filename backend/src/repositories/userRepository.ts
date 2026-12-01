import { db } from '../config/database';
import { AuthUser, UserRole } from '../models/types';

export interface UserRow {
  id_usuarios: number;
  login_name: string;
  clave: string | null;
  nombre: string | null;
  email: string | null;
  activo: 'S' | 'N';
  rol: UserRole;
}

export class UserRepository {
  findByLogin(loginName: string): UserRow | null {
    return db.queryOne<UserRow>(
      `SELECT id_usuarios, login_name, clave, nombre, email, activo, rol
       FROM usuarios
       WHERE LOWER(login_name) = LOWER(?)`,
      [loginName.trim()]
    );
  }

  findById(id: number): AuthUser | null {
    const row = db.queryOne<UserRow>(
      `SELECT id_usuarios, login_name, nombre, email, activo, rol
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
    };
  }

  updatePasswordHash(id: number, hash: string): void {
    db.execute('UPDATE usuarios SET clave = ? WHERE id_usuarios = ?', [hash, id]);
  }
}
