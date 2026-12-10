import { Request, Response, NextFunction } from 'express';
import { ConfigService } from '../services/configService';

export class ConfigController {
  private service = new ConfigService();

  getPublic = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      res.json({ success: true, data: this.service.getPublicConfig() });
    } catch (error) {
      next(error);
    }
  };

  getAll = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      res.json({ success: true, data: this.service.getAll() });
    } catch (error) {
      next(error);
    }
  };

  update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const item = this.service.update(String(req.params.clave), req.body?.valor, req.user, req.correlationId);
      res.json({ success: true, message: `Parámetro "${item.etiqueta}" actualizado.`, data: item });
    } catch (error) {
      next(error);
    }
  };
}
