import { Request, Response, NextFunction } from 'express';
import { LocationService } from '../services/locationService';
import { NotFoundError } from '../errors/AppError';

export class LocationController {
  private service = new LocationService();

  getAll = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { tipo, sucursal_id, incluir_inactivos } = req.query;
      const locations = this.service.getAllLocations({
        tipo: tipo as string | undefined,
        sucursal_id: sucursal_id ? Number(sucursal_id) : undefined,
        incluir_inactivos: incluir_inactivos === 'true' || incluir_inactivos === '1',
      });
      res.json({ success: true, count: locations.length, data: locations });
    } catch (error) {
      next(error);
    }
  };

  getBranches = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const incluirInactivas = req.query.incluir_inactivas === 'true' || req.query.incluir_inactivas === '1';
      const branches = this.service.getBranches(incluirInactivas);
      res.json({ success: true, count: branches.length, data: branches });
    } catch (error) {
      next(error);
    }
  };

  createBranch = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const created = this.service.createBranch(req.body, req.user, req.correlationId);
      res.status(201).json({
        success: true,
        message: `Sede "${created.nombre}" creada correctamente.`,
        data: created,
      });
    } catch (error) {
      next(error);
    }
  };

  updateBranch = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const updated = this.service.updateBranch(Number(req.params.id), req.body, req.user, req.correlationId);
      res.json({
        success: true,
        message: `Sede "${updated.nombre}" actualizada.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  toggleBranchStatus = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const updated = this.service.toggleBranchStatus(
        Number(req.params.id),
        Boolean(req.body?.activo),
        req.user,
        req.correlationId
      );
      res.json({
        success: true,
        message: updated.activo ? `Sede "${updated.nombre}" activada.` : `Sede "${updated.nombre}" desactivada.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  hardDeleteBranch = (req: Request, res: Response, next: NextFunction): void => {
    try {
      this.service.hardDeleteBranch(Number(req.params.id), req.user, req.correlationId);
      res.json({ success: true, message: 'Sede eliminada definitivamente.' });
    } catch (error) {
      next(error);
    }
  };

  getById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const item = this.service.getLocationById(id);
      if (!item) {
        throw NotFoundError('Ubicación no encontrada');
      }
      res.json({ success: true, data: item });
    } catch (error) {
      next(error);
    }
  };

  create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const created = this.service.createLocation(req.body, req.user, req.correlationId);
      res.status(201).json({
        success: true,
        message: `Ubicación "${created.nombre}" creada correctamente.`,
        data: created,
      });
    } catch (error) {
      next(error);
    }
  };

  update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const updated = this.service.updateLocation(id, req.body, req.user, req.correlationId);
      res.json({
        success: true,
        message: `Ubicación "${updated.nombre}" actualizada correctamente.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  toggleStatus = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const activo = Boolean(req.body?.activo);
      const updated = this.service.toggleLocationStatus(id, activo, req.user, req.correlationId);
      res.json({
        success: true,
        message: updated.activo
          ? `Ubicación "${updated.nombre}" reactivada.`
          : `Ubicación "${updated.nombre}" desactivada.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  hardDelete = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      this.service.hardDeleteLocation(id, req.user, req.correlationId);
      res.json({
        success: true,
        message: 'Ubicación eliminada definitivamente.',
      });
    } catch (error) {
      next(error);
    }
  };
}
