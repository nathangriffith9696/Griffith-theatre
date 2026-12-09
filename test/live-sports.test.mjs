import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createDataDirectory, findChromium, startTheatre } from './harness.mjs';

const browns = 'replay-cin-cle';
const ravens = 'replay-pit-bal';
const cavaliers = 'replay-bos-cle';
const knicks = 'replay-chi-nyk';
const holdMs = 45_000;
const phoneOptions = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const displayOptions = { viewport: { width: 720, height: 1280 } };

async function visible(locator, timeout = 8000) {
  await locator.waitFor({ state: 'visible', timeout });
}

const choose = (page, label, id) => page.getByRole('combobox', { name: label }).selectOption(id);
const gameSelector = (id) => `[data-game-id="${id}"]`;
const rowSelector = (id) => `[data-league-game="${id}"]`;
const homeSelector = '[data-score-side="home"]';

function observeStates(socket, context) {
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

async function open(context, url, route, options) {
  const page = await context.newPage(options);
  page.setDefaultTimeout(8000);
  await page.goto(`${url}/${route}`);
  return page;
}

async function expectScore(surface, score, timeout = 8000) {
  await visible(surface.locator(homeSelector).and(surface.getByText(String(score), { exact: true })).first(), timeout);
}

async function watchForEarlyScores(page) {
  await page.addInitScript(({ trackedGame, score }) => {
    window.sportsQaObservedScores = [];
    function inspect() {
      const current = Array.from(document.querySelectorAll(`[data-game-id="${trackedGame}"] ${score}, [data-league-game="${trackedGame}"] ${score}`),
        (element) => element.textContent.trim());
      window.sportsQaObservedScores.push(...current);
    }
    new MutationObserver(inspect).observe(document, { childList: true, subtree: true, characterData: true });
    inspect();
  }, { trackedGame: browns, score: homeSelector });
}

for (const scenario of ['empty', 'partial']) {
  test(`live picker distinguishes ${scenario === 'empty' ? 'an empty slate' : 'an NFL outage with ongoing NBA games'}`, { timeout: 25_000 }, async (context) => {
    const executablePath = await findChromium();
    if (!executablePath) return context.skip('A Chromium installation is needed for the remote integration tests.');
    const storage = await createDataDirectory(context);
    const theatre = await startTheatre(storage, {
      nodeArgs: ['--import', fileURLToPath(new URL('./mock-live-provider.mjs', import.meta.url))],
      env: { BALLDONTLIE_API_KEY: 'fixture-only-sports-key', GRIFFITH_SPORTS_TEST_FEED: scenario },
    });
    context.after(theatre.stop);
    const browser = await chromium.launch({ executablePath });
    context.after(() => browser.close());
    const phone = await open(browser, theatre.url, 'remote', phoneOptions);
    await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
    const picker = phone.getByRole('combobox', { name: /^Matchup/ });
    if (scenario === 'empty') {
      await visible(phone.getByText('No live games available.', { exact: true }));
      assert.deepEqual(await picker.locator('option').evaluateAll((options) => options.map((option) => option.value)), ['']);
    } else {
      await visible(phone.getByText(/NFL live data is temporarily unavailable/));
      assert.equal(await phone.getByText('No live games available.', { exact: true }).count(), 0);
      await picker.locator('option[value="bdl-nba-220"]').waitFor({ state: 'attached' });
      const grouped = await picker.locator('optgroup').evaluateAll((groups) => groups.map((group) => [group.label, Array.from(group.children, (option) => option.value)]));
      assert.deepEqual(grouped, [['Basketball · NBA', ['bdl-nba-220', 'bdl-nba-221']]]);
      assert.equal(await picker.inputValue(), '', 'live games are never preselected');
      const table = await open(browser, theatre.url, 'table', { viewport: { width: 1280, height: 720 } });
      await picker.selectOption('bdl-nba-220');
      await visible(table.getByText('Halftime', { exact: true }).first());
      await visible(table.getByText('Shot coordinates unavailable', { exact: true }));
      await expectScore(table.locator(gameSelector('bdl-nba-220')), 51);
      assert.equal(await table.locator('[data-shot-id]').count(), 0);
      await picker.selectOption('bdl-nba-221');
      await visible(table.getByText(/^(?:OT|Overtime)/).first());
      await expectScore(table.locator(gameSelector('bdl-nba-221')), 110);
      assert.ok(!(await phone.locator('body').innerText()).includes('fixture-only-sports-key'));
    }
  });
}

test('replay protects the watched Browns game for 45 real seconds across every production route and through delayed final', { timeout: 175_000 }, async (context) => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('A Chromium installation is needed for the replay integration test.');
  const storage = await createDataDirectory(context);
  const theatre = await startTheatre(storage);
  context.after(theatre.stop);
  const socket = io(theatre.url);
  const observations = observeStates(socket, context);
  const browser = await chromium.launch({ executablePath });
  context.after(() => browser.close());
  const phone = await open(browser, theatre.url, 'remote', phoneOptions);
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  const delayInput = phone.getByRole('spinbutton', { name: /Broadcast delay/ });
  await delayInput.fill('45');
  await phone.getByRole('button', { name: 'Apply delay' }).click();
  await observations.wait(({ state }) => state.settings.broadcastDelay === 45);
  await phone.getByRole('button', { name: 'Developer Replay', exact: true }).click();
  await visible(phone.getByText('Developer Replay · Fixture data', { exact: true }).first());
  const speed = phone.getByRole('combobox', { name: /^Replay speed/ });
  assert.deepEqual(await speed.locator('option').evaluateAll((options) => options.map((option) => option.value)), ['1', '2', '5', '10', '20']);
  await choose(phone, /^Matchup/, browns);

  const panorama = { viewport: { width: 1440, height: 960 } };
  const tableOptions = { viewport: { width: 1280, height: 720 } };
  const [left, right, table, preview] = await Promise.all([
    open(browser, theatre.url, 'left', displayOptions),
    open(browser, theatre.url, 'right', displayOptions),
    open(browser, theatre.url, 'table', tableOptions),
    open(browser, theatre.url, 'preview', panorama),
  ]);
  await watchForEarlyScores(table);
  const watchedSurfaces = [
    left.locator(gameSelector(browns)),
    right.locator(rowSelector(browns)),
    table.locator(gameSelector(browns)),
    preview.locator(`[data-screen="left"] ${gameSelector(browns)}`),
    preview.locator(`[data-screen="right"] ${rowSelector(browns)}`),
    preview.locator(`[data-screen="table"] ${gameSelector(browns)}`),
  ];
  const expectWatched = (score, timeout) => Promise.all(watchedSurfaces.map((surface) => expectScore(surface, score, timeout)));
  await visible(table.getByText(/Syncing to broadcast/i).first());
  await expectWatched(10, holdMs + 8000);
  const next = phone.getByRole('button', { name: 'Next play', exact: true });
  await next.click();
  const firstUpdate = await observations.wait(({ state }) => state.sports.feed.games[ravens]?.update?.homeScore === 27);
  const injection = firstUpdate.state.sports.feed.games[ravens].receivedAt;
  assert.equal(firstUpdate.state.sports.feed.games[browns].update.homeScore, 10);
  await Promise.all([
    expectScore(right.locator(rowSelector(ravens)), 27),
    expectScore(preview.locator(rowSelector(ravens)), 27),
    expectWatched(10),
  ]);

  // Refresh the real TV route and independently reconnect a Socket.IO client mid-hold.
  await table.reload();
  await expectScore(table.locator(gameSelector(browns)), 10);
  const reconnect = io(theatre.url, { forceNew: true });
  const afterReconnect = observeStates(reconnect, context);
  const restored = await afterReconnect.wait(({ state }) => state.sports.gameId === browns);
  assert.equal(restored.state.sports.feed.games[browns].update.homeScore, 10);
  reconnect.close();

  await delay(Math.max(0, injection + holdMs - 2500 - Date.now()));
  await expectWatched(10);
  const paintedWhileHeld = await table.evaluate(() => window.sportsQaObservedScores);
  assert.ok(paintedWhileHeld.includes('10'), 'reloaded table displayed the previous score');
  assert.ok(!paintedWhileHeld.includes('17'), 'reloaded table never painted the touchdown early');
  const touchdown = await observations.wait(({ state }) => state.sports.feed.games[browns]?.update?.event === 'touchdown');
  assert.equal(touchdown.state.sports.feed.games[browns].releasedAt, injection + holdMs);
  assert.ok(touchdown.serverNow >= injection + holdMs);
  const preRelease = observations.packets.filter(({ serverNow }) => serverNow >= injection && serverNow < injection + holdMs);
  assert.ok(preRelease.length >= 1);
  for (const { state } of preRelease) {
    const game = state.sports.feed.games[browns];
    assert.equal(game.update.homeScore, 10);
    assert.equal(game.update.event, undefined);
    assert.equal(game.update.football.yard, 8);
  }
  await expectWatched(17);

  // Replay only receives each remaining frame when the real remote presses Next.
  // The finish may appear in the table summary only after its own hold expires.
  const beforeFinal = Date.now();
  const startingRevision = observations.packets.at(-1).state.revision;
  for (let index = 0; index < 6; index++) await next.click();
  await observations.wait(({ state }) => state.revision >= startingRevision + 6);
  assert.equal(await table.locator('[data-live-postgame]').count(), 0);
  const final = await observations.wait(({ state }) => state.sports.feed.games[browns]?.update?.status === 'final', holdMs + 8000);
  assert.ok(final.serverNow >= beforeFinal + holdMs);
  assert.equal(final.state.sports.feed.games[browns].update.homeScore, 13);
  await expectScore(left.locator(gameSelector(browns)), 13);
  await expectScore(table.locator(gameSelector(browns)), 13);
  await visible(table.locator('[data-live-postgame]'));
  await visible(right.locator(rowSelector(ravens)));

  await phone.getByRole('button', { name: 'Custom', exact: true }).click();
  await choose(phone, /^Main TV matchup/, cavaliers);
  await choose(phone, /^Left TV matchup/, cavaliers);
  await choose(phone, /^Right TV matchup/, ravens);
  await choose(phone, /^Coffee table matchup/, knicks);
  await visible(left.locator(gameSelector(cavaliers)));
  await visible(right.locator(rowSelector(ravens)));
  await visible(table.locator(gameSelector(knicks)));
  await visible(table.getByText('Shot coordinates unavailable', { exact: true }));
});
