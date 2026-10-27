import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { logger } from '../src/infrastructure/logger/logger.js';
import { AppError } from '../src/shared/errors/app-error.js';
import { ERROR_CODES } from '../src/shared/errors/error-codes.js';
import { errorMiddleware } from '../src/shared/middleware/error.middleware.js';
import { notFoundMiddleware } from '../src/shared/middleware/not-found.middleware.js';
import { requestIdMiddleware } from '../src/shared/middleware/request-id.middleware.js';
import { validate } from '../src/shared/middleware/validate.middleware.js';

function createErrorTestApp() {
  const app = express();

  app.use(requestIdMiddleware);
  app.use(express.json({ limit: '1kb' }));
  app.post('/validate', validate({
    body: z.object({ name: z.string().trim().min(1) }),
  }), (_req, res) => {
    res.sendStatus(204);
  });
  app.get('/operational', async () => {
    throw new AppError('Conversation already exists', {
      statusCode: 409,
      code: ERROR_CODES.CONFLICT,
      details: { field: 'title' },
    });
  });
  app.get('/database', async () => {
    throw {
      code: '42P01',
      message: 'relation "private_table" does not exist',
      details: null,
      hint: null,
    };
  });
  app.get('/wrapped-database', async () => {
    throw new AppError('Service unavailable', {
      statusCode: 503,
      code: ERROR_CODES.SERVICE_UNAVAILABLE,
      cause: {
        code: '08006',
        message: 'connection failure',
        details: null,
        hint: null,
      },
    });
  });
  app.get('/unexpected', async () => {
    throw new Error('secret implementation detail');
  });
  app.get('/client-http', async () => {
    throw Object.assign(new Error('raw library error'), { status: 429 });
  });
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

function expectErrorShape(
  body: unknown,
  code: string,
  message: string,
): asserts body is {
  success: false;
  error: { code: string; message: string; details?: unknown };
  requestId: string;
} {
  expect(body).toMatchObject({
    success: false,
    error: { code, message },
    requestId: expect.any(String),
  });
}

describe('global error middleware', () => {
  const app = createErrorTestApp();

  it('returns safe Zod validation details', async () => {
    const logError = vi.spyOn(logger, 'error');
    const response = await request(app).post('/validate').send({ name: '' }).expect(400);

    expectErrorShape(response.body, ERROR_CODES.VALIDATION_ERROR, 'Invalid request data');
    expect(response.body.error.details).toEqual({
      issues: [{
        code: 'too_small',
        path: ['body', 'name'],
        message: expect.any(String),
      }],
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it('returns the status, code and safe details from an AppError', async () => {
    const logError = vi.spyOn(logger, 'error');
    const response = await request(app).get('/operational').expect(409);

    expectErrorShape(response.body, ERROR_CODES.CONFLICT, 'Conversation already exists');
    expect(response.body.error.details).toEqual({ field: 'title' });
    expect(logError).not.toHaveBeenCalled();
  });

  it('classifies malformed JSON as a client error', async () => {
    const response = await request(app)
      .post('/validate')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);

    expectErrorShape(response.body, ERROR_CODES.BAD_REQUEST, 'Invalid JSON payload');
  });

  it('classifies an oversized body as a client error', async () => {
    const response = await request(app)
      .post('/validate')
      .send({ name: 'a'.repeat(2048) })
      .expect(413);

    expectErrorShape(
      response.body,
      ERROR_CODES.PAYLOAD_TOO_LARGE,
      'Request payload is too large',
    );
  });

  it('normalizes other exposed 4xx HTTP errors without leaking their message', async () => {
    const response = await request(app).get('/client-http').expect(429);

    expectErrorShape(response.body, ERROR_CODES.TOO_MANY_REQUESTS, 'Too many requests');
    expect(response.text).not.toContain('raw library error');
  });

  it('classifies PostgREST failures without exposing database details', async () => {
    const logError = vi.spyOn(logger, 'error');
    const response = await request(app).get('/database').expect(500);

    expectErrorShape(response.body, ERROR_CODES.DATABASE_ERROR, 'Database operation failed');
    expect(response.text).not.toContain('private_table');
    expect(response.text).not.toContain('42P01');
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith('Database operation failed', {
      requestId: response.body.requestId,
      method: 'GET',
      path: '/database',
      statusCode: 500,
      errorCode: ERROR_CODES.DATABASE_ERROR,
      dbCode: '42P01',
      dbMessage: 'relation "private_table" does not exist',
    });
    const logCalls = logError.mock.calls as unknown as Array<[string, Record<string, unknown>]>;
    const logMetadata = logCalls[0]?.[1];
    expect(logMetadata).not.toHaveProperty('details');
    expect(logMetadata).not.toHaveProperty('hint');
  });

  it('hides unexpected error messages and stack traces', async () => {
    const logError = vi.spyOn(logger, 'error');
    const response = await request(app).get('/unexpected').expect(500);

    expectErrorShape(response.body, ERROR_CODES.INTERNAL_SERVER_ERROR, 'Internal server error');
    expect(response.text).not.toContain('secret implementation detail');
    expect(response.text).not.toContain('Error:');
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith('HTTP request failed', expect.objectContaining({
      requestId: response.body.requestId,
      method: 'GET',
      path: '/unexpected',
      statusCode: 500,
      errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
      errorName: 'Error',
      stack: expect.any(String),
    }));
    const logCalls = logError.mock.calls as unknown as Array<[string, Record<string, unknown>]>;
    expect(JSON.stringify(logCalls[0]?.[1])).not.toContain('secret implementation detail');
  });

  it('keeps a PostgREST cause when a server AppError wraps it', async () => {
    const logError = vi.spyOn(logger, 'error');
    const response = await request(app).get('/wrapped-database').expect(503);

    expectErrorShape(response.body, ERROR_CODES.SERVICE_UNAVAILABLE, 'Service unavailable');
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith('Database operation failed', expect.objectContaining({
      requestId: response.body.requestId,
      statusCode: 503,
      errorCode: ERROR_CODES.SERVICE_UNAVAILABLE,
      dbCode: '08006',
      dbMessage: 'connection failure',
    }));
  });

  it('returns the same JSON contract for unmatched routes', async () => {
    const response = await request(app)
      .get('/missing')
      .set('X-Request-Id', 'missing-route-test')
      .expect(404);

    expectErrorShape(response.body, ERROR_CODES.NOT_FOUND, 'Route not found');
    expect(response.body.requestId).toBe('missing-route-test');
    expect(response.headers['x-request-id']).toBe('missing-route-test');
  });

  it('rejects invalid AppError status codes at construction time', () => {
    expect(() => new AppError('Invalid status', {
      statusCode: 200,
      code: ERROR_CODES.BAD_REQUEST,
    })).toThrow(RangeError);
  });
});
