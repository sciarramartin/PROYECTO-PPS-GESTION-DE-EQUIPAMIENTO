import 'dotenv/config';
import { createApp } from './app';
import { logger } from './config/logger';
import { AlertService } from './services/alertService';

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET?.trim()) {
  logger.error('JWT_SECRET es obligatorio en producción. Configuralo en el entorno antes de iniciar.');
  process.exit(1);
}

const app = createApp();
const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  logger.info({ port: PORT }, 'SISTEMA DE GESTIÓN Y TRAZABILIDAD BIOMÉDICA (CPVS) iniciado');
});

// MNT-10 (#36): evaluador de alertas al iniciar y cada hora (sin push: se ven en la aplicación).
const alertas = new AlertService();
alertas.evaluarSeguro();
setInterval(() => alertas.evaluarSeguro(), 60 * 60 * 1000).unref();

export default app;
