import { Router } from 'express';
import { EquipmentController } from '../controllers/equipmentController';
import { authenticate, requireRole } from '../middleware/authMiddleware';

const router = Router();
const controller = new EquipmentController();

router.get('/', controller.getAll);
router.get('/meta', controller.getMeta);
router.get('/buscar', controller.search);
router.get('/:id', controller.getById);

router.post('/', authenticate, requireRole(['ADMIN']), controller.create);
router.put('/:id', authenticate, requireRole(['ADMIN']), controller.update);
router.patch('/:id/baja', authenticate, requireRole(['ADMIN']), controller.softDelete);
router.patch('/:id/reactivar', authenticate, requireRole(['ADMIN']), controller.restore);
router.delete('/:id', authenticate, requireRole(['ADMIN']), controller.hardDelete);

export default router;
