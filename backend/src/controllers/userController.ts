import { Request, Response, NextFunction } from 'express';
import { permisosPorRol } from '../config/permissions';
import { UserService } from '../services/userService';

export class UserController {
  private service = new UserService();

  getRoles = (_req: Request, res: Response): void => {
    res.json({ success: true, data: permisosPorRol() });
  };

  getAll = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const users = this.service.getAllUsers();
      res.json({ success: true, count: users.length, data: users });
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const created = await this.service.createUser(req.body, req.user, req.correlationId);
      res.status(201).json({
        success: true,
        message: `Usuario "${created.login_name}" creado correctamente.`,
        data: created,
      });
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = Number(req.params.id);
      const updated = await this.service.updateUser(id, req.body, req.user, req.correlationId);
      res.json({
        success: true,
        message: `Usuario "${updated.login_name}" actualizado correctamente.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  toggleStatus = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const activo = Boolean(req.body?.activo);
      const updated = this.service.toggleUserStatus(id, activo, req.user, req.correlationId);
      res.json({
        success: true,
        message:
          updated.activo === 'S'
            ? `Cuenta "${updated.login_name}" habilitada.`
            : `Cuenta "${updated.login_name}" bloqueada.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };
}
