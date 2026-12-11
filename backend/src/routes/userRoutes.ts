import { Router } from 'express';
import { UserController } from '../controllers/userController';
import { authenticate, requireRole } from '../middleware/authMiddleware';

const router = Router();
const controller = new UserController();

router.use(authenticate, requireRole(['ADMIN']));

router.get('/roles', controller.getRoles);
router.get('/', controller.getAll);
router.post('/', controller.create);
router.put('/:id', controller.update);
router.patch('/:id/estado', controller.toggleStatus);

export default router;
