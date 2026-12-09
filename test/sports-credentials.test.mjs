import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';
import { createDataDirectory, findChromium, startTheatre } from './harness.mjs';

test('Settings saves a write-only key and applies it to Live without restarting', { timeout: 35_000 }, async (context) => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('Chromium is needed to test Settings.');
  const directory = await createDataDirectory(context);
  const options = {
    nodeArgs: ['--import', fileURLToPath(new URL('./mock-live-provider.mjs', import.meta.url))],
    env: { BALLDONTLIE_API_KEY: '', GRIFFITH_SPORTS_TEST_FEED: 'empty' },
  };
  const app = await startTheatre(directory, options);
  context.after(app.stop);
  const browser = await chromium.launch({ executablePath });
  context.after(() => browser.close());
  const remote = await browser.newPage();
  const settings = await browser.newPage();
  await remote.goto(app.url + '/remote');
  await remote.getByRole('button', { name: 'Game Day', exact: true }).click();
  await remote.getByRole('button', { name: 'Live', exact: true }).click();
  await remote.getByText('NFL live data needs a BALLDONTLIE API key.').waitFor();

  const endpoint = '/api/settings/sports-key';
  const forbidden = await fetch(app.url + endpoint, {
    method: 'PUT', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: 'foreign' }),
  });
  assert.equal(forbidden.status, 403);

  await settings.goto(app.url + '/settings');
  const input = settings.getByLabel('BALLDONTLIE API key', { exact: true });
  assert.equal(await input.getAttribute('type'), 'password');
  await input.fill('fixture-only-sports-key');
  await settings.getByRole('button', { name: 'Save API key' }).click();
  await settings.getByText('API key saved.', { exact: true }).waitFor();
  assert.equal(await input.inputValue(), '');
  await remote.getByText('No live games available.', { exact: true }).waitFor();
  assert.equal((await stat(join(directory, 'balldontlie.key'))).mode & 0o777, 0o600);
  assert.deepEqual(await fetch(app.url + endpoint).then(response => response.json()), { source: 'settings' });

  await app.stop();
  const restarted = await startTheatre(directory, options);
  context.after(restarted.stop);
  await settings.goto(restarted.url + '/settings');
  await settings.getByText('Using a key saved on this theatre.', { exact: true }).waitFor();
  assert.equal(await settings.getByLabel('BALLDONTLIE API key', { exact: true }).inputValue(), '');
  await settings.getByRole('button', { name: 'Remove saved key' }).click();
  await settings.getByText('Saved API key removed.', { exact: true }).waitFor();
  assert.deepEqual(await fetch(restarted.url + endpoint).then(response => response.json()), { source: 'none' });
});
