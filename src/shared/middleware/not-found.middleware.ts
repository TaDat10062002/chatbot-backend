import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';

export const notFoundMiddleware: RequestHandler = (_req, _res, next) => {
  next(new AppError('Resource not found', {
    statusCode: 404,
    code: ERROR_CODES.NOT_FOUND,
  }));
};
