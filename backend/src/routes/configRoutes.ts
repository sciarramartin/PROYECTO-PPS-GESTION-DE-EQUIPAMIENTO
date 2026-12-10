import { Router } from 'express';
import { ConfigController } from '../controllers/configController';

const router = Router();
const controller = new ConfigController();

router.get('/publica', controller.getPublic);

export default router;
