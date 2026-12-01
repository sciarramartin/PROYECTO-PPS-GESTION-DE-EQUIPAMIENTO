import { Request, Response, NextFunction } from 'express';
import { AuditService } from '../services/auditService';

export class AuditController {
  private service = new AuditService();

  getAll = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { entidad, accion, limit } = req.query;
      const logs = this.service.getLogs({
        entidad: entidad ? String(entidad) : undefined,
        accion: accion ? String(accion) : undefined,
        limit: limit ? Number(limit) : undefined,
      });
      res.json({ success: true, count: logs.length, data: logs });
    } catch (error) {
      next(error);
    }
  };
}
