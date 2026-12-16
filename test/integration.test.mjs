import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createDataDirectory, findChromium, startTheatre } from './harness.mjs';

function nextState(socket, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off('state', onState);
      reject(new Error('Timed out waiting for matching Theatre state'));
    }, 5000);
    function onState(packet) {
      if (!packet.state || !predicate(packet.state)) return;
      clearTimeout(timeout);
      socket.off('state', onState);
      resolve(packet);
    }
    socket.on('state', onState);
  });
}

async function connect(url, context, options = {}) {
  const socket = io(url, { autoConnect: false, forceNew: true, ...options });
  context.after(() => socket.close());
  const initial = nextState(socket);
  socket.connect();
  return { socket, initial: await initial };
}

function send(socket, command) {
  return socket.timeout(5000).emitWithAck('command', command);
}

async function update(socket, command, predicate) {
  const packet = nextState(socket, predicate);
  const [ack, outcome] = await Promise.all([send(socket, command), packet]);
  assert.equal(ack.ok, true, ack.error);
  return outcome.state;
}

const routes = ['/remote', '/left', '/right', '/table', '/preview', '/settings', '/party', '/ceiling'];

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/F2sAAAAASUVORK5CYII=', 'base64');

test('the production server connects remotes, TVs, and persistent local storage', { timeout: 120_000 }, async (context) => {
  const dataDirectory = await createDataDirectory(context);
  const theatre = await startTheatre(dataDirectory, { env: { TMDB_READ_ACCESS_TOKEN: '' } });
  context.after(theatre.stop);

  await context.test('all required routes are served in the production build', async () => {
    await Promise.all(routes.map(async (route) => {
      const response = await fetch(`${theatre.url}${route}`);
      assert.equal(response.status, 200, route);
      assert.match(response.headers.get('content-type'), /text\/html/);
      assert.match(await response.text(), /Griffith Theatre/);
    }));
  });

  await context.test('the phone switches the projected TVs in Chromium', async (browserTest) => {
    const executablePath = await findChromium();
    if (!executablePath) return browserTest.skip('Install Chromium with npx playwright install chromium or set THEATRE_CHROMIUM_PATH.');
    const browser = await chromium.launch({ executablePath });
    browserTest.after(() => browser.close());
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 2, hasTouch: true });
    phone.setDefaultTimeout(8000);
    const preview = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const displays = await Promise.all(['left', 'right', 'table'].map(async (screen) => {
      const viewport = screen === 'table' ? { width: 1280, height: 720 } : { width: 720, height: 1280 };
      const page = await browser.newPage({ viewport });
      await page.goto(`${theatre.url}/${screen}`);
      return { screen, page };
    }));
    await Promise.all([phone.goto(`${theatre.url}/remote`), preview.goto(`${theatre.url}/preview`)]);
    await preview.locator('[data-screen="left"][data-mode="off"][data-connected="true"]').waitFor({ state: 'attached', timeout: 8000 });
    await phone.getByRole('button', { name: /Game Day/ }).first().click({ timeout: 8000 });
    await Promise.all(displays.map(async ({ screen, page }) => {
      const locator = `[data-screen="${screen}"][data-mode="sports"]`;
      await Promise.all([
        preview.locator(locator).waitFor({ state: 'attached', timeout: 8000 }),
        page.locator(locator).waitFor({ state: 'attached', timeout: 8000 }),
      ]);
    }));
    await phone.getByLabel('Matchup').selectOption('cin-cle');
    await preview.getByText('CIN', { exact: true }).first().waitFor({ timeout: 8000 });
    const left = displays.find(({ screen }) => screen === 'left').page;
    const right = displays.find(({ screen }) => screen === 'right').page;
    const table = displays.find(({ screen }) => screen === 'table').page;
    await preview.locator('[data-screen="table"]').getByRole('img', { name: /Cincinnati(?: Bengals)? possession/ }).waitFor({ timeout: 8000 });
    await table.getByRole('img', { name: /Cincinnati(?: Bengals)? possession/ }).waitFor({ timeout: 8000 });
    await phone.getByRole('button', { name: 'Cinema', exact: true }).click();
    await phone.getByRole('searchbox', { name: 'Search movies' }).fill('Afterlight');
    await phone.getByRole('button', { name: /Afterlight.*Demo/ }).click();
    await phone.getByRole('button', { name: 'Start movie' }).click();
    const progress = table.getByRole('progressbar', { name: 'Movie progress' });
    await Promise.all([
      left.getByRole('img', { name: 'Afterlight poster', exact: true }).waitFor({ timeout: 8000 }),
      right.getByRole('img', { name: 'Afterlight poster', exact: true }).waitFor({ timeout: 8000 }),
      progress.waitFor({ timeout: 8000 }),
    ]);
    await table.locator('[aria-label="Movie progress"][aria-valuenow]:not([aria-valuenow="0"])').waitFor({ timeout: 8000 });
    const phoneWidth = await phone.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: innerWidth }));
    assert.ok(phoneWidth.document <= phoneWidth.viewport + 1, 'phone layout must fit its viewport');
    await phone.getByRole('button', { name: 'Off', exact: true }).click();
    await table.locator('[data-screen="table"][data-off="true"]').waitFor({ state: 'attached', timeout: 8000 });
  });

  await context.test('event snapshots, synchronized settings, and reconnect work over Socket.IO', async (socketTest) => {
    const { socket: remote, initial } = await connect(theatre.url, socketTest);
    assert.ok(Math.abs(initial.serverNow - Date.now()) < 5000);
    const clock = await remote.timeout(5000).emitWithAck('clock');
    assert.ok(Math.abs(clock - Date.now()) < 5000);
    const { socket: tv } = await connect(theatre.url, socketTest, { transports: ['polling'], reconnectionDelay: 1000, randomizationFactor: 0 });
    const tvSettings = nextState(tv, ({ settings }) => settings.presentation === 'focus');
    const remoteState = await update(remote, { type: 'settings', rotation: { screen: 'left', degrees: 90 }, presentation: 'focus', broadcastDelay: 12 },
      ({ settings }) => settings.presentation === 'focus');
    assert.deepEqual((await tvSettings).state, remoteState);
    assert.equal(remoteState.settings.rotation.left, 90);
    assert.equal(remoteState.settings.broadcastDelay, 12);

    const disconnected = new Promise((resolve) => tv.once('disconnect', resolve));
    tv.io.engine.close();
    await disconnected;
    const reconnected = nextState(tv);
    const started = Date.now();
    const event = await update(remote, { type: 'events', action: 'test', seconds: 30 }, ({ events }) => events.test);
    assert.ok(event.events.targetAt >= started + 29_000 && event.events.targetAt <= Date.now() + 31_000);
    assert.deepEqual((await reconnected).state, event);
    assert.equal((await send(remote, { type: 'settings', rotation: { screen: 'left', degrees: 123 } })).ok, false);
  });

  await context.test('cinema playback, board turns, and guest requests are shared', async (modeTest) => {
    const { socket, initial } = await connect(theatre.url, modeTest);
    if (initial.state.mode === 'cinema') {
      await update(socket, { type: 'mode', mode: 'off' }, ({ mode }) => mode === 'off');
    }
    await update(socket, { type: 'mode', mode: 'cinema' }, ({ mode }) => mode === 'cinema');
    const movie = await update(socket, { type: 'cinema', movieId: 'afterlight', playing: true, offset: 75 }, ({ cinema }) => cinema.playing);
    assert.equal(movie.cinema.movieId, 'afterlight');
    assert.equal(movie.cinema.offset, 75);
    assert.ok(movie.cinema.startedAt <= Date.now());
    await update(socket, { type: 'mode', mode: 'game' }, ({ mode }) => mode === 'game');
    await update(socket, { type: 'game', action: 'start', names: ['Player One', 'Player Two'] }, ({ game }) => game.players.length === 2);
    const moved = await update(socket, { type: 'game', action: 'draw' }, ({ game }) => game.lastDraw !== null);
    assert.ok(moved.game.players[0].position >= 0);
    assert.equal(moved.game.turn, 1);
    await update(socket, { type: 'mode', mode: 'music' }, ({ mode }) => mode === 'music');
    const requested = await update(socket, { type: 'request', song: 'Moonlight', guest: 'Guest' }, ({ music }) => music.requests.length > 0);
    assert.equal(requested.music.requests.at(-1).song, 'Moonlight');
  });

  await context.test('media uploads can be read, streamed by byte range, and removed', async () => {
    const form = new FormData();
    form.append('file', new Blob([png], { type: 'image/png' }), 'family.png');
    form.append('album', 'Family');
    const uploaded = await fetch(`${theatre.url}/api/media`, { method: 'POST', body: form });
    assert.ok(uploaded.ok, await uploaded.text());
    const list = await fetch(`${theatre.url}/api/media`).then((response) => response.json());
    const item = list.items.find(({ name }) => name === 'family.png');
    assert.ok(item, 'uploaded media should be returned by the library endpoint');
    const stream = await fetch(new URL(item.url, theatre.url), { headers: { Range: 'bytes=0-8' } });
    assert.equal(stream.status, 206);
    assert.equal(stream.headers.get('content-range'), `bytes 0-8/${png.length}`);
    assert.deepEqual(Buffer.from(await stream.arrayBuffer()), png.subarray(0, 9));
    const changeAlbum = await fetch(`${theatre.url}/api/albums`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Family', to: 'Holidays' }),
    });
    assert.deepEqual(await changeAlbum.json(), { changed: 1 });
    const renamed = await fetch(`${theatre.url}/api/media`).then((response) => response.json());
    assert.equal(renamed.items.find(({ id }) => id === item.id)?.album, 'Holidays');
    assert.ok((await fetch(`${theatre.url}/api/media/${item.id}`, { method: 'DELETE' })).ok);
    assert.equal((await fetch(new URL(item.url, theatre.url))).status, 404);
  });

  await context.test('settings survive a restart and sports always starts empty', async (restartTest) => {
    const { socket } = await connect(theatre.url, restartTest);
    await update(socket, {
      type: 'settings', rotation: { screen: 'left', degrees: 90 }, presentation: 'focus', broadcastDelay: 12,
      favoriteTeams: ['nfl-cin'], sportsTheme: { screen: 'right', theme: 'neutral' },
    }, ({ settings }) => settings.sportsThemes.right === 'neutral');
    await update(socket, { type: 'mode', mode: 'sports' }, ({ mode }) => mode === 'sports');
    await update(socket, { type: 'sports', gameId: 'cin-cle' }, ({ sports }) => sports.gameId === 'cin-cle');
    const custom = await update(socket, { type: 'sports', follow: false, assignment: { screen: 'right', gameId: 'bos-cle', view: 'visual' } },
      ({ sports }) => !sports.follow && sports.assignments.right.gameId === 'bos-cle');
    assert.equal(custom.sports.assignments.left.gameId, null);
    assert.equal(custom.sports.assignments.right.view, 'visual');
    await Promise.all([
      send(socket, { type: 'sports', assignment: { screen: 'right', view: 'league' } }),
      send(socket, { type: 'sports', assignment: { screen: 'right', gameId: 'cin-cle' } }),
    ]).then((results) => results.forEach((result) => assert.equal(result.ok, true)));
    const refreshed = await socket.timeout(5000).emitWithAck('snapshot');
    assert.deepEqual(refreshed.state.sports.assignments.right, { gameId: 'cin-cle', view: 'league' });
    await update(socket, { type: 'mode', mode: 'off' }, ({ mode }) => mode === 'off');
    const reopened = await update(socket, { type: 'mode', mode: 'sports' }, ({ mode }) => mode === 'sports');
    assert.equal(reopened.sports.gameId, null);
    await update(socket, { type: 'sports', gameId: 'cin-cle' }, ({ sports }) => sports.gameId === 'cin-cle');
    await theatre.stop();
    const restarted = await startTheatre(dataDirectory);
    restartTest.after(restarted.stop);
    const { initial } = await connect(restarted.url, restartTest);
    assert.equal(initial.state.mode, 'off');
    assert.equal(initial.state.sports.gameId, null);
    assert.ok(Object.values(initial.state.sports.assignments).every(({ gameId }) => gameId === null));
    assert.equal(initial.state.settings.rotation.left, 90);
    assert.equal(initial.state.settings.presentation, 'focus');
    assert.equal(initial.state.settings.broadcastDelay, 12);
    assert.deepEqual(initial.state.settings.favoriteTeams, ['nfl-cin']);
    assert.equal(initial.state.settings.sportsThemes.right, 'neutral');
  });
});
