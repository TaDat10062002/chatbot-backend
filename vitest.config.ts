import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SECRET_KEY: 'sb_secret_test_key',
      PORT: '3000',
      CORS_ORIGIN: 'http://localhost:5173',
      LOG_LEVEL: 'info',
      LOG_DIR: 'logs',
    },
    restoreMocks: true,
  },
});
