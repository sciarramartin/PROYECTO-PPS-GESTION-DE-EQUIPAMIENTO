import { Request, Response, NextFunction } from 'express';
import { LocationService } from '../services/locationService';
import { NotFoundError } from '../errors/AppError';

export class LocationController {
  private service = new LocationService();

  getAll = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { tipo, sucursal_id } = req.query;
      const locations = this.service.getAllLocations({
        tipo: tipo as string | undefined,
        sucursal_id: sucursal_id ? Number(sucursal_id) : undefined,
      });
      res.json({ success: true, count: locations.length, data: locations });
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
}
