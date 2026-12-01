import express from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import routes from './routes';
import { requestContext } from './middleware/requestContext';
import { errorHandler } from './middleware/errorHandler';
import { db } from './config/database';
import { openApiSpec } from './docs/openapi';

export function createApp() {
  const app = express();

  const allowedOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
    : '*';

  app.use(
    cors({
      origin: allowedOrigins,
      exposedHeaders: ['x-correlation-id'],
    })
  );
  app.use(express.json());
  app.use(requestContext);

  // Contrato vivo OpenAPI 3.1 y Swagger UI
  app.get('/docs.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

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
