import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();
const controller = new AuthController();

router.post('/login', controller.login);
router.get('/me', authenticate, controller.me);

export default router;
