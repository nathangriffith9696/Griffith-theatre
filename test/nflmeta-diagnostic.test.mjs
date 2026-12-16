import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { getGame } from '../lib/sports.ts';
import { createNflMetaDiagnostic, createNflMetaWatcher } from '../server/nflmeta-diagnostic.mjs';
import { createSportsRuntime } from '../server/sports-runtime.mjs';

const gameId = 22804;
const play = (play_number, fields = {}) => ({
  game_id: gameId, play_number, play_type: 'rush', yardline_100: 76, yards_to_go: 10, ...fields,
});
const board = (last_play_number, situation, fields = {}) => ({
  meta: { available: true, stale: false, recommended_poll_seconds: 10 },
  data: [{ game_id: gameId, phase: 'in', period: 3, clock: '6:24',
    away_team: { abbr: 'CIN', score: 14 }, home_team: { abbr: 'CLE', score: 10 },
    play_sync: { status: 'matched', last_play_number }, situation, ...fields }],
});
const spot = (yardline_100, down, distance) => ({
  possession_abbr: 'CLE', yardline_100, down, distance, field_position_source: 'situation_text',
});
const timeline = (...data) => ({ data, meta: { has_more: false } });

test('NFLMeta requires exact scoreboard evidence, tracks a batch and revisions, and separates timing evidence', () => {
  const watcher = createNflMetaDiagnostic(gameId);
  const take = (receivedAt, scoreboard, rows, snapTimes) =>
    watcher.observe({ receivedAt, scoreboard, timeline: timeline(...rows), delaySeconds: 45, snapTimes });
  const first = take(1_000, board(11, spot(76, 1, 10)), [play(10)]);
  assert.equal(first.report.missingSpots, 1);
  assert.equal(first.spot, null, 'the prior play start and unrelated scoreboard cannot establish the next spot');

  const batch = take(11_000, board(30, spot(64, 1, 10)), [play(30), play(20), play(10)]);
  assert.deepEqual(batch.report.plays.map(row => row.number), [10, 20, 30]);
  assert.equal(batch.report.batches, 1);
  assert.equal(batch.report.batchedPlays, 2);
  assert.equal(batch.report.missingSpots, 2);
  assert.equal(batch.report.plays[2].firstSpotAt, 11_000);
  assert.equal(batch.report.plays[2].readyBeforeNextSnap, null);

  const corrected = take(21_000, board(30, spot(65, 2, 7)), [play(30, { description: 'Penalty correction' }), play(40)]);
  assert.equal(corrected.report.plays[2].eligibleAt, 56_000);
  assert.equal(corrected.report.plays[2].firstSpotAt, 11_000);
  assert.equal(corrected.report.plays[2].spot.yardsFromGoal, 65);
  assert.ok(corrected.report.corrections > 0);
  assert.equal(corrected.report.plays[2].readyBeforeNextSnap, null, 'the next row was received later but its snap time is unknown');
  const measured = take(31_000, null, [play(40)], { 40: 10_500 });
  assert.equal(measured.report.plays[2].readyBeforeNextSnap, false, 'the snap occurred before the first confirmed spot');

  const stale = board(40, spot(40, 1, 10));
  stale.meta.stale = true;
  assert.equal(take(41_000, stale, [play(40)]).spot, null);
});

test('the NFLMeta field observation and score share the watched delay while another game remains live', async () => {
  let now = 100_000;
  const game = { ...getGame('cin-cle'), id: 'bdl-nfl-7' };
  const other = { ...getGame('pit-bal'), id: 'bdl-nfl-8' };
  const update = (matchup, homeScore) => ({ game: matchup, status: 'active', awayScore: 14, homeScore, clock: '7:00', period: 'Q3' });
  let otherScore = 10;
  const provider = { async poll() {
    return [{ league: 'NFL', status: 'ok', checkedAt: now, updates: [update(game, 7), update(other, otherScore)] }];
  } };
  const requests = [];
  const nflMeta = createNflMetaWatcher({
    key: 'test-key', gameId, watchedId: game.id, clock: () => now, log: () => {},
    fetchImpl: async (url, options) => {
      requests.push(url.pathname);
      assert.equal(options.headers['X-NFLMeta-Key'], 'test-key');
      return Response.json(url.pathname.endsWith('plays') ? timeline(play(10)) : board(10, spot(76, 1, 10)));
    },
  });
  const runtime = createSportsRuntime(provider, () => {}, () => now, nflMeta);
  const sports = { follow: true, gameId: game.id, assignments: {} };
  const project = (when = now) => runtime.project(sports, 45, when).games;
  try {
    runtime.setSource('live', now);
    runtime.providerChanged();
    await setImmediate();
    assert.equal(project()[game.id].update, null);
    assert.equal(requests.length, 0, 'no supplemental requests until a watched matchup is selected');
    now += 5000;
    otherScore = 17;
    runtime.providerChanged();
    await setImmediate();
    assert.equal(requests.length, 2);
    assert.equal(project()[other.id].update.homeScore, 17);
    assert.equal(project(149_999)[game.id].update.homeScore, 7);
    assert.equal(project(149_999)[game.id].update.football, undefined);
    const released = project(150_000)[game.id];
    assert.equal(released.update.homeScore, 10);
    assert.deepEqual(released.update.football, { possession: 'home', direction: -1,
      yard: 76, down: 1, distance: 10, goalToGo: false });
  } finally {
    runtime.close();
  }
});
