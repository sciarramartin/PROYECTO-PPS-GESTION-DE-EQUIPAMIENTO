import 'dotenv/config';
import { createApp } from './app';
import { logger } from './config/logger';

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET?.trim()) {
  logger.error('JWT_SECRET es obligatorio en producción. Configuralo en el entorno antes de iniciar.');
  process.exit(1);
}

const app = createApp();
const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  logger.info({ port: PORT }, 'SISTEMA DE GESTIÓN Y TRAZABILIDAD BIOMÉDICA (CPVS) iniciado');
});

export default app;
