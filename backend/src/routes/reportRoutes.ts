import { Router } from 'express';
import { ReportController } from '../controllers/reportController';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import { PERMISOS } from '../config/permissions';

const router = Router();
const controller = new ReportController();

router.use(authenticate);

// MNT-14: calidad de datos (consulta y regularización solo ADMIN)
router.get('/calidad-datos', requireRole(PERMISOS.BACKOFFICE), controller.calidadDatos);
router.put('/calidad-datos/:id_equipo/:tipo', requireRole(PERMISOS.BACKOFFICE), controller.guardarRevision);

router.use(requireRole(PERMISOS.REPORTES_GESTION));
router.get('/habilitacion', controller.habilitacion);
router.get('/planilla-ministerial', controller.planilla);

export default router;
