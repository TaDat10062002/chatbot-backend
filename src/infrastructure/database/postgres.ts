import pg from 'pg';
import { env } from '../../config/env.js';
import { errorMetadata, logger } from '../logger/logger.js';

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});

pool.on('error', (error) => {
  logger.error('Unexpected error on idle PostgreSQL client', {
    errorCode: 'DATABASE_ERROR',
    ...errorMetadata(error),
  });
});

export async function connectDatabase(): Promise<void> {
  const client = await pool.connect();
  client.release();
  logger.info('Database connected');
}

export async function disconnectDatabase(): Promise<void> {
  await pool.end();
  logger.info('Database pool closed');
}
