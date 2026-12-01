import { Request, Response, NextFunction } from 'express';
import { AppError } from '../errors/AppError';
import { logger } from '../config/logger';

export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction): void {
  const correlationId = req.correlationId || 'unknown';
  const instance = req.originalUrl;

  if (err instanceof AppError) {
    logger.warn(
      { correlationId, code: err.code, statusCode: err.statusCode, path: instance },
      err.message
    );
    res.status(err.statusCode).json({
      success: false,
      type: `https://cpvs.local/errors/${err.code}`,
      title: err.title,
      status: err.statusCode,
      detail: err.message,
      instance,
      code: err.code,
      message: err.message,
      retryable: err.retryable,
      correlationId,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  // Error de JSON malformado en el body
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err)) {
    res.status(400).json({
      success: false,
      type: 'https://cpvs.local/errors/INVALID_JSON',
      title: 'JSON inválido',
      status: 400,
      detail: 'El cuerpo de la petición no es un JSON válido.',
      instance,
      code: 'INVALID_JSON',
      message: 'El cuerpo de la petición no es un JSON válido.',
      retryable: false,
      correlationId,
    });
    return;
  }

  // Errores de restricciones SQLite (UNIQUE / FOREIGN KEY / CHECK)
  const msg = String(err?.message || '');
  if (msg.includes('UNIQUE constraint failed')) {
    res.status(409).json({
      success: false,
      type: 'https://cpvs.local/errors/DUPLICATE_KEY',
      title: 'Registro duplicado',
      status: 409,
      detail: 'Ya existe un registro con ese identificador único (serie, QR o usuario).',
      instance,
      code: 'DUPLICATE_KEY',
      message: 'Ya existe un registro con ese identificador único (serie, QR o usuario).',
      retryable: false,
      correlationId,
    });
    return;
  }

  if (msg.includes('FOREIGN KEY constraint failed')) {
    res.status(409).json({
      success: false,
      type: 'https://cpvs.local/errors/REFERENTIAL_INTEGRITY',
      title: 'Conflicto de integridad referencial',
      status: 409,
      detail: 'La operación viola una referencia activa o requerida con otro registro.',
      instance,
      code: 'REFERENTIAL_INTEGRITY',
      message: 'La operación viola una referencia activa o requerida con otro registro.',
      retryable: false,
      correlationId,
    });
    return;
  }

  logger.error({ err, correlationId, path: instance }, 'Unhandled error in API');
  res.status(500).json({
    success: false,
    type: 'https://cpvs.local/errors/INTERNAL_ERROR',
    title: 'Error interno del servidor',
    status: 500,
    detail: 'Ocurrió un error inesperado al procesar la operación.',
    instance,
    code: 'INTERNAL_ERROR',
    message: msg || 'Ocurrió un error inesperado al procesar la operación.',
    retryable: true,
    correlationId,
  });
}
