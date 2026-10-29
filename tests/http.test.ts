import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '@/app.js';
import { env } from '@/config/env.js';
import { ERROR_CODES } from '@/shared/errors/error-codes.js';
import { requestIdMiddleware } from '@/shared/middleware/request-id.middleware.js';
import { validate } from '@/shared/middleware/validate.middleware.js';
import {
  idParamsSchema,
  updateConversationSchema,
} from '@/validation/conversations.schema.js';
import { messagesQuerySchema } from '@/validation/message.schema.js';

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
    'returns the standard JSON 404 for %s', async (path) => {
    const response = await request(app).get(path).expect(404);
    expect(response.headers['x-request-id']).toBeDefined();
    expect(response.body).toEqual({
      success: false,
      error: { code: ERROR_CODES.NOT_FOUND, message: 'Route not found' },
      requestId: response.headers['x-request-id'],
    });
  });

  it('handles preflight with CORS and request ID headers', async () => {
    const response = await request(app).options('/api/v1/health')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET').expect(204);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(response.headers['access-control-expose-headers']).toContain('X-Request-Id');
    expect(response.headers['x-request-id']).toBeDefined();
  });
});

describe('validation middleware', () => {
  it('rejects an invalid chat payload before accessing Supabase', async () => {
    const response = await request(app)
      .post('/api/chat')
      .send({ conversationId: 'invalid', message: { role: 'assistant', content: '' } })
      .expect(400);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid request data',
      },
    });
  });

  it('does not expose the removed chat streaming route', async () => {
    await request(app)
      .post('/api/chat/streaming')
      .send({})
      .expect(404);
  });

  it('uses transformed body, params and query without mutating Express query', async () => {
    const response = await request(testApp).post('/input/7?page=2')
      .send({ name: '  test  ', extra: 'discard' }).expect(200);
    expect(response.body).toEqual({
      validated: { body: { name: 'test' }, params: { id: 7 }, query: { page: 2 } },
      originalQuery: { page: '2' },
    });
  });

  it('supports async Zod refinements', async () => {
    await request(testApp).post('/async').send({ value: 'valid' }).expect(204);
  });

  it('validates and preserves a conversation UUID param', () => {
    const id = '550e8400-e29b-41d4-a716-446655440000';

    expect(idParamsSchema.parse({ id })).toEqual({ id });
  });

  it('validates a conversation title update', () => {
    expect(updateConversationSchema.parse({ title: 'New title' }))
      .toEqual({ title: 'New title' });
    expect(() => updateConversationSchema.parse({ title: '' })).toThrow();
  });

  it('parses message pagination query', () => {
    const cursor = Buffer.from(JSON.stringify({
      created_at: '2026-10-28T10:30:00+07:00',
      id: '550e8400-e29b-41d4-a716-446655440000',
    })).toString('base64');

    expect(messagesQuerySchema.parse({
      limit: '25',
      cursor,
    })).toEqual({
      limit: 25,
      cursor,
    });
  });

  it('rejects an invalid message pagination query before the controller', async () => {
    const id = '550e8400-e29b-41d4-a716-446655440000';
    const response = await request(app)
      .get(`/api/v1/conversation/${id}/messages?limit=0&cursor=invalid`)
      .expect(400);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid request data',
      },
    });
  });

  it('rejects an invalid conversation UUID param before the controller', async () => {
    const response = await request(app)
      .get('/api/v1/conversation/not-a-uuid')
      .expect(400);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid request data',
        details: {
          issues: [{
            path: ['params', 'id'],
            message: 'Conversation ID must be a valid UUID',
          }],
        },
      },
    });
  });

  it('rejects an invalid conversation title update before the controller', async () => {
    const id = '550e8400-e29b-41d4-a716-446655440000';
    const response = await request(app)
      .patch(`/api/v1/conversation/${id}`)
      .send({ title: '' })
      .expect(400);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid request data',
        details: {
          issues: [{
            path: ['body', 'title'],
            message: 'Title is required',
          }],
        },
      },
    });
  });
});
