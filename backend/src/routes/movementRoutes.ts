import { Router } from 'express';
import { MovementController } from '../controllers/movementController';
import { optionalAuth } from '../middleware/authMiddleware';

const router = Router();
const controller = new MovementController();

router.post('/prestamo', optionalAuth, controller.createLoan);
router.post('/retorno', optionalAuth, controller.createReturn);
router.get('/activos', controller.getActive);
router.get('/historial', controller.getHistory);
router.get('/equipo/:id', controller.getByEquipment);

export default router;
