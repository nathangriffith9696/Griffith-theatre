import { createServer } from 'node:http';
import { resolve } from 'node:path';
import next from 'next';
import { Server } from 'socket.io';
import { createController } from './server/controller.mjs';
import { createMediaHandler, requestHasLocalOrigin } from './server/media.mjs';
import { createSportsCredentials } from './server/sports-credentials.mjs';
import { createTeamLogoHandler } from './server/team-logos.mjs';
import { createCredentialSettings } from './server/credential-settings.mjs';
import { createCinemaCatalog } from './server/cinema-catalog.mjs';
import { openStore } from './server/store.mjs';
import { createNflMetaSelection, validateNflMetaKey } from './server/nflmeta-diagnostic.mjs';
import { createNbaLiveProvider } from './server/nba-live-provider.mjs';
import { createTvSyncSession } from './server/tv-sync.mjs';

const dev = !process.argv.includes('--production');
const hostname = process.env.HOST || '0.0.0.0';
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be from 1 to 65535.');
const dataDirectory = resolve(process.env.DATA_DIR || 'data');

process.env.NODE_ENV ??= dev ? 'development' : 'production';
const app = next({ dev, hostname, port });
await app.prepare();
const handleNext = app.getRequestHandler();
const store = openStore(dataDirectory);
const handleTeamLogo = createTeamLogoHandler(process.env.THEATRE_TEAM_LOGO_DIR);
const cinemaCredentials = createCredentialSettings({
  directory: dataDirectory, filename: 'tmdb.key', endpoint: '/api/settings/tmdb-token',
  environmentKey: process.env.TMDB_READ_ACCESS_TOKEN,
  changed(token) {
    cinemaCatalog = createCinemaCatalog({ token });
    controller.refreshCinemaCatalog();
  },
});
let cinemaCatalog = createCinemaCatalog({ token: cinemaCredentials.read() });
const nflMeta = createNflMetaSelection();
const nflMetaCredentials = createCredentialSettings({
  directory: dataDirectory, filename: 'nflmeta.key', endpoint: '/api/settings/nflmeta-key',
  environmentKey: process.env.NFLMETA_API_KEY,
  validate: validateNflMetaKey,
  changed: nflMeta.setKey,
});
nflMeta.setKey(nflMetaCredentials.read());
const server = createServer(async (request, response) => {
  try {
    if (await cinemaCredentials.handle(request, response) || await cinemaCatalog.handle(request, response) ||
        await credentials.handle(request, response) || await nflMetaCredentials.handle(request, response) ||
        await handleTeamLogo(request, response) || await handleMedia(request, response)) return;
    await handleNext(request, response);
  } catch (error) {
    console.error('HTTP request failed', error.code ?? error.name);
    if (response.headersSent) response.destroy();
    else {
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Griffith Theatre could not complete the request.');
    }
  }
});
const io = new Server(server, {
  maxHttpBufferSize: 32 * 1024,
  allowRequest: (request, accept) => accept(null, requestHasLocalOrigin(request)),
});
const nba = createNbaLiveProvider({ playByPlay: process.env.THEATRE_NBA_PLAY_BY_PLAY === '1' });
const credentials = createSportsCredentials(dataDirectory, process.env.BALLDONTLIE_API_KEY, () => controller.refreshLiveProvider(), nba);
const controller = createController(store, (packet) => io.emit('state', packet), process.env.THEATRE_TIME_ZONE, { liveProvider: credentials.provider, nflMeta, findCinemaMovie: id => cinemaCatalog.findMovie(id) });
const handleMedia = createMediaHandler(store, controller.refreshMedia);

io.on('connection', (socket) => {
  const syncTv = createTvSyncSession(controller.tvSyncContext, (broadcastDelay, now) =>
    controller.handle({ type: 'settings', broadcastDelay }, socket.handshake.address, now).ok);
  socket.emit('state', controller.snapshot());
  socket.on('tv-sync', (request, reply) => {
    if (typeof reply === 'function') reply(syncTv(request));
  });
  socket.on('snapshot', (reply) => {
    if (typeof reply === 'function') reply(controller.snapshot());
  });
  socket.on('clock', (reply) => {
    if (typeof reply === 'function') reply(Date.now());
  });
  socket.on('command', (command, reply) => {
    const result = controller.handle(command, socket.handshake.address);
    if (typeof reply === 'function') reply(result);
  });
});

if (dev) {
  const upgradeNext = app.getUpgradeHandler();
  server.on('upgrade', (request, socket, head) => {
    if (!request.url?.startsWith('/socket.io/')) upgradeNext(request, socket, head);
  });
}

await new Promise((ready, fail) => {
  server.once('error', fail);
  server.listen(port, hostname, ready);
});
console.log(`Griffith Theatre listening on http://${hostname}:${port} (${dev ? 'development' : 'production'})`);

async function shutdown() {
  const deadline = setTimeout(() => process.exit(1), 5000);
  controller.close();
  const closing = io.close();
  server.closeIdleConnections();
  try {
    await closing;
    store.close();
    await app.close();
    clearTimeout(deadline);
    process.exit(0);
  } catch (error) {
    console.error('Theatre shutdown failed', error.code ?? error.name);
    process.exit(1);
  }
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
