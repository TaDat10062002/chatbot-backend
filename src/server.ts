import { createServer, type Server } from 'node:http';
import { configureLogger, errorMetadata, flushLogger, logger } from './infrastructure/logger/logger.js';

let server: Server | undefined;
let disconnectDatabase: (() => Promise<void>) | undefined;
let shuttingDown = false;
let exitCode = 0;

async function shutdown(reason: string, code: number): Promise<void> {
  exitCode = Math.max(exitCode, code);
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('Graceful shutdown started', { reason });

  const deadline = setTimeout(() => {
    logger.error('Graceful shutdown timed out');
    server?.closeAllConnections();
    process.exit(1);
  }, 10000);

  try {
    if (server) {
      const httpServer = server;
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) => {
          if (error && (!('code' in error) || error.code !== 'ERR_SERVER_NOT_RUNNING')) {
            reject(error);
          } else {
            resolve();
          }
        });
      });
    }
  } catch (error) {
    exitCode = 1;
    logger.error('HTTP server shutdown failed', errorMetadata(error));
  }

  try {
    await disconnectDatabase?.();
  } catch (error) {
    exitCode = 1;
    logger.error('Database pool shutdown failed', errorMetadata(error));
  }

  logger.info('Server stopped', { exitCode });
  try {
    await flushLogger();
  } finally {
    clearTimeout(deadline);
    process.exit(exitCode);
  }
}

process.on('SIGINT', () => { void shutdown('SIGINT', 0); });
process.on('SIGTERM', () => { void shutdown('SIGTERM', 0); });

process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught exception', errorMetadata(error));
  void shutdown('uncaughtException', 1);
});

process.on('unhandledRejection', (error: unknown) => {
  logger.error('Unhandled rejection', errorMetadata(error));
  void shutdown('unhandledRejection', 1);
});

async function start(): Promise<void> {
  let stage = 'configuration';
  let loggerConfigured = false;

  try {
    // Dynamic imports keep configuration failures inside the startup error pipeline.
    const { env } = await import('./config/env.js');
    configureLogger(env);
    loggerConfigured = true;

    stage = 'database';
    const database = await import('./infrastructure/database/postgres.js');
    disconnectDatabase = database.disconnectDatabase;
    if (shuttingDown) return;
    await database.connectDatabase();
    if (shuttingDown) return;

    stage = 'http';
    const { app } = await import('./app.js');
    if (shuttingDown) return;
    server = createServer(app);
    server.on('error', (error) => {
      logger.error('HTTP server error', errorMetadata(error));
      void shutdown('httpError', 1);
    });
    server.listen(env.PORT, () => {
      logger.info('Server started', { port: env.PORT });
    });
  } catch (error) {
    if (!loggerConfigured) {
      try {
        // Invalid env must still be recorded using a known-safe log directory.
        configureLogger();
      } catch {
        // The initial console transport remains available if disk setup fails.
      }
    }
    const configuration = stage === 'configuration' && error instanceof Error
      && /^Invalid environment variables: [A-Z_, ]+$/.test(error.message)
      ? error.message : undefined;
    logger.error('Application startup failed', {
      stage,
      ...(stage === 'database' ? { errorCode: 'DATABASE_ERROR' } : {}),
      ...(configuration ? { configuration } : {}),
      ...errorMetadata(error),
    });
    await shutdown('startupFailure', 1);
  }
}

void start();
