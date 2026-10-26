import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import type { Env } from '../../config/env.js';

type LoggerConfig = Pick<Env, 'NODE_ENV' | 'LOG_LEVEL' | 'LOG_DIR'>;

// This console transport also handles failures before environment validation.
export const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console({ stderrLevels: ['error'] })],
});

logger.on('error', () => {
  // Do not recursively log transport failures or include filesystem error details.
  process.stderr.write('Logger transport failure\n');
});

export function configureLogger(config: LoggerConfig = {
  NODE_ENV: 'development', LOG_LEVEL: 'info', LOG_DIR: 'logs',
}): void {
  mkdirSync(config.LOG_DIR, { recursive: true });
  const rotation = {
    dirname: config.LOG_DIR,
    datePattern: 'YYYY-MM-DD',
    maxSize: '20m',
    maxFiles: '14d',
    format: winston.format.json(),
  };

  logger.configure({
    level: config.LOG_LEVEL,
    defaultMeta: { environment: config.NODE_ENV },
    format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    transports: [
      new winston.transports.Console({
        level: config.LOG_LEVEL,
        stderrLevels: ['error'],
        format: config.NODE_ENV === 'production'
          ? winston.format.json()
          : winston.format.combine(winston.format.colorize(), winston.format.simple()),
      }),
      new DailyRotateFile({
        ...rotation,
        level: config.LOG_LEVEL === 'debug' ? 'info' : config.LOG_LEVEL,
        filename: 'application-%DATE%.log',
        auditFile: join(config.LOG_DIR, '.application-audit.json'),
      }),
      new DailyRotateFile({
        ...rotation,
        level: 'error',
        filename: 'error-%DATE%.log',
        auditFile: join(config.LOG_DIR, '.error-audit.json'),
      }),
    ],
  });
}

export function errorMetadata(error: unknown): { stack?: string } {
  // Error messages/causes may include SQL, credentials or request content.
  // Keep call sites for debugging without copying the raw exception message.
  if (!(error instanceof Error) || !error.stack) return {};
  const stack = error.stack.split('\n').filter((line) => /^\s+at\s/.test(line)).join('\n');
  return stack ? { stack } : {};
}

export async function flushLogger(): Promise<void> {
  const files = logger.transports.filter((transport) => transport instanceof DailyRotateFile);
  await new Promise<void>((resolve) => {
    logger.once('finish', resolve);
    logger.end();
  });
  // Winston finishes before DailyRotateFile's underlying file stream is drained.
  await Promise.all(files.map((transport) => new Promise<void>((resolve) => {
    transport.logStream.end(resolve);
  })));
  await Promise.all([process.stdout, process.stderr].map((stream) => new Promise<void>((resolve) => {
    stream.write('', () => resolve());
  })));
  logger.close();
}
