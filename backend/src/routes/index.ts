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
import alertRoutes from './alertRoutes';
import reportRoutes from './reportRoutes';
import providerRoutes from './providerRoutes';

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
router.use('/alertas', alertRoutes);
router.use('/reportes', reportRoutes);
router.use('/proveedores', providerRoutes);

export default router;
