export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly title: string;
  public readonly retryable: boolean;
  public readonly details?: unknown;

  constructor(options: {
    statusCode: number;
    code: string;
    title: string;
    message: string;
    retryable?: boolean;
    details?: unknown;
  }) {
    super(options.message);
    this.name = 'AppError';
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.title = options.title;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
  }
}

export const BadRequestError = (message: string, details?: unknown, code = 'VALIDATION_ERROR') =>
  new AppError({
    statusCode: 400,
    code,
    title: 'Solicitud inválida',
    message,
    retryable: false,
    details,
  });

export const UnauthorizedError = (message = 'Autenticación requerida o token inválido.') =>
  new AppError({
    statusCode: 401,
    code: 'UNAUTHORIZED',
    title: 'No autenticado',
    message,
    retryable: false,
  });

export const ForbiddenError = (message = 'No posee permisos suficientes para esta operación.') =>
  new AppError({
    statusCode: 403,
    code: 'FORBIDDEN',
    title: 'Acceso denegado',
    message,
    retryable: false,
  });

export const NotFoundError = (message = 'Recurso no encontrado.') =>
  new AppError({
    statusCode: 404,
    code: 'NOT_FOUND',
    title: 'Recurso no encontrado',
    message,
    retryable: false,
  });

export const ConflictError = (message: string, details?: unknown, code = 'CONFLICT') =>
  new AppError({
    statusCode: 409,
    code,
    title: 'Conflicto de integridad',
    message,
    retryable: false,
    details,
  });
