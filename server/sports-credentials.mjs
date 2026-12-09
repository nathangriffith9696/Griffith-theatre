import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { requestHasLocalOrigin } from './media.mjs';
import { createLiveSportsProvider } from './live-sports-provider.mjs';

export function createSportsCredentials(directory, environmentKey, changed) {
  const path = join(directory, 'balldontlie.key');
  const fallback = environmentKey?.trim();
  let saved;
  try {
    saved = readFileSync(path, 'utf8').trim() || undefined;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  let current = createLiveSportsProvider({ key: saved ?? fallback });

  const status = () => ({ source: saved ? 'settings' : fallback ? 'environment' : 'none' });
  const provider = {
    configured: () => Boolean(saved ?? fallback),
    poll: (receive) => current.poll(receive),
    stop: () => current.stop(),
  };

  function save(key) {
    if (key === saved) return;
    if (key) {
      const temporary = path + '.' + randomUUID();
      try {
        writeFileSync(temporary, key, { mode: 0o600, flag: 'wx' });
        renameSync(temporary, path);
      } finally {
        rmSync(temporary, { force: true });
      }
    } else {
      rmSync(path, { force: true });
    }
    saved = key;
    current.stop();
    current = createLiveSportsProvider({ key: saved ?? fallback });
    changed();
  }

  async function handle(request, response) {
    if (new URL(request.url, 'http://localhost').pathname !== '/api/settings/sports-key') return false;
    function reply(code, body) {
      response.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(body));
      return true;
    }
    if (request.method === 'GET') return reply(200, status());
    if (!['PUT', 'DELETE'].includes(request.method)) return reply(405, { error: 'Method not allowed.' });
    if (!request.headers.origin || !requestHasLocalOrigin(request)) return reply(403, { error: 'Open Settings on this theatre to change the key.' });

    let key;
    if (request.method === 'PUT') {
      if (request.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415, { error: 'Expected a JSON request.' });
      try {
        let body = '';
        for await (const chunk of request.iterator({ destroyOnReturn: false })) {
          body += chunk.toString();
          if (body.length > 2048) {
            request.resume();
            return reply(413, { error: 'The key is too long.' });
          }
        }
        const input = JSON.parse(body)?.key;
        key = typeof input === 'string' ? input.trim() : '';
      } catch {
        return reply(400, { error: 'Enter a valid API key.' });
      }
      if (!/^[!-~]{1,512}$/.test(key)) return reply(400, { error: 'Enter a valid API key.' });
    }
    save(key);
    return reply(200, status());
  }

  return { provider, handle };
}
