import { Router } from 'express';
import { MaintenanceController } from '../controllers/maintenanceController';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import { PERMISOS } from '../config/permissions';
import { evaluateAlertsAfterWrite } from './alertRoutes';

const router = Router();
const controller = new MaintenanceController();

router.use(authenticate);
// MNT-10: cada operación sobre órdenes reevalúa las alertas de taller y serie.
router.use(evaluateAlertsAfterWrite);

router.get('/', requireRole(PERMISOS.MANTENIMIENTO_CONSULTAR), controller.list);
router.get('/catalogo-fallas', controller.failureCatalog);
router.post('/falla', requireRole(PERMISOS.MANTENIMIENTO_REPORTAR_FALLA), controller.reportFailure);
router.get('/:id', requireRole(PERMISOS.MANTENIMIENTO_CONSULTAR), controller.getById);
router.post('/:id/derivar', requireRole(PERMISOS.MANTENIMIENTO_DERIVAR), controller.derive);
router.post('/:id/recibir', requireRole(PERMISOS.MANTENIMIENTO_RECIBIR_CERRAR), controller.receive);
router.patch('/:id', requireRole(PERMISOS.MANTENIMIENTO_RECIBIR_CERRAR), controller.patch);
router.post('/:id/reclamar', requireRole(PERMISOS.MANTENIMIENTO_DERIVAR), controller.claim);
router.post('/:id/anular', requireRole(PERMISOS.MANTENIMIENTO_DERIVAR), controller.cancel);

export default router;
