import { mock } from 'node:test';
import pg from 'pg';

// Only PostgreSQL I/O is stubbed. The server, HTTP socket and logger run normally.
mock.method(pg.Pool.prototype, 'connect', async () => {
  if (process.env.TEST_DATABASE_FAIL === '1') {
    throw new Error('private-database-password: connection refused');
  }
  return { release() { process.send?.('clientReleased'); } };
});
mock.method(pg.Pool.prototype, 'end', async () => { process.send?.('poolClosed'); });

const source = process.env.TEST_TYPESCRIPT_SOURCE === '1';
const root = source ? '../../src' : '../../dist';
const extension = source ? 'ts' : 'js';
const { routes } = await import(`${root}/routes/index.${extension}`);
const { logger } = await import(`${root}/infrastructure/logger/logger.${extension}`);

let releaseRequest;
routes.get('/test-only-slow', async (_req, res) => {
  process.send?.('requestStarted');
  await new Promise((resolve) => { releaseRequest = resolve; });
  res.json({ finished: true });
});

logger.on('data', (entry) => {
  if (entry.message === 'Server started') process.send?.('listening');
  if (entry.message === 'Graceful shutdown started') process.send?.('shuttingDown');
});

process.on('message', (message) => {
  if (message === 'SIGINT' || message === 'SIGTERM') process.emit(message);
  if (message === 'releaseRequest') releaseRequest?.();
  if (message === 'uncaughtException') {
    setImmediate(() => { throw new Error('private-fatal-value'); });
  }
  if (message === 'unhandledRejection') {
    void Promise.reject(new Error('private-rejection-value'));
  }
});

await import(`${root}/server.${extension}`);
