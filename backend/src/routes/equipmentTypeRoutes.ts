import { Router } from 'express';
import { EquipmentTypeController } from '../controllers/equipmentTypeController';
import { authenticate, requireRole } from '../middleware/authMiddleware';

const router = Router();
const controller = new EquipmentTypeController();

router.get('/', controller.getAll);
router.post('/', authenticate, requireRole(['ADMIN']), controller.create);
router.put('/:codigo', authenticate, requireRole(['ADMIN']), controller.update);
router.patch('/:codigo/estado', authenticate, requireRole(['ADMIN']), controller.toggleStatus);
router.delete('/:codigo', authenticate, requireRole(['ADMIN']), controller.hardDelete);

export default router;
