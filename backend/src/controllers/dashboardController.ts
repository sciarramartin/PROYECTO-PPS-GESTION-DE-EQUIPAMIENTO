import { Request, Response, NextFunction } from 'express';
import { DashboardService } from '../services/dashboardService';

export class DashboardController {
  private service = new DashboardService();

  getSummary = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const summary = this.service.getDashboardSummary();
      res.json({ success: true, data: summary });
    } catch (error) {
      next(error);
    }
  };
}
