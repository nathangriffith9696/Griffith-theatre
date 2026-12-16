import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createDataDirectory, findChromium, observeStates, startTheatre } from './harness.mjs';

test('Phone Settings validates NFLMeta replacements and the diagnostic uses the saved key after restart', { timeout: 45_000 }, async context => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('Chromium is needed to test Settings.');
  const directory = await createDataDirectory(context);
  const options = {
    nodeArgs: ['--import', fileURLToPath(new URL('./mock-nflmeta-credentials.mjs', import.meta.url))],
    env: {
      BALLDONTLIE_API_KEY: 'fixture-only-sports-key', GRIFFITH_SPORTS_TEST_FEED: 'mixed',
      NFLMETA_API_KEY: '', NFLMETA_GAME_ID: '22804', NFLMETA_WATCHED_ID: 'bdl-nfl-110',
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
    ...options, env: { ...options.env, NFLMETA_API_KEY: 'fixture-environment-key' },
  });
  context.after(restarted.stop);
  await phone.goto(restarted.url + '/settings');
  await nflMeta.getByText('Connected', { exact: true }).waitFor();
  const observations = observeStates(io(restarted.url), context);
  await phone.goto(restarted.url + '/remote');
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  await phone.getByRole('combobox', { name: /^Matchup/ }).selectOption('bdl-nfl-110');
  const packet = await observations.wait(({ state }) => state.sports.feed.games['bdl-nfl-110']?.update?.football?.yard === 76);
  assert.equal(packet.state.sports.feed.games['bdl-nfl-110'].update.homeScore, 17);
  assert.ok(!JSON.stringify(packet).includes('fixture-nflmeta-key'));

  await phone.goto(restarted.url + '/settings');
  await nflMeta.getByText('Connected', { exact: true }).waitFor();
  await nflMeta.getByRole('button', { name: 'Remove saved key', exact: true }).click();
  await phone.getByText('Saved API key removed.', { exact: true }).waitFor();
  assert.deepEqual(await configured(restarted.url), { source: 'environment' });
});
