import { Request, Response, NextFunction } from 'express';
import { MovementService } from '../services/movementService';
import { BadRequestError } from '../errors/AppError';
import { ConfigService } from '../services/configService';

export class MovementController {
  private service = new MovementService();
  private config = new ConfigService();

  createLoan = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { id_equipo, ubicacion_destino_id, observaciones, horas_retorno_estimado } = req.body;

      if (!id_equipo || !ubicacion_destino_id) {
        throw BadRequestError('Debe especificar el equipo y la ubicación de destino.');
      }

      const movement = this.service.registerLoan({
        id_equipo: Number(id_equipo),
        ubicacion_destino_id: Number(ubicacion_destino_id),
        // MNT-03: el usuario sale siempre de la sesión; se ignora cualquier usuario_id del cuerpo.
        usuario_id: req.user?.id_usuarios,
        observaciones: observaciones ? String(observaciones) : undefined,
        horas_retorno_estimado: horas_retorno_estimado ? Number(horas_retorno_estimado) : undefined,
      });

      res.status(201).json({
        success: true,
        message: 'Préstamo de equipo registrado exitosamente.',
        correlationId: req.correlationId,
        data: movement,
      });
    } catch (error) {
      next(error);
    }
  };

  createReturn = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { id_equipo, desinfeccion_realizada, observaciones, ubicacion_destino_id } = req.body;

      if (!id_equipo) {
        throw BadRequestError('Debe especificar el ID de equipo a reingresar.');
      }

      if (
        desinfeccion_realizada !== true &&
        desinfeccion_realizada !== 1 &&
        desinfeccion_realizada !== '1' &&
        desinfeccion_realizada !== 'true'
      ) {
        throw BadRequestError(
          `Protocolo de Bioseguridad: Se debe certificar la desinfección con producto ${this.config.getLt8Label()}.`
        );
      }

      const movement = this.service.registerReturn({
        id_equipo: Number(id_equipo),
        desinfeccion_realizada: true,
        ubicacion_destino_id: ubicacion_destino_id ? Number(ubicacion_destino_id) : undefined,
        // MNT-03: el usuario sale siempre de la sesión; se ignora cualquier usuario_id del cuerpo.
        usuario_id: req.user?.id_usuarios,
        observaciones: observaciones ? String(observaciones) : undefined,
      });

      res.status(200).json({
        success: true,
        message: `Reingreso de equipo y certificación ${this.config.getLt8Label()} registrados exitosamente.`,
        correlationId: req.correlationId,
        data: movement,
      });
    } catch (error) {
      next(error);
    }
  };

  getShiftReport = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { turno, desde, hasta, usuario_id } = req.query;
      const report = this.service.getShiftReport({
        turno: turno ? (String(turno).toUpperCase() as any) : undefined,
        desde: desde ? String(desde) : undefined,
        hasta: hasta ? String(hasta) : undefined,
        usuario_id: usuario_id ? Number(usuario_id) : undefined,
      });
      res.json({ success: true, count: report.eventos.length, data: report });
    } catch (error) {
      next(error);
    }
  };

  getActive = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const movements = this.service.getActiveMovements();
      res.json({
        success: true,
        count: movements.length,
        data: movements,
      });
    } catch (error) {
      next(error);
    }
  };

  getHistory = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { id_equipo, limit } = req.query;
      const history = this.service.getHistory(
        id_equipo ? Number(id_equipo) : undefined,
        limit ? Number(limit) : 50
      );
      res.json({
        success: true,
        count: history.length,
        data: history,
      });
    } catch (error) {
      next(error);
    }
  };

  getByEquipment = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = Number(req.params.id);
      const active = this.service.getActiveLoanByEquipment(id);
      res.json({
        success: true,
        data: active,
      });
    } catch (error) {
      next(error);
    }
  };
}
