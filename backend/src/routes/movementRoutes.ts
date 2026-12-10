import { Router } from 'express';
import { MovementController } from '../controllers/movementController';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import { PERMISOS } from '../config/permissions';
import { evaluateAlertsAfterWrite } from './alertRoutes';

const router = Router();
const controller = new MovementController();

// MNT-10: cada préstamo o retorno reevalúa las alertas de retención.
router.use(evaluateAlertsAfterWrite);

// MNT-03 (#29): sin sesión no se registran movimientos (401) y el rol debe estar habilitado (403).
router.post('/prestamo', authenticate, requireRole(PERMISOS.MOVIMIENTOS_REGISTRAR), controller.createLoan);
router.post('/retorno', authenticate, requireRole(PERMISOS.MOVIMIENTOS_REGISTRAR), controller.createReturn);
// Reporte por turno: GET /api/movimientos?turno=NOCTURNO&desde=2026-12-01&hasta=2026-12-07
router.get('/', authenticate, requireRole(PERMISOS.MOVIMIENTOS_REPORTE_TURNOS), controller.getShiftReport);
router.get('/activos', controller.getActive);
router.get('/historial', controller.getHistory);
router.get('/equipo/:id', controller.getByEquipment);

export default router;
