import { Router } from 'express';
import { LocationController } from '../controllers/locationController';
import { authenticate, requireRole } from '../middleware/authMiddleware';

const router = Router();
const controller = new LocationController();

router.get('/', controller.getAll);
router.get('/sucursales', controller.getBranches);
router.post('/sucursales', authenticate, requireRole(['ADMIN']), controller.createBranch);
router.put('/sucursales/:id', authenticate, requireRole(['ADMIN']), controller.updateBranch);
router.patch('/sucursales/:id/estado', authenticate, requireRole(['ADMIN']), controller.toggleBranchStatus);
router.delete('/sucursales/:id', authenticate, requireRole(['ADMIN']), controller.hardDeleteBranch);
router.get('/:id', controller.getById);

router.post('/', authenticate, requireRole(['ADMIN']), controller.create);
router.put('/:id', authenticate, requireRole(['ADMIN']), controller.update);
router.patch('/:id/estado', authenticate, requireRole(['ADMIN']), controller.toggleStatus);
router.delete('/:id', authenticate, requireRole(['ADMIN']), controller.hardDelete);

export default router;
