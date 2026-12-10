import { Request, Response, NextFunction } from 'express';
import { ReportService } from '../services/reportService';

export class ReportController {
  private service = new ReportService();

  /** MNT-13 (#39): GET /api/reportes/planilla-ministerial?formato=json|xlsx&servicio=&sede=&incluir_bajas=1 */
  planilla = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { formato, servicio, sede, incluir_bajas } = req.query;
      const fmt = formato ? String(formato).toLowerCase() : 'json';
      if (fmt !== 'json' && fmt !== 'xlsx') {
        res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Formato inválido. Permitidos: json, xlsx.' });
        return;
      }
      const items = this.service.planilla({
        servicio: servicio ? Number(servicio) : undefined,
        sede: sede ? Number(sede) : undefined,
        incluir_bajas: incluir_bajas === '1' || incluir_bajas === 'true',
      });
      if (fmt === 'xlsx') {
        const buf = this.service.planillaXlsx(items);
        const fecha = new Date().toISOString().slice(0, 10);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="planilla-ministerial-${fecha}.xlsx"`);
        res.send(buf);
        return;
      }
      res.json({ success: true, count: items.length, generado_el: new Date().toISOString(), data: items });
    } catch (error) {
      next(error);
    }
  };

  /** MNT-12 (#38): GET /api/reportes/habilitacion */
  habilitacion = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      res.json({ success: true, data: this.service.habilitacion() });
    } catch (error) {
      next(error);
    }
  };
}
