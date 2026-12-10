import { NextFunction, Request, Response, Router } from 'express';
import { AlertController } from '../controllers/alertController';
import { authenticate } from '../middleware/authMiddleware';
import { AlertService } from '../services/alertService';

const router = Router();
const controller = new AlertController();

router.use(authenticate);

// MNT-10 (#36): cada usuario ve las alertas de su rol; leerlas no las resuelve.
router.get('/', controller.list);
router.post('/leer-todas', controller.markAllRead);
router.post('/:id/leer', controller.markRead);

export default router;

/**
 * Reevalúa las alertas cuando termina una operación de escritura (préstamo,
 * retorno, falla, derivación, recepción...). También corre si la operación
 * respondió con error de negocio: p. ej. el intento con otra serie (409)
 * marca la inconsistencia y debe generar su alerta.
 */
export function evaluateAlertsAfterWrite(req: Request, res: Response, next: NextFunction): void {
  if (req.method !== 'GET') {
    res.on('finish', () => {
      if (res.statusCode < 500) new AlertService().evaluarSeguro();
    });
  }
  next();
}
