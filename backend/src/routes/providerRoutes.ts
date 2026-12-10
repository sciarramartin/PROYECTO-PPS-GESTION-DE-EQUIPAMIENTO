import { Router } from 'express';
import { ProviderController } from '../controllers/providerController';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import { PERMISOS } from '../config/permissions';

const router = Router();
const controller = new ProviderController();

router.use(authenticate);

// MNT-25 (#51): lectura para los roles operativos; ABM solo ADMIN.
router.get('/', requireRole(PERMISOS.MANTENIMIENTO_CONSULTAR), controller.list);
router.get('/:id', requireRole(PERMISOS.MANTENIMIENTO_CONSULTAR), controller.getById);
router.post('/', requireRole(PERMISOS.BACKOFFICE), controller.create);
router.put('/:id', requireRole(PERMISOS.BACKOFFICE), controller.update);
router.patch('/:id/estado', requireRole(PERMISOS.BACKOFFICE), controller.setActive);
router.delete('/:id', requireRole(PERMISOS.BACKOFFICE), controller.delete);

export default router;
