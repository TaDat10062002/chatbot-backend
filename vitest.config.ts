import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
      PORT: '3000',
      CORS_ORIGIN: 'http://localhost:5173',
      LOG_LEVEL: 'info',
      LOG_DIR: 'logs',
    },
    restoreMocks: true,
  },
});
