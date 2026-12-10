import { Request, Response, NextFunction } from 'express';
import { ProviderService } from '../services/providerService';

/** MNT-25 (#51): /api/proveedores */
export class ProviderController {
  private service = new ProviderService();

  list = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const incluir = req.query.incluir_inactivos === '1' || req.query.incluir_inactivos === 'true';
      const data = this.service.list(incluir && req.user?.rol === 'ADMIN');
      res.json({ success: true, count: data.length, data });
    } catch (error) {
      next(error);
    }
  };

  getById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      res.json({ success: true, data: this.service.get(Number(req.params.id)) });
    } catch (error) {
      next(error);
    }
  };

  create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.create(req.body || {}, req.user, req.correlationId);
      res.status(201).json({ success: true, message: `Proveedor "${data.nombre}" creado.`, data });
    } catch (error) {
      next(error);
    }
  };

  update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.update(Number(req.params.id), req.body || {}, req.user, req.correlationId);
      res.json({ success: true, message: `Proveedor "${data.nombre}" actualizado.`, data });
    } catch (error) {
      next(error);
    }
  };

  setActive = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const activo = req.body?.activo === true || req.body?.activo === 1 || req.body?.activo === '1';
      const data = this.service.setActive(Number(req.params.id), activo, req.user, req.correlationId);
      res.json({ success: true, message: `Proveedor "${data.nombre}" ${activo ? 'reactivado' : 'dado de baja'}.`, data });
    } catch (error) {
      next(error);
    }
  };

  delete = (req: Request, res: Response, next: NextFunction): void => {
    try {
      this.service.delete(Number(req.params.id), req.user, req.correlationId);
      res.json({ success: true, message: 'Proveedor eliminado.' });
    } catch (error) {
      next(error);
    }
  };
}
