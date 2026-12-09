import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

export async function findChromium() {
  const candidates = [
    process.env.THEATRE_CHROMIUM_PATH,
    chromium.executablePath(),
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  for (const path of candidates) {
    if (path && await access(path).then(() => true, () => false)) return path;
  }
}

async function reservePort() {
  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

export async function createDataDirectory(context) {
  const directory = await mkdtemp(join(tmpdir(), 'griffith-theatre-test-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

export async function startTheatre(dataDirectory, { nodeArgs = [], env = {} } = {}) {
  const port = await reservePort();
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [...nodeArgs, 'server.mjs', '--production'], {
    env: { ...process.env, NODE_ENV: 'production', HOST: '127.0.0.1', PORT: String(port), DATA_DIR: dataDirectory, BALLDONTLIE_API_KEY: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  let processError;
  const record = (chunk) => { logs = (logs + chunk).slice(-8000); };
  child.stdout.on('data', record);
  child.stderr.on('data', record);
  child.on('error', (error) => { processError = error; });

  async function stop() {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
    const closed = once(child, 'close');
    child.kill('SIGTERM');
    const forceKill = setTimeout(() => child.kill('SIGKILL'), 3000);
    try {
      await closed;
    } finally {
      clearTimeout(forceKill);
    }
  }

  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline && !processError && child.exitCode === null && child.signalCode === null) {
    const response = await fetch(`${url}/remote`, { signal: AbortSignal.timeout(1500) }).catch(() => undefined);
    if (response?.ok) {
      await response.body?.cancel();
      return { url, stop };
    }
    await response?.body?.cancel();
    await delay(100);
  }
  await stop();
  throw new Error(`Theatre server did not become ready. ${processError?.message ?? ''}\n${logs}`);
}

export function observeStates(socket, context) {
  const packets = [];
  socket.on('state', (packet) => packets.push(packet));
  context.after(() => socket.close());
  return { packets, async wait(predicate, timeout = 8000) {
    const previous = packets.findLast(predicate);
    if (previous) return previous;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off('state', onState);
        reject(new Error('Theatre did not publish the matching released snapshot.'));
      }, timeout);
      function onState(packet) {
        if (!predicate(packet)) return;
        clearTimeout(timer);
        socket.off('state', onState);
        resolve(packet);
      }
      socket.on('state', onState);
    });
  } };
}

export async function open(context, url, route, options) {
  const page = await context.newPage(options);
  page.setDefaultTimeout(8000);
  await page.goto(`${url}/${route}`);
  return page;
}
