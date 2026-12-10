import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createDataDirectory, findChromium, observeStates, open, startTheatre } from './harness.mjs';

const gameId = 'test-cle-cin';
const steps = [
  [24, 34, 'right', '1st & 10'],
  [27, 34, 'right', '2nd & 7'],
  [36, 46, 'right', '1st & 10'],
  [31, 34, 'right', '2nd & 3'],
  [61, 51, 'left', '1st & 10'],
  [58, 51, 'left', '2nd & 7'],
  [50, 40, 'left', '1st & 10'],
  [8, 0, 'left', '2nd & Goal'],
];

const cssX = (node) => node.evaluate((element) => element.style.getPropertyValue('--field-x'));
const fieldX = (yard) => `${100 + yard * 10}px`;

test('NFL table visibly renders both delayed plays in order and refreshes at the current spot', { timeout: 65_000 }, async (context) => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('A Chromium installation is needed for the NFL field integration test.');
  const storage = await createDataDirectory(context);
  const theatre = await startTheatre(storage, {
    nodeArgs: ['--import', fileURLToPath(new URL('./mock-football-replay.mjs', import.meta.url))],
  });
  context.after(theatre.stop);
  const socket = io(theatre.url);
  const observations = observeStates(socket, context);
  const browser = await chromium.launch({ executablePath });
  context.after(() => browser.close());
  const [phone, table] = await Promise.all([
    open(browser, theatre.url, 'remote', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }),
    open(browser, theatre.url, 'table', { viewport: { width: 1280, height: 720 } }),
  ]);
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  const delay = 2;
  await phone.getByRole('spinbutton', { name: /Broadcast delay/ }).fill(String(delay));
  await phone.getByRole('button', { name: 'Apply delay' }).click();
  await observations.wait(({ state }) => state.settings.broadcastDelay === delay);
  await phone.getByRole('button', { name: 'Developer Replay', exact: true }).click();
  await phone.getByRole('combobox', { name: /^Matchup/ }).selectOption(gameId);
  const next = phone.getByRole('button', { name: 'Next play', exact: true });
  let firstInBatch;

  for (const [index, [spot, line, direction, down]] of steps.entries()) {
    // One remote action delivers 27 and 36 in the same poll, and later 58 and 50.
    if (index !== 0 && spot !== 36 && spot !== 50) await next.click();
    const field = table.locator(`[data-football-yard="${spot}"][data-first-down-yard="${line}"][data-possession-direction="${direction}"]`);
    await field.waitFor({ state: 'visible' });
    // Wait for the lines to reach their actual painted translations. The data
    // attributes and target CSS variables can change before the animation settles.
    await table.waitForFunction(({ blue, yellow }) => {
      const position = (kind) => {
        const marker = document.querySelector(`[data-football-line="${kind}"] path`);
        return marker?.parentElement &&
          new DOMMatrixReadOnly(getComputedStyle(marker.parentElement).transform).m41;
      };
      return Math.abs(position('scrimmage') - blue) < .1 &&
        Math.abs(position('first-down') - yellow) < .1;
    }, { blue: Number.parseFloat(fieldX(spot)), yellow: Number.parseFloat(fieldX(line)) });
    assert.equal(await cssX(field.locator('[data-football-marker="ball"]')), fieldX(spot));
    assert.equal(await cssX(field.locator('[data-football-line="scrimmage"]')), fieldX(spot));
    assert.equal(await cssX(field.locator('[data-football-line="first-down"]')), fieldX(line));
    assert.ok((await table.locator('figcaption').first().innerText()).startsWith(down));
    assert.equal((await table.locator('[data-score-side="away"]').first().innerText()).trim(), '10');
    assert.equal((await table.locator('[data-score-side="home"]').first().innerText()).trim(), '14');
    const packet = await observations.wait(({ state }) => state.sports.feed.games[gameId]?.update?.football?.yard === spot);
    const { update, receivedAt, releasedAt } = packet.state.sports.feed.games[gameId];
    assert.ok(releasedAt >= receivedAt + delay * 1000);
    assert.ok(packet.serverNow >= releasedAt);
    if (spot === 27 || spot === 58) firstInBatch = { receivedAt, releasedAt };
    if (spot === 36 || spot === 50) {
      assert.equal(receivedAt, firstInBatch.receivedAt, 'both plays came from one poll');
      assert.ok(releasedAt - firstInBatch.releasedAt >= 1000, 'first play had time to settle');
    }
    if (spot === 36) {
      await table.addInitScript(() => {
        window.restoredSpots = [];
        const track = () => {
          const yard = document.querySelector('[data-football-yard]')?.getAttribute('data-football-yard');
          if (yard && window.restoredSpots.at(-1) !== yard) window.restoredSpots.push(yard);
          requestAnimationFrame(track);
        };
        requestAnimationFrame(track);
      });
      await table.reload();
      await field.waitFor({ state: 'visible' });
      await table.waitForFunction(() => window.restoredSpots.includes('36'));
      assert.deepEqual(await table.evaluate(() => window.restoredSpots), ['36']);
    }
    if (spot === 31) {
      assert.equal(update.correction, true);
      assert.match(update.play, /^Penalty/);
      assert.equal(update.event, undefined);
    }
    if (spot === 61) {
      assert.equal(update.football.possession, 'home');
      await table.locator('[data-football-event="turnover"]').waitFor({ state: 'attached' });
    }
    if (spot === 50) assert.deepEqual(update.football.drive, [61, 58, 50]);
  }
});
