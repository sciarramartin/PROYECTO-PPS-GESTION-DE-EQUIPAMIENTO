import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/authService';
import { AuthUser, UserRole } from '../models/types';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const authService = new AuthService();

function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw UnauthorizedError('Debe iniciar sesión para realizar esta operación.');
    }
    req.user = authService.verifyToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const token = extractBearerToken(req);
    if (token) {
      req.user = authService.verifyToken(token);
    }
    next();
  } catch {
    next();
  }
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(UnauthorizedError('Autenticación requerida.'));
      return;
    }
    if (!allowedRoles.includes(req.user.rol)) {
      next(
        ForbiddenError(
          `Esta operación requiere perfil ${allowedRoles.join(' o ')}. Tu rol actual es ${req.user.rol}.`
        )
      );
      return;
    }
    next();
  };
}
