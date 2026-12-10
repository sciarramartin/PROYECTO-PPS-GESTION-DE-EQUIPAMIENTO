import { Request, Response, NextFunction } from 'express';
import { MaintenanceService, FALLAS_CATALOGO } from '../services/maintenanceService';
import { EquipmentService } from '../services/equipmentService';

/** MNT-02 (#28): API REST de órdenes de mantenimiento. */
export class MaintenanceController {
  private service = new MaintenanceService();

  failureCatalog = (_req: Request, res: Response): void => {
    res.json({
      success: true,
      data: Object.entries(FALLAS_CATALOGO).map(([codigo, v]) => ({ codigo, ...v })),
    });
  };

  list = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { estado, tipo_taller, id_equipo, remito, folio, serie, antiguedad_min, semaforo, servicio, orden, limit, offset, id_proveedor } =
        req.query;
      const data = this.service.list({
        estado: estado ? String(estado) : undefined,
        tipo_taller: tipo_taller ? String(tipo_taller) : undefined,
        id_equipo: id_equipo ? Number(id_equipo) : undefined,
        remito: remito ? String(remito) : undefined,
        folio: folio ? String(folio) : undefined,
        serie: serie ? String(serie) : undefined,
        antiguedad_min: antiguedad_min !== undefined ? Number(antiguedad_min) : undefined,
        semaforo: semaforo ? String(semaforo) : undefined,
        deposito_id: servicio ? Number(servicio) : undefined,
        orden: orden ? String(orden) : undefined,
        id_proveedor: id_proveedor ? Number(id_proveedor) : undefined,
        limit: limit ? Number(limit) : undefined,
        offset: offset ? Number(offset) : undefined,
      });
      res.json({ success: true, count: data.length, data });
    } catch (error) {
      next(error);
    }
  };

  getById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      res.json({ success: true, data: this.service.getById(Number(req.params.id)) });
    } catch (error) {
      next(error);
    }
  };

  byEquipment = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.listByEquipment(Number(req.params.id));
      res.json({ success: true, count: data.length, data });
    } catch (error) {
      next(error);
    }
  };

  reportFailure = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.reportFailure(req.body || {}, req.user, req.correlationId);
      const equipo = new EquipmentService().getEquipmentById(data.id_equipo);
      res.status(201).json({
        success: true,
        message: `Falla reportada: el equipo quedó bloqueado (orden #${data.id_mantenimiento}).`,
        correlationId: req.correlationId,
        data,
        equipo,
      });
    } catch (error) {
      next(error);
    }
  };

  derive = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.derive(Number(req.params.id), req.body || {}, req.user, req.correlationId);
      res.json({ success: true, message: `Orden #${data.id_mantenimiento} derivada a taller ${data.tipo_taller}.`, data });
    } catch (error) {
      next(error);
    }
  };

  receive = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.receive(Number(req.params.id), req.body || {}, req.user, req.correlationId);
      res.json({ success: true, message: `Orden #${data.id_mantenimiento} cerrada: ${data.resultado}.`, data });
    } catch (error) {
      next(error);
    }
  };

  patch = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.patch(Number(req.params.id), req.body || {}, req.user, req.correlationId);
      res.json({ success: true, message: `Orden #${data.id_mantenimiento} actualizada.`, data });
    } catch (error) {
      next(error);
    }
  };

  /** MNT-08 (#34): reclamo al taller o al proveedor con fecha y nota. */
  claim = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.claim(Number(req.params.id), req.body?.nota, req.user, req.correlationId);
      res.json({ success: true, message: `Reclamo registrado en la orden #${data.id_mantenimiento}.`, data });
    } catch (error) {
      next(error);
    }
  };

  cancel = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.cancel(Number(req.params.id), req.body?.motivo, req.user, req.correlationId);
      res.json({ success: true, message: `Orden #${data.id_mantenimiento} anulada.`, data });
    } catch (error) {
      next(error);
    }
  };
}
