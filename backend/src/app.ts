import express from 'express';
import cors from 'cors';
import routes from './routes';
import { requestContext } from './middleware/requestContext';
import { errorHandler } from './middleware/errorHandler';
import { db } from './config/database';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: '*',
      exposedHeaders: ['x-correlation-id'],
    })
  );
  app.use(express.json());
  app.use(requestContext);

  app.use('/api', routes);

  app.get('/health', (_req, res) => {
    let dbHealthy = false;
    try {
      const row = db.queryOne<{ ok: number }>('SELECT 1 AS ok');
      dbHealthy = row?.ok === 1;
    } catch {
      dbHealthy = false;
    }

    res.status(dbHealthy ? 200 : 503).json({
      status: dbHealthy ? 'OK' : 'DEGRADED',
      service: 'CPVS - API Gestión de Equipamiento Biomédico',
      institution: 'Clínica Privada Vélez Sarsfield',
      database: dbHealthy ? 'connected' : 'error',
      timestamp: new Date().toISOString(),
    });
  });

  app.use(errorHandler);

  return app;
}
