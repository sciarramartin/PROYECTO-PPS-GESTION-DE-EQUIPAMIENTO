import { Request, Response, NextFunction } from 'express';
import { AlertService } from '../services/alertService';

/** MNT-10 (#36): alertas operativas por usuario. */
export class AlertController {
  private service = new AlertService();

  list = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { solo_no_leidas, incluir_resueltas, limit, offset } = req.query;
      const result = this.service.list(req.user, {
        soloNoLeidas: solo_no_leidas === '1' || solo_no_leidas === 'true',
        incluirResueltas: incluir_resueltas === '1' || incluir_resueltas === 'true',
        limit: limit !== undefined ? Number(limit) : undefined,
        offset: offset !== undefined ? Number(offset) : undefined,
      });
      res.json({ success: true, count: result.data.length, no_leidas: result.no_leidas, data: result.data });
    } catch (error) {
      next(error);
    }
  };

  markRead = (req: Request, res: Response, next: NextFunction): void => {
    try {
      this.service.markRead(Number(req.params.id), req.user);
      res.json({ success: true, message: 'Alerta marcada como leída.' });
    } catch (error) {
      next(error);
    }
  };

  markAllRead = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const n = this.service.markAllRead(req.user);
      res.json({ success: true, message: `${n} alertas marcadas como leídas.`, count: n });
    } catch (error) {
      next(error);
    }
  };
}
