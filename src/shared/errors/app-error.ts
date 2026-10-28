import type { ErrorCode } from '@/shared/errors/error-codes.js';

interface AppErrorOptions {
  statusCode: number;
  code: ErrorCode;
  details?: unknown;
  cause?: unknown;
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly isOperational = true;
  readonly details?: unknown;

  constructor(message: string, options: AppErrorOptions) {
    if (!Number.isInteger(options.statusCode)
      || options.statusCode < 400
      || options.statusCode > 599) {
      throw new RangeError('AppError statusCode must be an integer between 400 and 599');
    }

    super(message, { cause: options.cause });
    this.name = 'AppError';
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details;
  }
}

export const isAppError = (error: unknown): error is AppError => error instanceof AppError;
