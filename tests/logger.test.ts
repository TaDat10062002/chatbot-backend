import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import DailyRotateFile from 'winston-daily-rotate-file';
import {
  configureLogger,
  databaseErrorMetadata,
  errorMetadata,
  logger,
} from '../src/infrastructure/logger/logger.js';

describe('logger', () => {
  it('uses console-only production logging without creating the log directory', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'chatbot-backend-logger-production-'));
    const logDirectory = join(parent, 'logs');

    try {
      configureLogger({ NODE_ENV: 'production', LOG_LEVEL: 'info', LOG_DIR: logDirectory });

      expect(logger.transports).toHaveLength(1);
      expect(logger.transports[0]).not.toBeInstanceOf(DailyRotateFile);
      await expect(stat(logDirectory)).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      logger.clear();
      if (dirname(resolve(parent)) !== resolve(tmpdir())) {
        throw new Error('Unexpected test directory');
      }
      await rm(parent, { recursive: true, force: true });
    }
  });

  it('writes separate application and error files with daily rotation', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'chatbot-backend-logger-development-'));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 26, 12));
    let flushed = false;

    try {
      configureLogger({ NODE_ENV: 'development', LOG_LEVEL: 'debug', LOG_DIR: directory });
      const rotate = vi.fn();
      for (const transport of logger.transports) {
        if (transport instanceof DailyRotateFile) {
          expect(transport.options.maxFiles).toBe('14d');
          expect(transport.options.maxSize).toBe('20m');
          transport.on('rotate', rotate);
        } else {
          transport.silent = true;
        }
      }

      logger.debug('debug-console-only');
      logger.info('first-day-info');
      logger.warn('first-day-warn');
      logger.error('first-day-error');
      vi.setSystemTime(new Date(2026, 9, 27, 12));
      logger.info('second-day-info');
      logger.error('last-entry');

      const transports = logger.transports.filter(
        (transport) => transport instanceof DailyRotateFile,
      );
      await new Promise<void>((done) => {
        logger.once('finish', done);
        logger.end();
      });
      await Promise.all(transports.map((transport) => new Promise<void>((done) => {
        transport.logStream.end(done);
      })));
      logger.close();
      flushed = true;

      const files = await readdir(directory);
      expect(files).toContain('application-2026-10-26.log');
      expect(files).toContain('application-2026-10-27.log');
      expect(rotate).toHaveBeenCalled();

      const application = (await Promise.all(
        files
          .filter((file) => file.startsWith('application-'))
          .map((file) => readFile(join(directory, file), 'utf8')),
      )).join('');
      const errors = (await Promise.all(
        files
          .filter((file) => file.startsWith('error-'))
          .map((file) => readFile(join(directory, file), 'utf8')),
      )).join('');

      expect(application).toContain('first-day-info');
      expect(application).toContain('first-day-warn');
      expect(application).toContain('last-entry');
      expect(application).not.toContain('debug-console-only');
      expect(application).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3} \[info\] first-day-info/);
      expect(application).toContain('\n{\n  "environment": "development"\n}');
      expect(application.trimStart()).not.toMatch(/^\{/);
      expect(errors).toContain('first-day-error');
      expect(errors).toContain('last-entry');
      expect(errors).not.toContain('first-day-info');
    } finally {
      vi.useRealTimers();
      if (!flushed) logger.close();
      if (dirname(resolve(directory)) !== resolve(tmpdir())) {
        throw new Error('Unexpected test directory');
      }
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('keeps database causes useful while removing common credentials and control characters', () => {
    expect(databaseErrorMetadata({
      code: '23505\n',
      message: 'duplicate key; Bearer private-token; password=private; sb_secret_private_key',
    })).toEqual({
      dbCode: '23505',
      dbMessage: 'duplicate key; Bearer [REDACTED] password=[REDACTED]; [REDACTED]',
    });

    const metadata = errorMetadata(new Error('secret implementation detail'));
    expect(metadata.errorName).toBe('Error');
    expect(metadata.stack).toEqual(expect.any(String));
    expect(metadata.stack).not.toContain('secret implementation detail');
  });
});
