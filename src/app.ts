import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import type { Env } from './config/env.js';
import { routes } from './routes/index.js';
import { requestIdMiddleware } from './shared/middleware/request-id.middleware.js';

export async function createApp(env: Env): Promise<express.Express> {
  const app = express();

  // Run before CORS/body parsing so preflight and malformed JSON also have an ID.
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, exposedHeaders: ['X-Request-Id'] }));
  app.use(express.json({ limit: '1mb' }));

  if (env.NODE_ENV === 'development') {
    const { swaggerRoutes } = await import('./infrastructure/swagger/swagger.js');
    app.use('/docs', swaggerRoutes);
  }

  app.use('/api/v1', routes);
  return app;
}

// Importing createApp for tests must not open the application port.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { env } = await import('./config/env.js');
  await import('./infrastructure/database/supabase.js');
  const app = await createApp(env);
  app.listen(env.PORT, () => {
    console.log(`\x1b[1;32mSERVER STARTED ON PORT ${env.PORT}\x1b[0m`);
  });
}
