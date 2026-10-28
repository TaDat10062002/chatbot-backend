import type { ErrorRequestHandler, Request, Response } from 'express';
import { ZodError } from 'zod';
import {
  databaseErrorMetadata,
  errorMetadata,
  logger,
} from '@/infrastructure/logger/logger.js';
import { isAppError } from '@/shared/errors/app-error.js';
import { ERROR_CODES, type ErrorCode } from '@/shared/errors/error-codes.js';
import { isPostgrestError } from '@/shared/errors/is-pg-error.js';

interface ClientHttpError {
  status?: unknown;
  statusCode?: unknown;
  type?: unknown;
}

interface ErrorBody {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
  };
  requestId: string;
}

interface NormalizedClientError {
  statusCode: number;
  code: ErrorCode;
  message: string;
}

const STATUS_ERRORS: Readonly<Record<number, Omit<NormalizedClientError, 'statusCode'>>> = {
  400: { code: ERROR_CODES.BAD_REQUEST, message: 'Bad request' },
  401: { code: ERROR_CODES.UNAUTHORIZED, message: 'Unauthorized' },
  403: { code: ERROR_CODES.FORBIDDEN, message: 'Forbidden' },
  404: { code: ERROR_CODES.NOT_FOUND, message: 'Resource not found' },
  409: { code: ERROR_CODES.CONFLICT, message: 'Request conflict' },
  413: { code: ERROR_CODES.PAYLOAD_TOO_LARGE, message: 'Request payload is too large' },
  415: { code: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE, message: 'Unsupported media type' },
  429: { code: ERROR_CODES.TOO_MANY_REQUESTS, message: 'Too many requests' },
};

function sendError(
  res: Response,
  req: Request,
  statusCode: number,
  code: ErrorCode,
  message: string,
  details?: unknown,
): void {
  const body: ErrorBody = {
    success: false,
    error: { code, message },
    requestId: req.requestId,
  };

  if (details !== undefined) {
    body.error.details = details;
  }

  res.status(statusCode).json(body);
}

function readClientStatus(error: ClientHttpError): number | undefined {
  const status = typeof error.status === 'number' ? error.status : error.statusCode;
  return typeof status === 'number'
    && Number.isInteger(status)
    && status >= 400
    && status < 500
    ? status
    : undefined;
}

function normalizeClientHttpError(error: unknown): NormalizedClientError | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const clientError = error as ClientHttpError;
  const statusCode = readClientStatus(clientError);
  if (statusCode === undefined) {
    return undefined;
  }

  if (clientError.type === 'entity.parse.failed') {
    return { statusCode: 400, code: ERROR_CODES.BAD_REQUEST, message: 'Invalid JSON payload' };
  }

  const statusError = STATUS_ERRORS[statusCode];
  return {
    statusCode,
    code: statusError?.code ?? ERROR_CODES.BAD_REQUEST,
    message: statusError?.message ?? 'Request could not be processed',
  };
}

function logServerError(
  error: unknown,
  req: Request,
  statusCode: number,
  errorCode: ErrorCode,
): void {
  const databaseError = isPostgrestError(error)
    ? error
    : isAppError(error) && isPostgrestError(error.cause)
      ? error.cause
      : undefined;
  const databaseMetadata = databaseError
    ? databaseErrorMetadata(databaseError)
    : {};

  logger.error(
    databaseError ? 'Database operation failed' : 'HTTP request failed',
    {
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      statusCode,
      errorCode,
      ...errorMetadata(error),
      ...databaseMetadata,
    },
  );
}

export const errorMiddleware: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ZodError) {
    sendError(
      res,
      req,
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Invalid request data',
      {
        issues: error.issues.map(({ code, path, message }) => ({ code, path, message })),
      },
    );
    return;
  }

  if (isAppError(error)) {
    if (error.statusCode >= 500) {
      logServerError(error, req, error.statusCode, error.code);
    }
    sendError(res, req, error.statusCode, error.code, error.message, error.details);
    return;
  }

  if (isPostgrestError(error)) {
    logServerError(error, req, 500, ERROR_CODES.DATABASE_ERROR);
    sendError(res, req, 500, ERROR_CODES.DATABASE_ERROR, 'Database operation failed');
    return;
  }

  const clientError = normalizeClientHttpError(error);
  if (clientError) {
    sendError(
      res,
      req,
      clientError.statusCode,
      clientError.code,
      clientError.message,
    );
    return;
  }

  logServerError(error, req, 500, ERROR_CODES.INTERNAL_SERVER_ERROR);
  sendError(
    res,
    req,
    500,
    ERROR_CODES.INTERNAL_SERVER_ERROR,
    'Internal server error',
  );
};
