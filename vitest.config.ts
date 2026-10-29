import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SECRET_KEY: 'sb_secret_test_key',
      OPENAI_API_KEY: 'test-openai-api-key',
      OPENAI_MODEL: 'test-openai-model',
      PORT: '3000',
      CORS_ORIGIN: 'http://localhost:5173',
    },
    restoreMocks: true,
  },
});
