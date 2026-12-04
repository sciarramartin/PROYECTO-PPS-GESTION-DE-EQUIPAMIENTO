import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserRepository } from '../repositories/userRepository';
import { AuditRepository } from '../repositories/auditRepository';
import { AuthUser, UserRole } from '../models/types';
import { BadRequestError, ForbiddenError, UnauthorizedError } from '../errors/AppError';

const DEV_JWT_SECRET = 'cpvs-biomedico-dev-secret-2026';
const JWT_EXPIRES_IN = '12h';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'JWT_SECRET no está definido. Configuralo en el entorno antes de iniciar en producción.'
    );
  }

  return DEV_JWT_SECRET;
}

export interface JwtPayload {
  sub: number;
  login_name: string;
  rol: UserRole;
}

export class AuthService {
  private userRepo = new UserRepository();
  private auditRepo = new AuditRepository();

  async login(
    loginName: string,
    password: string,
    correlationId?: string
  ): Promise<{ token: string; user: AuthUser }> {
    if (!loginName || !password) {
      throw BadRequestError('Debe ingresar usuario y contraseña.');
    }

    const row = this.userRepo.findByLogin(loginName);
    if (!row || !row.clave) {
      throw UnauthorizedError('Credenciales inválidas.');
    }

    if (row.activo !== 'S') {
      throw ForbiddenError('La cuenta de usuario se encuentra inactiva.');
    }

    const stored = row.clave;
    const isBcrypt = stored.startsWith('$2a$') || stored.startsWith('$2b$') || stored.startsWith('$2y$');
    let valid = false;

    if (isBcrypt) {
      valid = await bcrypt.compare(password, stored);
    } else {
      valid = password === stored;
      if (valid) {
        // Migración transparente de contraseña seed a hash bcrypt
        const hash = await bcrypt.hash(password, 10);
        this.userRepo.updatePasswordHash(row.id_usuarios, hash);
      }
    }

    if (!valid) {
      throw UnauthorizedError('Credenciales inválidas.');
    }

    const user: AuthUser = {
      id_usuarios: row.id_usuarios,
      login_name: row.login_name,
      nombre: row.nombre || row.login_name,
      email: row.email,
      rol: row.rol,
      activo: row.activo,
    };

    const token = jwt.sign(
      { sub: user.id_usuarios, login_name: user.login_name, rol: user.rol },
      getJwtSecret(),
      { expiresIn: JWT_EXPIRES_IN }
    );

    this.auditRepo.log({
      entidad: 'usuarios',
      entidad_id: user.id_usuarios,
      accion: 'LOGIN',
      usuario_id: user.id_usuarios,
      usuario_nombre: user.nombre,
      motivo: `Inicio de sesión (${user.rol})`,
      correlation_id: correlationId,
    });

    return { token, user };
  }

  verifyToken(token: string): AuthUser {
    try {
      const decoded = jwt.verify(token, getJwtSecret()) as unknown as JwtPayload;
      const user = this.userRepo.findById(Number(decoded.sub));
      if (!user || user.activo !== 'S') {
        throw UnauthorizedError('Sesión inválida o usuario inactivo.');
      }
      return user;
    } catch (err) {
      if (err instanceof Error && err.name === 'AppError') {
        throw err;
      }
      throw UnauthorizedError('Token JWT inválido o expirado.');
    }
  }
}
