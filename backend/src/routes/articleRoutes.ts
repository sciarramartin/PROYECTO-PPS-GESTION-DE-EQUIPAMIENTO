import { Router } from 'express';
import { ArticleController } from '../controllers/articleController';
import { authenticate, requireRole } from '../middleware/authMiddleware';

const router = Router();
const controller = new ArticleController();

router.get('/', controller.getAll);
router.get('/:id', controller.getById);

router.post('/', authenticate, requireRole(['ADMIN']), controller.create);
router.put('/:id', authenticate, requireRole(['ADMIN']), controller.update);
router.patch('/:id/estado', authenticate, requireRole(['ADMIN']), controller.toggleStatus);
router.delete('/:id', authenticate, requireRole(['ADMIN']), controller.hardDelete);

export default router;
