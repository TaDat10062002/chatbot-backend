import { describe, expect, it } from 'vitest';
import { envSchema } from '@/config/env.js';

const valid = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_test_key',
  OPENAI_API_KEY: 'test-openai-api-key',
  OPENAI_MODEL: 'test-openai-model',
  CORS_ORIGIN: 'http://localhost:5173',
};

describe('environment validation', () => {
  it('parses defaults and converts a valid port', () => {
    expect(envSchema.parse({ ...valid, PORT: '8080' })).toMatchObject({
      NODE_ENV: 'development', PORT: 8080, LOG_LEVEL: 'info', LOG_DIR: 'logs',
    });
  });

  it.each([
    { SUPABASE_URL: '' }, { SUPABASE_URL: 'postgresql://localhost/database' },
    { SUPABASE_URL: 'https://user:password@example.supabase.co' },
    { SUPABASE_URL: 'https://example.supabase.co?key=secret' },
    { SUPABASE_URL: 'https://example.supabase.co#fragment' },
    { SUPABASE_SECRET_KEY: '' }, { SUPABASE_SECRET_KEY: '   ' },
    { SUPABASE_SECRET_KEY: 'sb_secret_masked••••' },
    { SUPABASE_SECRET_KEY: 'legacy-key' },
    { SUPABASE_PUBLISHABLE_KEY: 'invalid-key' },
    { SUPABASE_JWKS_URL: 'not-a-url' },
    { SUPABASE_JWKS_URL: 'http://example.com/jwks.json' },
    { OPENAI_API_KEY: undefined }, { OPENAI_API_KEY: '' }, { OPENAI_API_KEY: '   ' },
    { OPENAI_MODEL: undefined }, { OPENAI_MODEL: '' }, { OPENAI_MODEL: '   ' },
    { LOG_LEVEL: 'verbose' }, { LOG_DIR: '' }, { LOG_DIR: '   ' },
    { PORT: '' }, { PORT: '0' }, { PORT: '65536' }, { PORT: 'abc' },
    { NODE_ENV: 'staging' },
    { CORS_ORIGIN: '' }, { CORS_ORIGIN: 'https://example.com/path' },
    { CORS_ORIGIN: 'https://a.example,https://b.example' },
  ])('rejects invalid configuration: %j', (override) => {
    expect(envSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });

  it('requires Supabase, OpenAI and CORS configuration', () => {
    expect(envSchema.safeParse({}).success).toBe(false);
  });

  it('accepts a wildcard CORS origin and a local Supabase URL', () => {
    expect(envSchema.safeParse({ ...valid, SUPABASE_URL: 'http://127.0.0.1:54321', CORS_ORIGIN: '*' })
      .success).toBe(true);
  });
});
