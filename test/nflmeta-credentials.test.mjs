import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createDataDirectory, findChromium, observeStates, startTheatre } from './harness.mjs';

test('Phone Settings saves NFLMeta and game selection delays an automatic match across all displays', { timeout: 95_000 }, async context => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('Chromium is needed to test Settings.');
  const directory = await createDataDirectory(context);
  const options = {
    nodeArgs: ['--import', fileURLToPath(new URL('./mock-nflmeta-credentials.mjs', import.meta.url))],
    env: {
      BALLDONTLIE_API_KEY: 'fixture-only-sports-key', GRIFFITH_SPORTS_TEST_FEED: 'mixed',
      NFLMETA_API_KEY: '',
    },
  };
  const app = await startTheatre(directory, options);
  context.after(app.stop);
  const browser = await chromium.launch({ executablePath });
  context.after(() => browser.close());
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const nflMeta = phone.getByRole('region', { name: 'NFLMeta', exact: true });
  const endpoint = '/api/settings/nflmeta-key';
  const configured = (url) => fetch(url + endpoint).then(response => response.json());
  const replace = (key) => fetch(app.url + endpoint, {
    method: 'PUT', headers: { Origin: app.url, 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
  });
  await phone.goto(app.url + '/settings');
  assert.deepEqual(await configured(app.url), { source: 'none' });
  const input = phone.getByLabel('NFLMeta API key', { exact: true });
  await input.fill('fixture-nflmeta-key');
  await phone.getByRole('button', { name: 'Save and test' }).click();
  await nflMeta.getByText('Connected', { exact: true }).waitFor();
  assert.equal(await input.count(), 0);
  const file = join(directory, 'nflmeta.key');
  assert.equal((await stat(file)).mode & 0o777, 0o600);
  assert.deepEqual(await configured(app.url), { source: 'settings' });

  await phone.getByRole('button', { name: 'Replace key', exact: true }).click();
  await input.fill('fixture-invalid');
  await phone.getByRole('button', { name: 'Save and test' }).click();
  await phone.getByText('NFLMeta rejected this API key.', { exact: true }).waitFor();
  assert.equal(await input.inputValue(), '');
  for (const [key, status, pattern] of [
    ['fixture-limited', 429, /quota limit/], ['fixture-outage', 503, /temporarily unavailable/],
    ['fixture-inactive', 422, /needs activation/],
  ]) {
    const response = await replace(key);
    assert.equal(response.status, status);
    const body = await response.text();
    assert.match(body, pattern);
    assert.ok(!body.includes(key));
  }
  assert.equal(await readFile(file, 'utf8'), 'fixture-nflmeta-key');
  assert.ok(!(await phone.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).includes('fixture-nflmeta-key'));

  await app.stop();
  const restarted = await startTheatre(directory, {
    ...options, env: { ...options.env, NFLMETA_API_KEY: 'fixture-environment-key', GRIFFITH_NFLMETA_GAME: 'active' },
  });
  context.after(restarted.stop);
  await phone.goto(restarted.url + '/settings');
  await nflMeta.getByText('Connected', { exact: true }).waitFor();
  const observations = observeStates(io(restarted.url), context);
  await phone.goto(restarted.url + '/remote');
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  await phone.getByRole('spinbutton', { name: /Broadcast delay/ }).fill('45');
  await phone.getByRole('button', { name: 'Apply delay' }).click();
  await observations.wait(({ state }) => state.settings.broadcastDelay === 45);
  const displays = await Promise.all(['left', 'right', 'table'].map(async route => {
    const page = await browser.newPage();
    const attribute = route === 'right' ? 'data-league-game' : 'data-game-id';
    const score = `[${attribute}="bdl-nfl-110"] [data-score-side="home"]`;
    await page.addInitScript(selector => {
      window.firstNflMetaScoreAt = null;
      new MutationObserver(() => {
        if ([...document.querySelectorAll(selector)].some(node => node.textContent.trim() === '17')) {
          window.firstNflMetaScoreAt ??= Date.now();
        }
      }).observe(document, { childList: true, subtree: true, characterData: true });
    }, score);
    await page.goto(restarted.url + '/' + route);
    return { page, score };
  }));
  const picker = phone.getByRole('combobox', { name: /^Matchup/ });
  await picker.selectOption('bdl-nfl-110');
  await phone.getByText(/NFLMeta matchup matched/).waitFor();
  const right = displays[1].page;
  const otherScore = right.locator('[data-league-game="bdl-nfl-111"] [data-score-side="home"]');
  await otherScore.and(right.getByText('20', { exact: true })).waitFor();
  const packet = await observations.wait(({ state }) => state.sports.feed.games['bdl-nfl-110']?.update?.football?.yard === 76, 55_000);
  assert.equal(packet.state.sports.feed.games['bdl-nfl-110'].update.homeScore, 17);
  const released = packet.state.sports.feed.games['bdl-nfl-110'];
  assert.equal(released.releasedAt - released.receivedAt, 45_000);
  assert.ok(!JSON.stringify(packet).includes('fixture-nflmeta-key'));
  for (const { page, score } of displays) {
    await page.locator(score).and(page.getByText('17', { exact: true })).waitFor();
    const firstPaint = await page.evaluate(() => window.firstNflMetaScoreAt);
    assert.ok(firstPaint >= released.releasedAt, 'the NFLMeta score cannot paint before the delay expires');
  }
  await displays[2].page.locator('[data-football-yard="76"][data-first-down-yard="66"]').waitFor();
  await picker.selectOption('bdl-nfl-111');
  await phone.getByText(/NFLMeta returned multiple matches/).waitFor();
  await otherScore.and(right.getByText('20', { exact: true })).waitFor();

  await phone.goto(restarted.url + '/settings');
  await nflMeta.getByText('Connected', { exact: true }).waitFor();
  await nflMeta.getByRole('button', { name: 'Remove saved key', exact: true }).click();
  await phone.getByText('Saved API key removed.', { exact: true }).waitFor();
  assert.deepEqual(await configured(restarted.url), { source: 'environment' });
});
