import { Request, Response, NextFunction } from 'express';
import { EquipmentTypeService } from '../services/equipmentTypeService';

export class EquipmentTypeController {
  private service = new EquipmentTypeService();

  getAll = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const incluirInactivos = req.query.incluir_inactivos === 'true' || req.query.incluir_inactivos === '1';
      const items = this.service.getAll(incluirInactivos);
      res.json({ success: true, count: items.length, data: items });
    } catch (error) {
      next(error);
    }
  };

  create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const created = this.service.create(req.body, req.user, req.correlationId);
      res.status(201).json({
        success: true,
        message: `Tipo de equipo "${created.nombre}" creado correctamente.`,
        data: created,
      });
    } catch (error) {
      next(error);
    }
  };

  update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const updated = this.service.update(req.params.codigo, req.body, req.user, req.correlationId);
      res.json({
        success: true,
        message: `Tipo de equipo "${updated.nombre}" actualizado.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  toggleStatus = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const activo = Boolean(req.body?.activo);
      const updated = this.service.toggleStatus(req.params.codigo, activo, req.user, req.correlationId);
      res.json({
        success: true,
        message: updated.activo ? `Tipo "${updated.nombre}" activado.` : `Tipo "${updated.nombre}" desactivado.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  hardDelete = (req: Request, res: Response, next: NextFunction): void => {
    try {
      this.service.hardDelete(req.params.codigo, req.user, req.correlationId);
      res.json({ success: true, message: 'Tipo de equipo eliminado definitivamente.' });
    } catch (error) {
      next(error);
    }
  };
}
