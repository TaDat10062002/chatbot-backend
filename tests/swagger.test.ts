import type { Express } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadApp(mode: 'development' | 'test' | 'production'): Promise<Express> {
  vi.resetModules();
  vi.stubEnv('NODE_ENV', mode);
  const { env } = await import('@/config/env.js');
  const { createApp } = await import('@/app.js');
  return createApp(env);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Swagger development-only documentation', () => {
  it('serves Swagger UI and its assets in development', async () => {
    const app = await loadApp('development');
    await request(app).get('/docs').expect(301).expect('Location', '/docs/');
    const page = await request(app).get('/docs/').expect(200).expect('Content-Type', /html/);
    expect(page.text).toContain('<title>Chatbot Backend API</title>');
    expect(page.headers['x-request-id']).toBeDefined();
    expect(page.headers['content-security-policy']).toContain("script-src 'self'");
    expect(page.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
    expect(page.headers['x-content-type-options']).toBe('nosniff');

    for (const asset of ['swagger-ui-bundle.js', 'swagger-ui-standalone-preset.js', 'swagger-ui.css']) {
      await request(app).get(`/docs/${asset}`).expect(200);
    }
    const init = await request(app).get('/docs/swagger-ui-init.js').expect(200);
    expect(init.text).toContain('"url": "/docs/openapi.json"');
    expect(init.text).toContain('"validatorUrl": null');
  });

  it('publishes the current API contract without environment secrets', async () => {
    const app = await loadApp('development');
    const response = await request(app).get('/docs/openapi.json')
      .expect(200).expect('Content-Type', /json/);
    expect(response.body.openapi).toBe('3.0.3');
    expect(Object.keys(response.body.paths)).toEqual([
      '/api/chat',
      '/api/retry/{id}',
      '/api/v1/health',
      '/api/v1/conversation/{id}/messages',
      '/api/v1/conversation/{id}',
    ]);
    expect(response.body.servers).toEqual([{ url: '/', description: 'Current server' }]);
    expect(response.body.paths['/api/chat'].post.requestBody.content['application/json'].schema)
      .toEqual({ $ref: '#/components/schemas/ChatRequest' });
    expect(response.body.paths['/api/chat'].post.responses['200'].content)
      .toHaveProperty('text/event-stream');
    const retry = response.body.paths['/api/retry/{id}'].post;
    expect(retry.parameters).toContainEqual(expect.objectContaining({
      name: 'id',
      in: 'path',
      required: true,
      schema: { type: 'string', format: 'uuid' },
    }));
    expect(retry.responses['200'].content).toHaveProperty('text/event-stream');
    expect(retry.responses).toMatchObject({
      '400': { description: 'Invalid assistant message ID.' },
      '404': { description: 'Message not found or retry limit exceeded.' },
      '409': { description: 'The message is not in a retryable state.' },
    });
    const health = await request(app).get('/api/v1/health').expect(200);
    expect(response.body.paths['/api/v1/health'].get.responses['200'].content['application/json'].example)
      .toEqual(health.body);
    expect(response.body.paths['/api/v1/health'].get.responses['500'])
      .toEqual({ $ref: '#/components/responses/InternalServerError' });
    const messageParameters = response.body
      .paths['/api/v1/conversation/{id}/messages'].get.parameters;
    expect(response.body.paths['/api/v1/conversation/{id}/messages'].get.tags)
      .toEqual(['Messages']);
    expect(messageParameters).toEqual(expect.arrayContaining([
      expect.objectContaining({
        name: 'limit',
        in: 'query',
        schema: expect.objectContaining({ default: 20, minimum: 1, maximum: 100 }),
      }),
      expect.objectContaining({
        name: 'before',
        in: 'query',
        schema: { type: 'string', format: 'date-time' },
      }),
    ]));
    const updateConversation = response.body.paths['/api/v1/conversation/{id}'].patch;
    expect(updateConversation.tags).toEqual(['Conversations']);
    expect(updateConversation.requestBody.content['application/json'].schema)
      .toMatchObject({
        required: ['title'],
        properties: { title: { type: 'string', minLength: 1 } },
      });
    expect(updateConversation.responses).toMatchObject({
      '200': { description: 'Conversation title updated successfully.' },
      '400': { description: 'Invalid path parameters or request body.' },
      '404': { description: 'Conversation not found.' },
      '500': { $ref: '#/components/responses/InternalServerError' },
    });
    expect(response.body.components.schemas.ErrorResponse.required)
      .toEqual(['success', 'error', 'requestId']);
    expect(response.text).not.toContain('SUPABASE_SECRET_KEY');
    expect(response.text).not.toContain('sb_secret_test_key');
    expect(response.text).not.toContain('https://example.supabase.co');
    // The CSP adjustment is limited to the development documentation router.
    expect(health.headers['content-security-policy']).toContain('upgrade-insecure-requests');
  });

  it.each(['test', 'production'] as const)('does not expose UI, spec or assets in %s', async (mode) => {
    const app = await loadApp(mode);
    for (const path of [
      '/docs', '/docs/', '/docs/index.html', '/docs/openapi.json',
      '/docs/swagger-ui-init.js', '/docs/swagger-ui-bundle.js',
      '/docs/swagger-ui-standalone-preset.js', '/docs/swagger-ui.css',
    ]) {
      const response = await request(app).get(path).expect(404);
      expect(response.headers['x-request-id']).toBeDefined();
      await request(app).head(path).expect(404);
    }
    await request(app).get('/api/v1/health').expect(200);
  });
});
