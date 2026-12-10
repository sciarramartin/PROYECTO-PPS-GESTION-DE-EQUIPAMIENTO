import { Router } from 'express';
import { ReportController } from '../controllers/reportController';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import { PERMISOS } from '../config/permissions';

const router = Router();
const controller = new ReportController();

router.use(authenticate, requireRole(PERMISOS.REPORTES_GESTION));

router.get('/habilitacion', controller.habilitacion);
router.get('/planilla-ministerial', controller.planilla);

export default router;
