import { Request, Response, NextFunction } from 'express';
import { ReportService } from '../services/reportService';

export class ReportController {
  private service = new ReportService();

  /** MNT-12 (#38): GET /api/reportes/habilitacion */
  habilitacion = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      res.json({ success: true, data: this.service.habilitacion() });
    } catch (error) {
      next(error);
    }
  };
}
