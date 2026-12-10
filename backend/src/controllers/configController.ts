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
}
