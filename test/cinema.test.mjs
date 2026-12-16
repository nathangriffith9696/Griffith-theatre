import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { chromium } from 'playwright';
import { createCinemaCatalog } from '../server/cinema-catalog.mjs';
import { shuffleCinemaLobby } from '../lib/cinema.ts';
import { createDataDirectory, findChromium, open, startTheatre } from './harness.mjs';

test('TMDB search distinguishes years, shares lobby requests, and keeps the token on the server', async t => {
  const rows = [
    { id: 1, title: 'The Example', release_date: '1984-01-01', poster_path: '/example.jpg' },
    { id: 2, title: 'The Example', release_date: '2024-01-01', poster_path: '/example2.jpg' },
  ];
  const requests = [];
  const catalog = createCinemaCatalog({ token: 'server-only-fixture', fetchImpl: async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer server-only-fixture');
    requests.push(url);
    if (url.includes('/movie/2?')) return Response.json({ ...rows[1], runtime: 127 });
    if (url.includes('1970-01-01')) return Response.json({ results: [rows[0],
      { id: 3, title: 'Classic', release_date: '1975-01-01', poster_path: '/classic.jpg' }] });
    if (url.includes('2000-01-01')) return Response.json({ results: [
      { id: 4, title: 'Older Favorite', release_date: '2005-01-01', poster_path: '/favorite.jpg' }] });
    return Response.json({ results: rows });
  } });
  const server = createServer((request, response) => void catalog.handle(request, response));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = path => fetch(base + path).then(response => response.json());
  const results = await get('/api/cinema/search?q=The%20Example');
  assert.deepEqual(results.movies.map(movie => [movie.id, movie.year]), [['tmdb-1', 1984], ['tmdb-2', 2024]]);
  assert.ok(!JSON.stringify(results).includes('server-only-fixture'));
  const lobby = await Promise.all([get('/api/cinema/lobby'), get('/api/cinema/lobby')]);
  assert.deepEqual(lobby[0], lobby[1]);
  assert.deepEqual(lobby[0].movies.map(movie => movie.year), [1984, 2024, 1975, 2005]);
  assert.equal(requests.filter(url => url.includes('/movie/popular')).length, 1);
  assert.equal(requests.filter(url => url.includes('/discover/movie')).length, 2);
  const movies = lobby[0].movies;
  assert.deepEqual(shuffleCinemaLobby(movies, 1), shuffleCinemaLobby(movies, 1));
  assert.notDeepEqual(shuffleCinemaLobby(movies, 1), shuffleCinemaLobby(movies, 2));
  assert.deepEqual(new Set(shuffleCinemaLobby(movies, 2)), new Set(movies));
  assert.equal((await get('/api/cinema/movie/tmdb-2')).movie.duration, 7620);
  assert.equal(catalog.findMovie('tmdb-2').poster, 'https://image.tmdb.org/t/p/w780/example2.jpg');
});

test('Cinema preserves the entire poster when artwork and panel proportions differ', async t => {
  const executablePath = await findChromium();
  if (!executablePath) return t.skip('Chromium is needed for the Cinema layout.');
  const server = await startTheatre(await createDataDirectory(t));
  t.after(server.stop);
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const display = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  const poster = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="navy"/><text x="1" y="890" fill="white">Edge title</text></svg>'
  );
  await display.route('**/api/cinema/lobby', route => route.fulfill({
    json: { movies: [{ id: 'tmdb-1', title: 'Edge Title', source: 'tmdb', poster }] },
  }));
  const phone = await open(browser, server.url, 'remote');
  await display.goto(server.url + '/left');
  await phone.getByRole('button', { name: 'Cinema', exact: true }).click();
  const artwork = display.getByRole('img', { name: 'Edge Title poster' });
  await artwork.waitFor();
  await artwork.evaluate(image => image.decode());
  assert.deepEqual(await artwork.evaluate(image => {
    const backdrop = image.previousElementSibling;
    return [image.naturalWidth, image.naturalHeight, image.clientWidth, image.clientHeight,
      getComputedStyle(image).objectFit, getComputedStyle(backdrop).objectFit, backdrop.getAttribute('aria-hidden')];
  }), [600, 900, 720, 1280, 'contain', 'cover', 'true']);
});

test('Cinema stays at zero for two real minutes, then syncs start, adjustment, refresh and end', { timeout: 160_000 }, async t => {
  const executablePath = await findChromium();
  if (!executablePath) return t.skip('Chromium is needed for the Cinema flow.');
  const directory = await createDataDirectory(t);
  const server = await startTheatre(directory, { env: { TMDB_READ_ACCESS_TOKEN: '' } });
  t.after(server.stop);
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const [phone, left, right, table, preview] = await Promise.all([
    open(browser, server.url, 'remote', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }),
    open(browser, server.url, 'left', { viewport: { width: 720, height: 1280 } }),
    open(browser, server.url, 'right', { viewport: { width: 720, height: 1280 } }),
    open(browser, server.url, 'table', { viewport: { width: 1280, height: 720 } }),
    open(browser, server.url, 'preview', { viewport: { width: 1440, height: 960 } }),
  ]);
  const screenshotDirectory = process.env.GRIFFITH_CINEMA_SCREENSHOTS;
  if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true });
  const capture = (page, name) => screenshotDirectory
    ? page.screenshot({ path: join(screenshotDirectory, name + '.jpg'), type: 'jpeg', quality: 92 }) : undefined;
  await phone.getByRole('button', { name: 'Cinema', exact: true }).click();
  await table.getByRole('region', { name: 'Cinema Lobby' }).waitFor();
  for (const page of [left, right]) {
    const lobby = page.locator('[data-cinema-phase="lobby"]');
    await lobby.waitFor();
    assert.equal((await lobby.innerText()).trim(), '');
  }
  await preview.waitForFunction(() => {
    const movies = [...document.querySelectorAll('[data-cinema-phase="lobby"]')].map(item => item.dataset.cinemaMovie);
    return movies.length === 2 && movies[0] !== movies[1];
  });
  await capture(preview, 'cinema-lobby');
  const incoming = left.locator('[data-cinema-transition="incoming"]');
  await incoming.waitFor({ timeout: 12_000 });
  assert.equal(await incoming.evaluate(element => getComputedStyle(element).animationDuration), '1.25s');
  assert.equal(await left.locator('[data-cinema-transition="outgoing"]').getAttribute('aria-hidden'), 'true');

  assert.equal(await phone.getByRole('combobox', { name: 'Movie (demo)' }).count(), 0);
  await phone.getByRole('searchbox', { name: 'Search movies' }).fill('Afterlight');
  await phone.getByRole('button', { name: /Afterlight.*Demo/ }).click();
  for (const page of [left, right]) {
    const artwork = page.getByRole('img', { name: 'Afterlight poster' });
    await artwork.waitFor();
    const bounds = await artwork.boundingBox();
    const viewport = page.viewportSize();
    assert.ok(bounds && viewport && Math.abs(bounds.width - viewport.width) <= 1 &&
      Math.abs(bounds.height - viewport.height) <= 1, 'portrait artwork covers the whole viewport');
    assert.equal((await page.locator('[data-cinema-phase="selected"]').innerText()).trim(), '');
  }
  await table.getByRole('heading', { name: 'Afterlight', exact: true }).waitFor();
  const progress = table.getByRole('progressbar', { name: 'Movie progress' });
  assert.equal(await progress.getAttribute('aria-valuenow'), '0');
  await preview.locator('[data-cinema-phase="selected"]').last().waitFor();
  assert.equal(await preview.locator('[data-cinema-movie="afterlight"]').count(), 3);
  await capture(preview, 'cinema-selected');
  await delay(120_000);
  assert.equal(await progress.getAttribute('aria-valuenow'), '0');
  assert.ok(await phone.getByRole('button', { name: 'Start movie' }).isVisible());

  await phone.getByRole('button', { name: 'Start movie' }).click();
  await table.locator('[aria-label="Movie progress"]:not([aria-valuenow="0"])').waitFor();
  await phone.getByRole('button', { name: 'Pause', exact: true }).click();
  await phone.getByRole('button', { name: 'Resume', exact: true }).waitFor();
  await phone.getByLabel('Elapsed time').fill('37:20');
  await phone.getByLabel('Runtime', { exact: true }).fill('2:04:00');
  await phone.getByRole('button', { name: 'Adjust position' }).click();
  await table.locator('[aria-label="Movie progress"][aria-valuenow="2240"][aria-valuemax="7440"]').waitFor();
  await phone.getByRole('button', { name: 'Resume', exact: true }).click();
  await phone.getByRole('button', { name: 'Pause', exact: true }).waitFor();
  await capture(phone, 'cinema-phone-playback');
  await table.reload();
  await table.getByRole('heading', { name: 'Afterlight', exact: true }).waitFor();
  const resumed = Number(await progress.getAttribute('aria-valuenow'));
  assert.ok(resumed >= 2240 && resumed < 2260);
  await phone.getByRole('button', { name: 'End movie', exact: true }).click();
  await table.getByRole('region', { name: 'Cinema Lobby' }).waitFor();
  for (const page of [left, right]) await page.locator('[data-cinema-phase="lobby"]').waitFor();
});
