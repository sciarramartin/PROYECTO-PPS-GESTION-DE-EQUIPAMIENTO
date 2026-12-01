import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/authService';

export class AuthController {
  private service = new AuthService();

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { login_name, password } = req.body || {};
      const result = await this.service.login(login_name, password, req.correlationId);
      res.json({
        success: true,
        message: 'Sesión iniciada correctamente.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  me = (req: Request, res: Response): void => {
    res.json({
      success: true,
      data: req.user,
    });
  };
}
