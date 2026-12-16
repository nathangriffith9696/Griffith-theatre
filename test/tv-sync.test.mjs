import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { createSportsHistory } from '../server/sports-history.mjs';
import { createTvSyncSession } from '../server/tv-sync.mjs';
import { getGame } from '../lib/sports.ts';
import { createDataDirectory, findChromium, open, startTheatre } from './harness.mjs';

test('TV sync measures raw receipts, rejects corrections, and scopes samples to the game and feed', () => {
  const game = getGame('bos-cle');
  const history = createSportsHistory();
  const start = Date.parse('2026-05-01T20:00:00');
  let now = start;
  let watched = game;
  let tune = 0;
  let delay = 20;
  const context = () => {
    const feed = history.scoreFeed(watched.id);
    return { gameId: watched.id, key: tune + ':' + (feed?.version ?? 0), scores: feed?.scores ?? [] };
  };
  const sync = createTvSyncSession(context, seconds => { delay = seconds; return true; }, () => now);
  const request = (action, fields = {}) => sync({ action, gameId: watched.id, ...fields });
  const receive = (seconds, awayScore, homeScore, provider = 'nba') => {
    now = start + seconds * 1000;
    history.ingest([{ game: watched, status: 'active', awayScore, homeScore }], now, provider);
  };
  const tap = seconds => {
    now = start + seconds * 1000;
    assert.equal(request('tap', { at: now }).status, 'enter');
  };
  receive(0, 51, 52);
  receive(10, 51, 52);
  tap(32);
  now = start + 45_000;
  assert.deepEqual(request('score', { away: 51, home: 52 }), {
    status: 'suggested', seconds: 32, delay: 32, feedBehind: false, sampleCount: 1,
  });
  assert.equal(delay, 20);
  assert.equal(request('apply', { delay: 32 }).applied, true);
  assert.equal(delay, 32);

  receive(46, 53, 52);
  tap(86);
  assert.equal(request('score', { away: 53, home: 52 }).delay, 36);
  receive(90, 53, 54);
  tap(121);
  assert.equal(request('score', { away: 53, home: 54 }).delay, 32);
  receive(122, 55, 54);
  tap(142);
  const latestThree = request('score', { away: 55, home: 54 });
  assert.equal(latestThree.sampleCount, 3);
  assert.equal(latestThree.delay, 31);

  tap(143);
  assert.equal(request('score', { away: 54, home: 53 }).status, 'retry');
  tap(144);
  assert.equal(request('score', { away: 57, home: 54 }).status, 'pending');
  now += 15_000;
  assert.equal(request('status').status, 'retry');
  assert.equal(delay, 32);

  receive(160, 55, 54, 'balldontlie');
  assert.equal(request('status').status, 'retry');
  tap(161);
  assert.equal(request('score', { away: 57, home: 54 }).status, 'pending');
  receive(165, 57, 54, 'balldontlie');
  const late = request('status');
  assert.equal(late.delay, 0);
  assert.equal(late.sampleCount, 1);
  assert.equal(late.feedBehind, true);
  receive(166, 55, 54, 'balldontlie');
  assert.equal(request('status').status, 'retry');

  tap(167);
  assert.equal(request('score', { away: 59, home: 54 }).status, 'pending');
  watched = getGame('cin-cle');
  tune++;
  assert.equal(request('status').status, 'retry');
  assert.equal(sync({ action: 'apply', gameId: game.id, delay: 0 }).status, 'retry');
  assert.equal(delay, 32);
});

test('the phone can sample and apply a replay score in Follow and change the Main TV game in Custom', async t => {
  const executablePath = await findChromium();
  if (!executablePath) return t.skip('Chromium is required for the remote test.');
  const theatre = await startTheatre(await createDataDirectory(t));
  t.after(theatre.stop);
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const phone = await open(browser, theatre.url, 'remote', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.getByRole('button', { name: 'Game Day', exact: true }).click();
  await phone.getByRole('button', { name: 'Developer Replay', exact: true }).click();
  await phone.getByRole('combobox', { name: 'Matchup' }).selectOption('replay-bos-cle');
  const manualDelay = phone.getByRole('spinbutton', { name: 'Broadcast delay (seconds)' });
  const slider = phone.getByRole('slider', { name: 'Adjust broadcast delay' });
  for (const width of [320, 390]) {
    await phone.setViewportSize({ width, height: 844 });
    const [fieldBounds, sliderBounds] = await Promise.all([manualDelay.boundingBox(), slider.boundingBox()]);
    assert.ok(fieldBounds && sliderBounds && fieldBounds.width > 60 &&
      fieldBounds.y + fieldBounds.height <= sliderBounds.y, 'the manual field has room above the slider');
    await manualDelay.tap();
    assert.equal(await manualDelay.evaluate(field => field === document.activeElement), true);
  }
  await manualDelay.fill('20');
  await phone.getByRole('button', { name: 'Apply delay', exact: true }).click();
  const tap = phone.getByRole('button', { name: 'Score changed on my TV' });
  const score = async (away, home) => {
    const boston = phone.getByRole('spinbutton', { name: 'Boston Celtics score' });
    const cleveland = phone.getByRole('spinbutton', { name: 'Cleveland Cavaliers score' });
    assert.equal(await boston.inputValue(), '');
    assert.equal(await cleveland.inputValue(), '');
    await boston.fill(String(away));
    await cleveland.fill(String(home));
    await phone.getByRole('button', { name: 'Check score' }).click();
  };
  await tap.click();
  await score(51, 52);
  await phone.getByText('Waiting briefly', { exact: false }).waitFor();
  await phone.getByRole('button', { name: 'Next play' }).click();
  await phone.getByText('The feed was behind your TV', { exact: false }).waitFor();
  await phone.getByRole('button', { name: 'Apply suggested delay' }).click();
  await phone.getByText('Applied delay:', { exact: false }).waitFor();
  assert.equal(await slider.inputValue(), '0');
  const right = await open(browser, theatre.url, 'right');
  await right.locator('[data-league-game="replay-bos-cle"] [data-score-side="home"]').filter({ hasText: /^52$/ }).waitFor();
  await phone.getByRole('button', { name: 'Custom', exact: true }).click();
  await tap.click();
  await score(60, 60);
  await phone.getByText('Waiting briefly', { exact: false }).waitFor();
  await phone.getByRole('combobox', { name: 'Main TV matchup' }).selectOption('replay-cin-cle');
  await tap.click();
  await phone.getByRole('spinbutton', { name: 'Cincinnati Bengals score' }).waitFor();
  await phone.getByRole('spinbutton', { name: 'Cleveland Browns score' }).waitFor();
  assert.equal(await phone.getByText('Waiting briefly', { exact: false }).count(), 0);
});
