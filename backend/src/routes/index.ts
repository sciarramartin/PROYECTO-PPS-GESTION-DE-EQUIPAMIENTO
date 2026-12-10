import { Router } from 'express';
import equipmentRoutes from './equipmentRoutes';
import locationRoutes from './locationRoutes';
import dashboardRoutes from './dashboardRoutes';
import movementRoutes from './movementRoutes';
import auditRoutes from './auditRoutes';
import authRoutes from './authRoutes';
import articleRoutes from './articleRoutes';
import userRoutes from './userRoutes';
import equipmentTypeRoutes from './equipmentTypeRoutes';
import configRoutes from './configRoutes';
import maintenanceRoutes from './maintenanceRoutes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/equipos', equipmentRoutes);
router.use('/articulos', articleRoutes);
router.use('/tipos-equipo', equipmentTypeRoutes);
router.use('/usuarios', userRoutes);
router.use('/ubicaciones', locationRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/movimientos', movementRoutes);
router.use('/auditoria', auditRoutes);
router.use('/configuracion', configRoutes);
router.use('/mantenimientos', maintenanceRoutes);

export default router;
