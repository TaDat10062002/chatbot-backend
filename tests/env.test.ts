import { describe, expect, it } from 'vitest';
import { envSchema } from '../src/config/env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:password@localhost:5432/database',
  CORS_ORIGIN: 'http://localhost:5173',
};

describe('environment validation', () => {
  it('parses defaults and converts a valid port', () => {
    expect(envSchema.parse({ ...valid, PORT: '8080' })).toMatchObject({
      NODE_ENV: 'development', PORT: 8080, LOG_LEVEL: 'info', LOG_DIR: 'logs',
    });
  });

  it.each([
    { DATABASE_URL: '' }, { DATABASE_URL: 'https://example.com' },
    { PORT: '' }, { PORT: '0' }, { PORT: '65536' }, { PORT: 'abc' },
    { NODE_ENV: 'staging' }, { LOG_LEVEL: 'verbose' }, { LOG_DIR: ' ' },
    { CORS_ORIGIN: '' }, { CORS_ORIGIN: 'https://example.com/path' },
    { CORS_ORIGIN: 'https://a.example,https://b.example' },
  ])('rejects invalid configuration: %j', (override) => {
    expect(envSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });

  it('requires the database URL and CORS origin', () => {
    expect(envSchema.safeParse({}).success).toBe(false);
  });

  it('accepts a wildcard CORS origin and postgres scheme', () => {
    expect(envSchema.safeParse({ ...valid, DATABASE_URL: 'postgres://localhost/test', CORS_ORIGIN: '*' })
      .success).toBe(true);
  });
});
