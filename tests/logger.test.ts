import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { expect, it, vi } from 'vitest';
import DailyRotateFile from 'winston-daily-rotate-file';
import { configureLogger, logger } from '../src/infrastructure/logger/logger.js';

it('writes separate log levels and rotates by day', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'chatbot-backend-logger-'));
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 26, 12));
  let flushed = false;
  try {
    configureLogger({ NODE_ENV: 'test', LOG_LEVEL: 'debug', LOG_DIR: directory });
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
    const transports = logger.transports.filter((transport) => transport instanceof DailyRotateFile);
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
    const application = (await Promise.all(files.filter((file) => file.startsWith('application-'))
      .map((file) => readFile(join(directory, file), 'utf8')))).join('');
    const errors = (await Promise.all(files.filter((file) => file.startsWith('error-'))
      .map((file) => readFile(join(directory, file), 'utf8')))).join('');
    expect(application).toContain('first-day-info');
    expect(application).toContain('first-day-warn');
    expect(application).toContain('last-entry');
    expect(application).not.toContain('debug-console-only');
    expect(errors).toContain('first-day-error');
    expect(errors).toContain('last-entry');
    expect(errors).not.toContain('first-day-info');
    expect(errors).not.toContain('first-day-warn');
  } finally {
    vi.useRealTimers();
    if (!flushed) logger.close();
    if (dirname(resolve(directory)) !== resolve(tmpdir())) throw new Error('Unexpected test directory');
    await rm(directory, { recursive: true, force: true });
  }
});
