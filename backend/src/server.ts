import dotenv from 'dotenv';
import { createApp } from './app';
import { logger } from './config/logger';

dotenv.config();

const app = createApp();
const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  logger.info({ port: PORT }, 'SISTEMA DE GESTIÓN Y TRAZABILIDAD BIOMÉDICA (CPVS) iniciado');
});

export default app;
