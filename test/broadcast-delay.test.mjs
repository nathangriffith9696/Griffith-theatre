import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createDataDirectory, findChromium, observeStates, open, startTheatre } from './harness.mjs';

const cavs = 'replay-bos-cle';
const ravens = 'replay-pit-bal';
const knicks = 'replay-chi-nyk';
const browns = 'replay-cin-cle';
const newShot = '[data-shot-id="cle-bos-shot-2"]';
const nextShot = '[data-shot-id="cle-bos-shot-3"]';
const points = '[data-nba-player-id="replay-mitchell"] [data-player-stat="points"]';
const score = '[data-score-side="home"]';
const gameFrom = ({ state }, id) => state.sports.feed.games[id];
const expectText = (page, selector, text) => page.locator(selector).filter({ hasText: new RegExp(`^${text}$`) }).first().waitFor();

async function choose(phone, label, id) {
  await phone.getByRole('combobox', { name: label }).selectOption(id);
}

test('phone adjustments accumulate, preserve the held broadcast, and release newly eligible NBA and NFL updates', { timeout: 65_000 }, async (t) => {
  const executablePath = await findChromium();
  if (!executablePath) return t.skip('Chromium is required for the remote and display test.');
  const theatre = await startTheatre(await createDataDirectory(t));
  t.after(theatre.stop);
  const observations = observeStates(io(theatre.url), t);
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const [phone, left, table, right] = await Promise.all([
    open(browser, theatre.url, 'remote', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }),
    open(browser, theatre.url, 'left', { viewport: { width: 720, height: 1280 } }),
    open(browser, theatre.url, 'table', { viewport: { width: 1280, height: 720 } }),
    open(browser, theatre.url, 'right', { viewport: { width: 720, height: 1280 } }),
  ]);
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  const slower = phone.getByRole('button', { name: 'Table is ahead · add 5s', exact: true });
  const faster = phone.getByRole('button', { name: 'Table is behind · subtract 5s', exact: true });
  const confirmed = async seconds => {
    const readout = phone.locator(`[data-confirmed-delay="${seconds}"]`);
    await readout.waitFor();
    assert.match(await readout.innerText(), new RegExp(`Current delay ${seconds}s`));
  };
  const setDelay = async seconds => {
    await phone.getByRole('spinbutton', { name: 'Broadcast delay (seconds)' }).fill(String(seconds));
    await phone.getByRole('button', { name: 'Apply delay', exact: true }).click();
    await confirmed(seconds);
  };
  const next = phone.getByRole('button', { name: 'Next play', exact: true });
  await setDelay(178);
  await slower.click();
  await confirmed(180);
  await setDelay(2);
  await faster.click();
  await confirmed(0);

  await phone.getByRole('button', { name: 'Developer Replay', exact: true }).click();
  await choose(phone, /^Matchup$/, cavs);
  await phone.getByRole('button', { name: 'Custom', exact: true }).click();
  await choose(phone, 'Main TV matchup', cavs);
  await choose(phone, 'Left TV matchup', cavs);
  await choose(phone, 'Right TV matchup', cavs);
  await choose(phone, 'Coffee table matchup', cavs);
  const leagueCavsScore = '[data-league-game="replay-bos-cle"] ' + score;
  await expectText(right, leagueCavsScore, '49');
  await expectText(table, score, '49');
  await expectText(left, points, '16');
  const baseline = gameFrom(observations.packets.at(-1), cavs);
  await setDelay(20);
  await slower.dblclick({ delay: 0 });
  await confirmed(30);
  const adjusted = await observations.wait(({ state }) => state.settings.broadcastDelay === 30);
  assert.equal(gameFrom(adjusted, cavs).update.homeScore, 49);
  assert.equal(gameFrom(adjusted, cavs).releasedAt, baseline.releasedAt);
  await expectText(table, score, '49');

  await next.click();
  const immediate = await observations.wait(packet => gameFrom(packet, ravens)?.update?.homeScore === 27);
  const received = gameFrom(immediate, ravens).receivedAt;
  assert.equal(gameFrom(immediate, cavs).update.homeScore, 49);
  await expectText(right, leagueCavsScore, '49');
  await table.reload();
  await expectText(table, score, '49');
  await expectText(left, points, '16');
  assert.equal(await table.locator(newShot).count(), 0);

  await delay(Math.max(0, received + 6000 - Date.now()));
  await next.click();
  const nextBatch = await observations.wait(packet => gameFrom(packet, knicks)?.update?.awayScore === 111);
  const nextReceived = gameFrom(nextBatch, knicks).receivedAt;
  await expectText(right, '[data-league-game="replay-chi-nyk"] [data-score-side="away"]', '111');
  await expectText(right, leagueCavsScore, '49');
  const firstRelease = await observations.wait(packet => gameFrom(packet, cavs)?.update?.homeScore === 52, 35_000);
  assert.ok(firstRelease.serverNow >= received + 30_000);
  assert.equal(gameFrom(firstRelease, cavs).releasedAt, received + 30_000);
  for (const packet of observations.packets.filter(({ serverNow }) => serverNow >= received && serverNow < received + 30_000)) {
    assert.equal(gameFrom(packet, cavs).update.homeScore, 49);
    assert.equal(gameFrom(packet, cavs).update.nbaBox.home.players.find(player => player.id === 'replay-mitchell').points, 16);
    assert.equal(gameFrom(packet, cavs).update.shots.length, 0);
  }
  await expectText(left, points, '19');
  await expectText(right, leagueCavsScore, '52');
  await table.locator(newShot).waitFor();
  await delay(Math.max(0, nextReceived + 25_000 - Date.now() + 50));
  assert.equal(await table.locator(nextShot).count(), 0);
  await faster.click();
  await confirmed(25);
  const reduced = await observations.wait(packet => packet.state.settings.broadcastDelay === 25);
  assert.ok(gameFrom(reduced, cavs).update.shots.some(shot => shot.id === 'cle-bos-shot-3'));
  assert.ok(reduced.serverNow < nextReceived + 30_000);
  await table.locator(nextShot).waitFor();
  assert.equal(await table.locator(newShot).count(), 1);
  await slower.click();
  await confirmed(30);
  const raised = await observations.wait(({ state }) => state.revision > reduced.state.revision && state.settings.broadcastDelay === 30);
  assert.ok(raised.serverNow < nextReceived + 30_000);
  assert.equal(gameFrom(raised, cavs).releasedAt, gameFrom(reduced, cavs).releasedAt);
  await table.locator(nextShot).waitFor();
  assert.equal(await table.locator(newShot).count(), 1);

  await phone.getByRole('button', { name: 'Simulation', exact: true }).click();
  await setDelay(0);
  await phone.getByRole('button', { name: 'Developer Replay', exact: true }).click();
  await choose(phone, /^Matchup$/, browns);
  await table.locator('[data-field-yard="8"]').waitFor();
  await slower.click();
  await confirmed(5);
  await next.click();
  const nextNfl = await observations.wait(packet => packet.state.revision > raised.state.revision &&
    packet.state.sports.gameId === browns && gameFrom(packet, ravens)?.update?.homeScore === 27);
  assert.equal(gameFrom(nextNfl, browns).update.football.yard, 8);
  await table.locator('[data-field-yard="0"]').waitFor();
  const nflRelease = await observations.wait(packet => packet.serverNow > nextNfl.serverNow &&
    gameFrom(packet, browns)?.update?.football?.yard === 0);
  assert.ok(nflRelease.serverNow >= gameFrom(nextNfl, ravens).receivedAt + 5000);
  const touchdown = table.locator('[data-football-event="touchdown"]');
  await touchdown.waitFor({ state: 'attached' });
  await touchdown.waitFor({ state: 'detached' });
  await slower.click();
  await confirmed(10);
  const nflRaised = await observations.wait(({ state }) => state.revision > nflRelease.state.revision && state.settings.broadcastDelay === 10);
  assert.equal(gameFrom(nflRaised, browns).releasedAt, gameFrom(nflRelease, browns).releasedAt);
  await table.locator('[data-field-yard="0"]').waitFor();
  assert.equal(await touchdown.count(), 0);
});
