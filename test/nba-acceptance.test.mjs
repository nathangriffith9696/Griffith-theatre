import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createDataDirectory, findChromium, observeStates, open, startTheatre } from './harness.mjs';

const hold = 45_000;
const cavaliers = 'replay-bos-cle';
const ravens = 'replay-pit-bal';
const mitchell = 'replay-mitchell';
const shotId = 'cle-bos-shot-2';
const phoneSettings = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const portraitSettings = { viewport: { width: 1080, height: 1920 } };
const tableSettings = { viewport: { width: 1920, height: 1080 } };
const homeScore = '[data-score-side="home"]';
const game = (id) => `[data-game-id="${id}"]`;
const row = (id) => `[data-league-game="${id}"]`;
const points = (id) => `[data-nba-player-id="${id}"] [data-player-stat="points"]`;
const marker = (id) => `[data-shot-id="${id}"]`;
const clock = '[data-game-clock]';
const visible = (locator, timeout = 8000) => locator.waitFor({ state: 'visible', timeout });
const value = (page, selector, text, timeout) => visible(page.locator(selector).and(page.getByText(String(text), { exact: true })).first(), timeout);
const updateOf = ({ state }, id = cavaliers) => state.sports.feed.games[id]?.update;
const playerPoints = (packet, id = mitchell) => updateOf(packet)?.nbaBox?.home.players.find((player) => player.id === id)?.points;

async function startBrowser(context, executablePath, scenario) {
  const directory = await createDataDirectory(context);
  const theatre = await startTheatre(directory, scenario ? {
    nodeArgs: ['--import', fileURLToPath(new URL('./mock-live-provider.mjs', import.meta.url))],
    env: {
      BALLDONTLIE_API_KEY: 'fixture-only-sports-key', GRIFFITH_SPORTS_TEST_FEED: scenario,
      THEATRE_NBA_PLAY_BY_PLAY: scenario === 'nba-reconnect' ? '1' : '',
    },
  } : undefined);
  context.after(theatre.stop);
  const browser = await chromium.launch({ executablePath });
  context.after(() => browser.close());
  return { theatre, browser };
}

test('Live NBA hides the period clock on all views while Live NFL still displays it', { timeout: 35_000 }, async (context) => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('A Chromium installation is needed for the NBA integration tests.');
  const { theatre, browser } = await startBrowser(context, executablePath, 'mixed');
  const [phone, left, right, table, preview] = await Promise.all([
    open(browser, theatre.url, 'remote', phoneSettings),
    open(browser, theatre.url, 'left', portraitSettings),
    open(browser, theatre.url, 'right', portraitSettings),
    open(browser, theatre.url, 'table', tableSettings),
    open(browser, theatre.url, 'preview', { viewport: { width: 1440, height: 960 } }),
  ]);
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  const picker = phone.getByRole('combobox', { name: /^Matchup/ });
  const nba = '0022600221';
  const nfl = 'bdl-nfl-110';
  await picker.selectOption(nba);
  await Promise.all([
    value(left, `${game(nba)} ${homeScore}`, 110), value(table, `${game(nba)} ${homeScore}`, 110),
    value(right, `${row(nba)} ${homeScore}`, 110), value(preview, `${row(nba)} ${homeScore}`, 110),
  ]);
  for (const page of [left, right, table, preview]) {
    await visible(page.getByText('OT', { exact: true }).first());
    assert.equal(await page.getByText(/^0?2:30$/).count(), 0);
    assert.equal(await page.locator(clock).count(), 0);
  }
  await visible(table.locator('[data-nba-table-scoring]'));
  assert.equal(await table.locator('[data-shot-id]').count(), 0);
  await picker.selectOption(nfl);
  for (const page of [left, right, table, preview]) {
    await visible(page.getByText('5:35', { exact: true }).first());
  }
  await visible(table.getByText('Waiting for field position', { exact: true }));
  assert.equal(await table.locator('[data-football-line]').count(), 0);
});

test('mid-Q3 table separates the quarter winner from the overall leader', { timeout: 25_000 }, async (context) => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('A Chromium installation is needed for the NBA integration tests.');
  const { theatre, browser } = await startBrowser(context, executablePath, 'quarter');
  const [phone, table] = await Promise.all([
    open(browser, theatre.url, 'remote', phoneSettings),
    open(browser, theatre.url, 'table', tableSettings),
  ]);
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  await phone.getByRole('combobox', { name: /^Matchup/ }).selectOption('0022600220');
  await visible(table.getByText('3rd quarter scoring', { exact: true }));
  const story = table.locator('[data-nba-score-story]');
  await visible(story.getByText('Boston has cut Cleveland’s halftime lead from 13 to 7.', { exact: true }));
  assert.equal(await story.count(), 1);
  assert.deepEqual(await table.locator('[data-quarter-score] text').allTextContents(), ['BOS', '20', 'CLE', '14']);
  assert.deepEqual(await table.locator('[data-score-side]').allTextContents(), ['75', '82']);
  assert.equal(await table.locator(clock).count(), 0);
  assert.ok(await table.getByRole('table', { name: 'Quarter by quarter scoring' }).isVisible());
  assert.ok(await table.getByRole('figure', { name: 'Lead trend from completed quarters and observed scores' }).isVisible());

  const destination = process.env.GRIFFITH_NBA_TABLE_SCREENSHOT;
  if (destination) {
    await mkdir(destination, { recursive: true });
    await table.screenshot({ path: join(destination, 'nba-coffee-table-q3.jpg'), type: 'jpeg', quality: 92 });
  }
});

test('Cavs replay holds the score, player totals, and shot for 45 seconds across three TVs and the simulator', { timeout: 155_000 }, async (context) => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('A Chromium installation is needed for the NBA integration tests.');
  const { theatre, browser } = await startBrowser(context, executablePath);
  const socket = io(theatre.url);
  const observations = observeStates(socket, context);
  const phone = await open(browser, theatre.url, 'remote', phoneSettings);
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  await phone.getByRole('spinbutton', { name: /Broadcast delay/ }).fill('45');
  await phone.getByRole('button', { name: 'Apply delay' }).click();
  await observations.wait(({ state }) => state.settings.broadcastDelay === 45);
  await phone.getByRole('button', { name: 'Developer Replay', exact: true }).click();
  await phone.getByRole('combobox', { name: /^Matchup/ }).selectOption(cavaliers);
  const [left, right, table, preview] = await Promise.all([
    open(browser, theatre.url, 'left', portraitSettings),
    open(browser, theatre.url, 'right', portraitSettings),
    open(browser, theatre.url, 'table', tableSettings),
    open(browser, theatre.url, 'preview', { viewport: { width: 1440, height: 960 } }),
  ]);
  await visible(table.getByText('Syncing to broadcast', { exact: true }).first());
  const scoresAre = (score, timeout) => Promise.all([
    value(left, `${game(cavaliers)} ${homeScore}`, score, timeout),
    value(right, `${row(cavaliers)} ${homeScore}`, score, timeout),
    value(table, `${game(cavaliers)} ${homeScore}`, score, timeout),
    value(preview, `${row(cavaliers)} ${homeScore}`, score, timeout),
  ]);
  await scoresAre(49, hold + 8000);
  await value(left, points(mitchell), 16);
  assert.equal(await table.locator('[data-shot-id]').count(), 0);
  const filter = phone.getByRole('combobox', { name: /^Shot chart filter/ });
  assert.equal(await filter.inputValue(), 'all');
  assert.equal(await filter.locator('option:checked').innerText(), 'Both teams');

  const next = phone.getByRole('button', { name: 'Next play', exact: true });
  await next.click();
  const firstBatch = await observations.wait((packet) => updateOf(packet, ravens)?.homeScore === 27);
  const received = firstBatch.state.sports.feed.games[ravens].receivedAt;
  assert.equal(updateOf(firstBatch).homeScore, 49);
  assert.equal(playerPoints(firstBatch), 16);
  assert.equal(updateOf(firstBatch).shots.length, 0);

  await table.reload();
  await scoresAre(49);
  await value(left, points(mitchell), 16);
  assert.equal(await table.locator(marker(shotId)).count(), 0);
  // Inject the later corrections while the first shot is held, keeping their own release times separate.
  await delay(Math.max(0, received + 15_000 - Date.now()));
  await next.click();
  await next.click();
  const correctionBatch = await observations.wait((packet) => updateOf(packet, ravens)?.clock === '5:04');
  const correctionReceived = correctionBatch.state.sports.feed.games[ravens].receivedAt;
  await delay(Math.max(0, received + 30_000 - Date.now()));
  for (let index = 0; index < 3; index++) await next.click();
  await delay(Math.max(0, received + hold - 2500 - Date.now()));
  await scoresAre(49);
  assert.equal(await table.locator(marker(shotId)).count(), 0);
  await value(left, points(mitchell), 16);

  const firstRelease = await observations.wait((packet) => playerPoints(packet) === 19);
  assert.equal(firstRelease.state.sports.feed.games[cavaliers].releasedAt, received + hold);
  assert.ok(firstRelease.serverNow >= received + hold);
  for (const packet of observations.packets.filter(({ serverNow }) => serverNow >= received && serverNow < received + hold)) {
    assert.equal(updateOf(packet).homeScore, 49);
    assert.equal(playerPoints(packet), 16);
    assert.equal(updateOf(packet).shots.length, 0);
  }
  await scoresAre(52);
  await value(left, points(mitchell), 19);
  await visible(table.getByText('11:07', { exact: true }).first());
  await visible(table.locator(`${marker(shotId)}[data-shot-made="true"][data-shot-x="13"][data-shot-y="8"]`));
  assert.equal(await table.locator('[data-shot-id]').count(), 1);
  await visible(table.locator('[data-shot-highlight]').getByText(/Donovan Mitchell/));

  const destination = process.env.GRIFFITH_NBA_TEST_SCREENSHOTS;
  if (destination) {
    await mkdir(destination, { recursive: true });
    await Promise.all([
      left.screenshot({ path: join(destination, 'nba-left-portrait.jpg'), type: 'jpeg', quality: 91, animations: 'disabled' }),
      table.screenshot({ path: join(destination, 'nba-table-shot-chart.jpg'), type: 'jpeg', quality: 91, animations: 'disabled' }),
    ]);
  }
  await table.reload();
  await visible(table.locator(marker(shotId)));
  assert.equal(await table.locator(marker(shotId)).count(), 1);
  await filter.selectOption('away');
  await table.locator(marker(shotId)).waitFor({ state: 'detached' });
  await filter.selectOption(`player:${mitchell}`);
  await visible(table.locator(marker(shotId)));
  assert.match(await filter.locator('option:checked').innerText(), /Donovan Mitchell/);
  if (destination) {
    await filter.scrollIntoViewIfNeeded();
    await phone.screenshot({ path: join(destination, 'nba-phone-shot-filter.jpg'), type: 'jpeg', quality: 91, animations: 'disabled' });
  }
  await filter.selectOption('all');

  const correction = await observations.wait((packet) => packet.serverNow >= correctionReceived + hold && playerPoints(packet) === 18, hold);
  assert.ok(updateOf(correction).correction);
  await value(left, points(mitchell), 18);
  await visible(table.locator(`${marker(shotId)}[data-shot-x="15"][data-shot-y="14"]`));
  assert.equal(await table.locator(marker(shotId)).count(), 1);

  const noCoordinates = await observations.wait((packet) => playerPoints(packet, 'replay-mobley') === 16, hold);
  assert.equal(updateOf(noCoordinates).homeScore, 53);
  assert.equal(updateOf(noCoordinates).awayScore, 51, 'overturned White basket was removed from the official total');
  assert.equal(updateOf(noCoordinates).shots.length, 2, 'the missing coordinate attempt adds no marker and overturned marker is removed');
  await scoresAre(53);
  assert.equal(await table.locator(marker('cle-bos-shot-4')).count(), 0);
  assert.equal(await table.locator('[data-shot-id]').count(), 2);
});

test('NBA selection follows the exact Cavs ID through a shot outage, TV refresh and Custom assignment', { timeout: 65_000 }, async context => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('A Chromium installation is needed for the NBA integration tests.');
  const { theatre, browser } = await startBrowser(context, executablePath, 'nba-reconnect');
  const observations = observeStates(io(theatre.url), context);
  const [phone, left, table] = await Promise.all([
    open(browser, theatre.url, 'remote', phoneSettings),
    open(browser, theatre.url, 'left', portraitSettings),
    open(browser, theatre.url, 'table', tableSettings),
  ]);
  const cavsId = '0022600220';
  const otherId = '0022600221';
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  const picker = phone.getByRole('combobox', { name: /^Matchup/ });
  await picker.locator(`option[value="${otherId}"]`).waitFor({ state: 'attached' });
  await picker.selectOption(cavsId);
  const forCavs = state => state.sports.feed.games[cavsId]?.update;
  await observations.wait(({ state }) => state.sports.gameId === cavsId && forCavs(state)?.shots?.length === 1);
  await visible(left.locator(`${game(cavsId)} ${points('45')}`));
  await visible(table.locator(`${game(cavsId)} ${marker('1')}`));

  const outage = await observations.wait(({ state }) =>
    forCavs(state)?.nbaBox?.home.players[0]?.points === 2, 20_000);
  assert.equal(outage.state.sports.gameId, cavsId);
  assert.deepEqual(forCavs(outage.state).shots.map(shot => shot.id), ['1']);
  await table.reload();
  await visible(table.locator(`${game(cavsId)} ${marker('1')}`));
  await visible(table.locator(`${game(cavsId)} ${marker('2')}`), 20_000);
  await visible(left.locator(game(cavsId)));
  assert.equal(await picker.inputValue(), cavsId);
  assert.equal(await table.locator(game(otherId)).count(), 0);

  await phone.getByRole('button', { name: 'Custom', exact: true }).click();
  await phone.getByRole('combobox', { name: /^Left TV matchup/ }).selectOption(otherId);
  await phone.getByRole('combobox', { name: /^Coffee table matchup/ }).selectOption(cavsId);
  await visible(left.locator(game(otherId)));
  await visible(table.locator(`${game(cavsId)} ${marker('2')}`));
  const custom = await observations.wait(({ state }) => state.sports.assignments.left.gameId === otherId &&
    state.sports.assignments.table.gameId === cavsId);
  assert.equal(custom.state.sports.watchedId, cavsId);
});
