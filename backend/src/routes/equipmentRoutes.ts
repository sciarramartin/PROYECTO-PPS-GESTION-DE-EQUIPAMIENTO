import { Router } from 'express';
import { EquipmentController } from '../controllers/equipmentController';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import { MaintenanceController } from '../controllers/maintenanceController';
import { PERMISOS } from '../config/permissions';

const router = Router();
const controller = new EquipmentController();

router.get('/', controller.getAll);
router.get('/meta', controller.getMeta);
router.get('/buscar', controller.search);
router.get('/:id', controller.getById);
// MNT-02: historial de órdenes de mantenimiento del equipo
// MNT-09: línea de tiempo completa del equipo (solo lectura: no hay rutas de escritura)
router.get('/:id/historial', authenticate, requireRole(PERMISOS.MANTENIMIENTO_CONSULTAR), controller.history);
router.get('/:id/mantenimientos', authenticate, requireRole(PERMISOS.MANTENIMIENTO_CONSULTAR), new MaintenanceController().byEquipment);

router.post('/', authenticate, requireRole(['ADMIN']), controller.create);
router.put('/:id', authenticate, requireRole(['ADMIN']), controller.update);
router.patch('/:id/baja', authenticate, requireRole(['ADMIN']), controller.softDelete);
router.patch('/:id/reactivar', authenticate, requireRole(['ADMIN']), controller.restore);
router.delete('/:id', authenticate, requireRole(['ADMIN']), controller.hardDelete);

export default router;
