import { Request, Response, NextFunction } from 'express';
import { EquipmentService } from '../services/equipmentService';
import { EquipmentHistoryService } from '../services/equipmentHistoryService';
import { BadRequestError, NotFoundError } from '../errors/AppError';

export class EquipmentController {
  private service = new EquipmentService();

  getAll = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { estado, categoria, deposito_id, incluir_baja, habilitado } = req.query;
      if (habilitado !== undefined && habilitado !== '0' && habilitado !== '1') {
        throw BadRequestError('El parámetro habilitado debe ser 1 (habilitados) o 0 (en trámite).');
      }
      const filters = {
        habilitado: habilitado === '1' ? (1 as const) : habilitado === '0' ? (0 as const) : undefined,
        estado: estado as string | undefined,
        categoria: categoria as string | undefined,
        deposito_id: deposito_id ? Number(deposito_id) : undefined,
        incluir_baja: incluir_baja === 'true' || incluir_baja === '1',
      };
      const equipment = this.service.getAllEquipment(filters);
      res.json({ success: true, count: equipment.length, data: equipment });
    } catch (error) {
      next(error);
    }
  };

  getMeta = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const meta = this.service.getMeta();
      res.json({ success: true, data: meta });
    } catch (error) {
      next(error);
    }
  };

  /** MNT-09 (#35): línea de tiempo del equipo (solo lectura, paginada). */
  history = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { categoria, limit, offset, orden } = req.query;
      const result = new EquipmentHistoryService().getHistory(Number(req.params.id), {
        categoria: categoria ? String(categoria) : undefined,
        limit: limit !== undefined ? Number(limit) : undefined,
        offset: offset !== undefined ? Number(offset) : undefined,
        orden: orden ? String(orden) : undefined,
      });
      res.json({ success: true, ...result });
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

  create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const created = this.service.createEquipment(req.body, req.user, req.correlationId);
      res.status(201).json({
        success: true,
        message: `Equipo ${created.numero_serie} registrado exitosamente.`,
        data: created,
      });
    } catch (error) {
      next(error);
    }
  };

  update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const updated = this.service.updateEquipment(id, req.body, req.user, req.correlationId);
      res.json({
        success: true,
        message: `Equipo ${updated.numero_serie} actualizado exitosamente.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  softDelete = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const { motivo } = req.body || {};
      const updated = this.service.softDeleteEquipment(id, motivo, req.user, req.correlationId);
      res.json({
        success: true,
        message: `Baja patrimonial registrada para el equipo ${updated.numero_serie}.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  restore = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const restored = this.service.restoreEquipment(id, req.user, req.correlationId);
      res.json({
        success: true,
        message: `Equipo ${restored.numero_serie} reactivado como DISPONIBLE.`,
        data: restored,
      });
    } catch (error) {
      next(error);
    }
  };

  hardDelete = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      this.service.hardDeleteEquipment(id, req.user, req.correlationId);
      res.json({
        success: true,
        message: 'Equipo eliminado definitivamente del inventario.',
      });
    } catch (error) {
      next(error);
    }
  };
}
