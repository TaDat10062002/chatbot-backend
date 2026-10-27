import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { AppError } from '../src/shared/errors/app-error.js';
import { ERROR_CODES } from '../src/shared/errors/error-codes.js';
import { requestIdMiddleware } from '../src/shared/middleware/request-id.middleware.js';
import { validate } from '../src/shared/middleware/validate.middleware.js';
import { errorHandlerMiddleware } from '../src/shared/middleware/error-handler.middleware.js';
import { logger } from '../src/infrastructure/logger/logger.js';

const app = await createApp(env);
const testApp = express();
testApp.use(requestIdMiddleware);
testApp.use(express.json());
testApp.post('/input/:id', validate({
  body: z.object({ name: z.string().trim().min(1) }),
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: z.object({ page: z.coerce.number().int().positive().default(1) }),
}), (req, res) => {
  res.json({ validated: req.validated, originalQuery: req.query });
});
testApp.post('/async', validate({
  body: z.object({ value: z.string().refine(async (value) => value === 'valid') }),
}), (_req, res) => { res.sendStatus(204); });
testApp.get('/expected', () => {
  throw new AppError('Resource already exists', { statusCode: 409, code: ERROR_CODES.CONFLICT });
});
testApp.get('/unavailable', () => {
  throw new AppError('private database credentials', {
    statusCode: 503, code: ERROR_CODES.DATABASE_ERROR,
    details: { password: 'private-password' },
  });
});
testApp.get('/bug', () => {
  throw new AppError('private programming error', {
    statusCode: 400, code: ERROR_CODES.BAD_REQUEST, isOperational: false,
  });
});
testApp.get('/unexpected', async () => {
  await Promise.resolve();
  throw new Error('private-password SELECT * FROM private_table');
});
testApp.use(errorHandlerMiddleware);

beforeEach(() => {
  vi.spyOn(logger, 'error').mockReturnValue(logger);
});

describe('HTTP foundation', () => {
  it('serves health with a generated request ID and security headers', async () => {
    const response = await request(app).get('/api/v1/health').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('preserves an upstream request ID', async () => {
    const response = await request(app).get('/api/v1/health').set('X-Request-Id', 'upstream-123');
    expect(response.headers['x-request-id']).toBe('upstream-123');
  });

  it('replaces an invalid or oversized upstream ID', async () => {
    for (const id of ['contains spaces', 'a'.repeat(129)]) {
      const response = await request(app).get('/api/v1/health').set('X-Request-Id', id);
      expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it.each(['/missing', '/api/v1/missing', '/health', '/api/v1', '/api/v2/health'])(
    'returns the standard 404 for %s without logging an error', async (path) => {
    const response = await request(app).get(path).expect(404);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Resource not found' },
      requestId: response.headers['x-request-id'],
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('handles preflight with CORS and request ID headers', async () => {
    const response = await request(app).options('/api/v1/health')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET').expect(204);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(response.headers['access-control-expose-headers']).toContain('X-Request-Id');
    expect(response.headers['x-request-id']).toBeDefined();
  });

  it('normalizes malformed JSON without leaking the body', async () => {
    const response = await request(app).post('/api/v1/health').set('Content-Type', 'application/json')
      .send('{"password":"private-password"').expect(400);
    expect(response.body.error.code).toBe('BAD_REQUEST');
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
    expect(response.text).not.toContain('private-password');
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('enforces the JSON body limit with a standard error', async () => {
    const response = await request(app).post('/api/v1/health').send({ data: 'x'.repeat(1024 * 1024) })
      .expect(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('rejects an unsupported JSON charset', async () => {
    const response = await request(app).post('/api/v1/health')
      .set('Content-Type', 'application/json; charset=iso-8859-1').send('{}').expect(415);
    expect(response.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(logger.error).not.toHaveBeenCalled();
  });
});

describe('validation and error pipeline', () => {
  it('uses transformed body, params and query without mutating Express query', async () => {
    const response = await request(testApp).post('/input/7?page=2')
      .send({ name: '  test  ', extra: 'discard' }).expect(200);
    expect(response.body).toEqual({
      validated: { body: { name: 'test' }, params: { id: 7 }, query: { page: 2 } },
      originalQuery: { page: '2' },
    });
  });

  it('returns combined validation issues with HTTP 400', async () => {
    const response = await request(testApp).post('/input/bad?page=0').send({ name: '' }).expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toHaveLength(3);
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('supports async Zod refinements and Express 5 promise rejection handling', async () => {
    await request(testApp).post('/async').send({ value: 'valid' }).expect(204);
    const response = await request(testApp).post('/async').send({ value: 'private-value' }).expect(400);
    expect(response.text).not.toContain('private-value');
  });

  it('maps an operational AppError to its status and code', async () => {
    const response = await request(testApp).get('/expected').expect(409);
    expect(response.body.error).toEqual({ code: 'CONFLICT', message: 'Resource already exists' });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('hides server error messages and details even for operational failures', async () => {
    const response = await request(testApp).get('/unavailable').expect(503);
    expect(response.body.error).toEqual({ code: 'DATABASE_ERROR', message: 'Service unavailable' });
    expect(logger.error).toHaveBeenCalledOnce();
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain('private');
  });

  it('treats a non-operational AppError as an unexpected 500', async () => {
    const response = await request(testApp).get('/bug').expect(500);
    expect(response.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(response.text).not.toContain('private');
  });

  it.each(['development', 'production'])('hides unexpected errors in %s and logs trace metadata', async (mode) => {
    vi.stubEnv('NODE_ENV', mode);
    try {
      const response = await request(testApp).get('/unexpected?token=private-query')
        .set('Authorization', 'Bearer private-token')
        .set('X-Request-Id', 'trace-500').expect(500);
      expect(response.body).toEqual({
        success: false,
        error: { code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' },
        requestId: 'trace-500',
      });
      expect(logger.error).toHaveBeenCalledWith('HTTP request failed', expect.objectContaining({
        requestId: 'trace-500', method: 'GET', path: '/unexpected', statusCode: 500,
        errorCode: 'INTERNAL_SERVER_ERROR', stack: expect.stringContaining('at '),
      }));
      expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain('private-');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
