import { Router } from 'express';
import { AuditController } from '../controllers/auditController';
import { authenticate, requireRole } from '../middleware/authMiddleware';

const router = Router();
const controller = new AuditController();

router.get('/', authenticate, requireRole(['ADMIN']), controller.getAll);

export default router;
