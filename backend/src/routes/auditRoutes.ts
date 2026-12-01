import { Router } from 'express';
import { AuditController } from '../controllers/auditController';

const router = Router();
const controller = new AuditController();

router.get('/', controller.getAll);

export default router;
