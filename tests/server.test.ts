import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const processes: ChildProcess[] = [];
const directories: string[] = [];

afterEach(async () => {
  for (const child of processes.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
  for (const directory of directories.splice(0)) {
    if (dirname(resolve(directory)) !== resolve(tmpdir())) throw new Error('Unexpected test directory');
    await rm(directory, { recursive: true, force: true });
  }
});

async function launch(overrides: NodeJS.ProcessEnv = {}) {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const address = socket.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP address');
  const port = address.port;
  await new Promise<void>((done) => { socket.close(() => done()); });

  const directory = await mkdtemp(join(tmpdir(), 'chatbot-backend-server-'));
  directories.push(directory);
  const child = fork(fileURLToPath(new URL('./fixtures/server-process.mjs', import.meta.url)), {
    execArgv: overrides.TEST_TYPESCRIPT_SOURCE === '1' ? ['--import', import.meta.resolve('tsx')] : [],
    cwd: directory,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      PORT: String(port),
      LOG_LEVEL: 'info',
      LOG_DIR: join(directory, 'logs'),
      CORS_ORIGIN: 'http://localhost:5173',
      ...overrides,
    },
  });
  processes.push(child);
  const messages: unknown[] = [];
  let output = '';
  child.on('message', (message: unknown) => { messages.push(message); });
  child.stdout?.on('data', (data: Buffer) => { output += data.toString(); });
  child.stderr?.on('data', (data: Buffer) => { output += data.toString(); });
  const exited = once(child, 'exit');

  return {
    child, exited, messages, directory,
    url: `http://127.0.0.1:${port}`,
    output: () => output,
    waitFor: (message: string) => vi.waitFor(() => {
      expect(messages, output).toContain(message);
    }, { timeout: 4000, interval: 20 }),
  };
}

describe('server lifecycle (PostgreSQL I/O stubbed)', () => {
  it('runs the TypeScript development entry point with tsx', async () => {
    const server = await launch({ TEST_TYPESCRIPT_SOURCE: '1' });
    await server.waitFor('listening');
    const response = await fetch(`${server.url}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    server.child.send('SIGINT');
    const [code] = await server.exited;
    expect(code).toBe(0);
    expect(server.messages).toContain('poolClosed');
  });

  it.each(['SIGINT', 'SIGTERM'])('serves health and closes the pool on %s', async (signal) => {
    const server = await launch();
    await server.waitFor('listening');
    const response = await fetch(`${server.url}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    server.child.send(signal);
    const [code] = await server.exited;
    expect(code).toBe(0);
    expect(server.messages.filter((message) => message === 'poolClosed')).toHaveLength(1);
    expect(server.output()).toContain('Server stopped');
    await expect(fetch(`${server.url}/health`)).rejects.toThrow();

    const logFiles = await readdir(join(server.directory, 'logs'));
    const applicationLog = logFiles.find((file) => file.startsWith('application-'));
    expect(applicationLog).toBeDefined();
    const content = await readFile(join(server.directory, 'logs', applicationLog!), 'utf8');
    expect(content).toContain('Database connected');
    expect(content).toContain('Database pool closed');
    expect(content).toContain('Server stopped');
  });

  it('drains an in-flight request before closing the pool and handles repeated signals', async () => {
    const server = await launch();
    await server.waitFor('listening');
    const response = fetch(`${server.url}/test-only-slow`);
    await server.waitFor('requestStarted');
    server.child.send('SIGTERM');
    await server.waitFor('shuttingDown');
    server.child.send('SIGTERM');
    expect(server.messages).not.toContain('poolClosed');
    server.child.send('releaseRequest');
    expect(await (await response).json()).toEqual({ finished: true });
    const [code] = await server.exited;
    expect(code).toBe(0);
    expect(server.messages.filter((message) => message === 'poolClosed')).toHaveLength(1);
  });

  it.each(['uncaughtException', 'unhandledRejection'])('exits with failure after %s', async (event) => {
    const server = await launch();
    await server.waitFor('listening');
    server.child.send(event);
    const [code] = await server.exited;
    expect(code).toBe(1);
    expect(server.messages).toContain('poolClosed');
    expect(server.output()).not.toContain('private-');
    expect(server.output()).toContain('"level":"error"');
  });

  it('fails before listening if the database connection fails', async () => {
    const server = await launch({ TEST_DATABASE_FAIL: '1' });
    const [code] = await server.exited;
    expect(code).toBe(1);
    expect(server.messages).not.toContain('listening');
    expect(server.messages).toContain('poolClosed');
    expect(server.output()).toContain('DATABASE_ERROR');
    expect(server.output()).not.toContain('private-database-password');
  });

  it('fails fast and records configuration failure without logging values', async () => {
    const server = await launch({ DATABASE_URL: 'private-invalid-value' });
    const [code] = await server.exited;
    expect(code).toBe(1);
    expect(server.messages).not.toContain('clientReleased');
    expect(server.messages).not.toContain('listening');
    expect(server.output()).toContain('Invalid environment variables: DATABASE_URL');
    expect(server.output()).not.toContain('private-invalid-value');
    const logFiles = await readdir(join(server.directory, 'logs'));
    const errorFile = logFiles.find((file) => file.startsWith('error-'));
    expect(errorFile).toBeDefined();
    expect(await readFile(join(server.directory, 'logs', errorFile!), 'utf8'))
      .toContain('Application startup failed');
  });
});
