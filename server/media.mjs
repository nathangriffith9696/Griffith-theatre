import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const maximumFileSize = 30 * 1024 * 1024;
const maximumBodySize = maximumFileSize + 64 * 1024;
const supportedTypes = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
  'video/mp4', 'video/webm', 'video/quicktime',
]);

const json = (response, status, body) => {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
};

export const mediaItem = (record) => ({
  id: record.id,
  name: record.name,
  album: record.album,
  mime: record.type,
  url: '/media/' + record.id,
});

function readAlbum(value) {
  if (typeof value !== 'string') return null;
  const album = value.trim();
  return album.length > 0 && album.length <= 80 ? album : null;
}

async function body(request) {
  let length = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > maximumBodySize) {
      request.resume();
      throw new RangeError('Media uploads are limited to 30 MB.');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function requestHasLocalOrigin(request) {
  const { origin, host } = request.headers;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const forwardedHost = request.headers['x-forwarded-host']?.split(',')[0]?.trim();
    return ['http:', 'https:'].includes(parsed.protocol) &&
      (parsed.host === host || parsed.host === forwardedHost);
  } catch {
    return false;
  }
}

function streamMedia(request, response, path, record) {
  const headers = {
    'Content-Type': record.type,
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
  };
  const range = request.headers.range;
  let start = 0;
  let end = record.size - 1;

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      if (match[1]) {
        start = Number(match[1]);
        if (match[2]) end = Math.min(Number(match[2]), end);
      } else {
        start = Math.max(record.size - Number(match[2]), 0);
      }
    } else {
      start = record.size;
    }

    if (start > end) {
      response.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + record.size });
      response.end();
      return;
    }
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + record.size;
  }
  headers['Content-Length'] = end - start + 1;
  if (request.method === 'HEAD') {
    response.writeHead(range ? 206 : 200, headers);
    response.end();
    return;
  }

  const stream = createReadStream(path, { start, end });
  stream.once('open', () => {
    response.writeHead(range ? 206 : 200, headers);
    stream.pipe(response);
  });
  stream.once('error', () => {
    if (!response.headersSent) json(response, 404, { error: 'Media file is unavailable.' });
    else response.destroy();
  });
  response.once('close', () => stream.destroy());
}

export function createMediaHandler(store, onChange = () => {}) {
  return async function handleMedia(request, response) {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const collection = pathname === '/api/media';
    const albums = pathname === '/api/albums';
    const item = /^\/(api\/)?media\/([0-9a-f-]{36})$/.exec(pathname);
    const { method, headers } = request;
    if (!collection && !albums && !item) return false;

    if (method !== 'GET' && method !== 'HEAD' && !requestHasLocalOrigin(request)) {
      json(response, 403, { error: 'This request must come from Griffith Theatre.' });
      return true;
    }

    try {
      if (collection && method === 'GET') {
        json(response, 200, { items: store.listMedia().map(mediaItem) });
      } else if (collection && method === 'POST') {
        if (!headers['content-type']?.startsWith('multipart/form-data;')) {
          json(response, 415, { error: 'Choose a media file to upload.' });
          return true;
        }
        if (Number(headers['content-length']) > maximumBodySize) {
          request.resume();
          json(response, 413, { error: 'Media uploads are limited to 30 MB.' });
          return true;
        }
        const form = await new Response(await body(request), {
          headers: { 'content-type': headers['content-type'] },
        }).formData();
        const file = form.get('file');
        const album = readAlbum(form.get('album') ?? 'Family');
        if (!(file instanceof File) || !supportedTypes.has(file.type) || file.size === 0 || !album) {
          json(response, 400, { error: 'Choose a supported photo or video and an album name.' });
          return true;
        }
        if (file.size > maximumFileSize) {
          json(response, 413, { error: 'Media uploads are limited to 30 MB.' });
          return true;
        }

        const id = randomUUID();
        const record = { id, name: file.name.slice(0, 200), type: file.type, album, size: file.size, created: Date.now() };
        const path = resolve(store.mediaDirectory, id);
        await writeFile(path, new Uint8Array(await file.arrayBuffer()), { flag: 'wx', mode: 0o600 });
        try {
          store.addMedia(record);
        } catch (error) {
          await unlink(path);
          throw error;
        }
        onChange({ to: album });
        json(response, 201, { item: mediaItem(record) });
      } else if (albums && method === 'PATCH') {
        const payload = JSON.parse((await body(request)).toString());
        const from = readAlbum(payload?.from);
        const to = readAlbum(payload?.to);
        if (!from || !to) {
          json(response, 400, { error: 'Enter the old and new album names.' });
          return true;
        }
        const changed = store.renameAlbum(from, to);
        onChange({ from, to });
        json(response, 200, { changed });
      } else if (item) {
        const [, api, id] = item;
        const record = store.getMedia(id);
        const path = resolve(store.mediaDirectory, id);
        if (!record) {
          json(response, 404, { error: 'Media file was not found.' });
        } else if (!api && (method === 'GET' || method === 'HEAD')) {
          streamMedia(request, response, path, record);
        } else if (api && method === 'PATCH') {
          const payload = JSON.parse((await body(request)).toString());
          const album = readAlbum(payload?.album);
          if (!album) {
            json(response, 400, { error: 'Enter an album name.' });
            return true;
          }
          store.moveMedia(id, album);
          onChange({ to: album });
          json(response, 200, { item: mediaItem({ ...record, album }) });
        } else if (api && method === 'DELETE') {
          await unlink(path).catch((error) => {
            if (error.code !== 'ENOENT') throw error;
          });
          store.deleteMedia(id);
          onChange();
          json(response, 200, { deleted: true });
        } else {
          json(response, 405, { error: 'Unsupported media operation.' });
        }
      } else {
        json(response, 405, { error: 'Unsupported media operation.' });
      }
    } catch (error) {
      if (error instanceof RangeError) json(response, 413, { error: error.message });
      else if (error instanceof SyntaxError || error instanceof TypeError) {
        json(response, 400, { error: 'Invalid media request.' });
      } else {
        console.error('Media request failed', error.code ?? error.name);
        json(response, 500, { error: 'The media operation could not be completed.' });
      }
    }
    return true;
  };
}
