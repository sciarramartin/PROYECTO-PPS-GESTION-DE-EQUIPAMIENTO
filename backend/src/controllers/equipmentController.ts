import { Request, Response, NextFunction } from 'express';
import { EquipmentService } from '../services/equipmentService';
import { NotFoundError } from '../errors/AppError';

export class EquipmentController {
  private service = new EquipmentService();

  getAll = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { estado, categoria, deposito_id } = req.query;
      const filters = {
        estado: estado as string | undefined,
        categoria: categoria as string | undefined,
        deposito_id: deposito_id ? Number(deposito_id) : undefined,
      };
      const equipment = this.service.getAllEquipment(filters);
      res.json({ success: true, count: equipment.length, data: equipment });
    } catch (error) {
      next(error);
    }
  };

  getById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const item = this.service.getEquipmentById(id);
      if (!item) {
        throw NotFoundError('Equipo biomédico no encontrado');
      }
      res.json({ success: true, data: item });
    } catch (error) {
      next(error);
    }
  };

  search = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const query = (req.query.q as string) || '';
      const results = this.service.searchEquipment(query);
      res.json({ success: true, count: results.length, data: results });
    } catch (error) {
      next(error);
    }
  };
}
