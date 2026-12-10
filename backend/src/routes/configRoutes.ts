import { Router } from 'express';
import { ConfigController } from '../controllers/configController';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import { PERMISOS } from '../config/permissions';

const router = Router();
const controller = new ConfigController();

router.get('/publica', controller.getPublic);
// MNT-27 (#53): edición desde el Backoffice (solo ADMIN), con auditoría
router.get('/', authenticate, requireRole(PERMISOS.BACKOFFICE), controller.getAll);
router.put('/:clave', authenticate, requireRole(PERMISOS.BACKOFFICE), controller.update);

export default router;
