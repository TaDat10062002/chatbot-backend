import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import type { Env } from '../../config/env.js';

type LoggerConfig = Pick<Env, 'NODE_ENV' | 'LOG_LEVEL' | 'LOG_DIR'>;

const MAX_DIAGNOSTIC_LENGTH = 1_024;
const MAX_STACK_LENGTH = 8_192;
const REDACTED = '[REDACTED]';

function prettyFormat(colorize: boolean): winston.Logform.Format {
  return winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
    ...(colorize ? [winston.format.colorize()] : []),
    winston.format.printf(({ timestamp, level, message, stack, ...metadata }) => {
      const metadataText = Object.keys(metadata).length > 0
        ? `\n${JSON.stringify(metadata, null, 2)}`
        : '';
      const stackText = typeof stack === 'string' ? `\n${stack}` : '';
      return `${String(timestamp)} [${level}] ${String(message)}${metadataText}${stackText}`;
    }),
  );
}

// Imports stay side-effect free. The direct application entry point configures transports.
export const logger = winston.createLogger({
  silent: true,
  format: prettyFormat(false),
  transports: [],
});

logger.on('error', () => {
  // Avoid recursive logging and do not expose filesystem or transport details.
  process.stderr.write('Logger transport failure\n');
});

export function configureLogger(config: LoggerConfig): void {
  if (config.NODE_ENV === 'test') {
    logger.configure({
      silent: true,
      defaultMeta: { environment: config.NODE_ENV },
      format: prettyFormat(false),
      transports: [],
    });
    return;
  }

  const consoleTransport = new winston.transports.Console({
    level: config.LOG_LEVEL,
    stderrLevels: ['error'],
    format: prettyFormat(config.NODE_ENV === 'development'),
  });

  if (config.NODE_ENV === 'production') {
    logger.configure({
      silent: false,
      defaultMeta: { environment: config.NODE_ENV },
      format: prettyFormat(false),
      transports: [consoleTransport],
    });
    return;
  }

  mkdirSync(config.LOG_DIR, { recursive: true });
  const rotation = {
    dirname: config.LOG_DIR,
    datePattern: 'YYYY-MM-DD',
    maxSize: '20m',
    maxFiles: '14d',
    format: prettyFormat(false),
  };

  logger.configure({
    silent: false,
    defaultMeta: { environment: config.NODE_ENV },
    format: prettyFormat(false),
    transports: [
      consoleTransport,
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

function sanitizeDiagnostic(value: string, maxLength = MAX_DIAGNOSTIC_LENGTH): string {
  const singleLine = value
    .replace(/sb_secret_[A-Za-z0-9_-]+/g, REDACTED)
    .replace(/Bearer\s+[^\s]+/gi, `Bearer ${REDACTED}`)
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, REDACTED)
    .replace(/\b(password|secret|token)\s*[:=]\s*[^\s,;]+/gi, `$1=${REDACTED}`)
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .trim();

  return singleLine.length <= maxLength
    ? singleLine
    : `${singleLine.slice(0, maxLength)}...[truncated]`;
}

export function errorMetadata(error: unknown): { errorName?: string; stack?: string } {
  if (!(error instanceof Error)) return {};

  const metadata: { errorName?: string; stack?: string } = {
    errorName: sanitizeDiagnostic(error.name, 128),
  };
  if (/[\r\n]/.test(error.message)) return metadata;

  const stackFrames = error.stack
    ?.split('\n')
    .filter((line) => /^\s*at\s/.test(line))
    .join('\n');

  if (stackFrames) {
    metadata.stack = sanitizeDiagnostic(stackFrames, MAX_STACK_LENGTH);
  }

  return metadata;
}

export function databaseErrorMetadata(error: { code: string; message: string }): {
  dbCode: string;
  dbMessage: string;
} {
  return {
    dbCode: sanitizeDiagnostic(error.code, 128),
    dbMessage: sanitizeDiagnostic(error.message),
  };
}

