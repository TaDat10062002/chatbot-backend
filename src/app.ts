import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { routes } from './routes/index.js';
import { requestIdMiddleware } from './shared/middleware/request-id.middleware.js';
import { notFoundMiddleware } from './shared/middleware/not-found.middleware.js';
import { errorHandlerMiddleware } from './shared/middleware/error-handler.middleware.js';

export const app = express();

// Run before CORS/body parsing so preflight and malformed JSON also have an ID.
app.use(requestIdMiddleware);
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN, exposedHeaders: ['X-Request-Id'] }));
app.use(express.json({ limit: '1mb' }));
app.use(routes);
app.use(notFoundMiddleware);
app.use(errorHandlerMiddleware);
