import { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { logger } from '../config/logger';

declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
    }
  }
}

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-correlation-id');
  const correlationId = incomingId && incomingId.trim() !== '' ? incomingId.trim() : crypto.randomUUID();

  req.correlationId = correlationId;
  res.setHeader('x-correlation-id', correlationId);

  const startedAt = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    logger.info(
      {
        correlationId,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs,
      },
      'HTTP request completed'
    );
  });

  next();
}
