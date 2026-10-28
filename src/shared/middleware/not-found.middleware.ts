import type { RequestHandler } from 'express';
import { AppError } from '@/shared/errors/app-error.js';
import { ERROR_CODES } from '@/shared/errors/error-codes.js';

export const notFoundMiddleware: RequestHandler = (_req, _res, next) => {
  next(new AppError('Route not found', {
    statusCode: 404,
    code: ERROR_CODES.NOT_FOUND,
  }));
};
