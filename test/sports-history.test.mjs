import assert from 'node:assert/strict';
import test from 'node:test';
import { replaySpeeds } from '../lib/live-sports.ts';
import { getGame } from '../lib/sports.ts';
import { createFootballEvents, createShotEvents } from '../server/sports-events.mjs';
import { createSportsHistory } from '../server/sports-history.mjs';
import { createSportsRuntime } from '../server/sports-runtime.mjs';

function snapshot(id, homeScore, fields = {}) {
  return { game: getGame(id), awayScore: 14, homeScore, period: 'Q3', clock: '8:48', status: 'active', ...fields };
}

test('a simultaneous score is released elsewhere immediately while every watched field waits 45 seconds', () => {
  const history = createSportsHistory();
  const watchedId = 'cin-cle';
  const touchdown = snapshot(watchedId, 17, {
    clock: '1:21', play: 'Touchdown fixture', stats: [{ label: 'Total yards', away: 221, home: 277 }],
    football: { possession: 'home', yard: 0, direction: -1, down: 1, distance: 0, goalToGo: true },
    event: 'touchdown',
  });
  const project = (now, delay = 45) => history.project({ watchedId, delay, now });
  history.ingest([snapshot(watchedId, 10), snapshot('pit-bal', 20)], 1000);
  assert.equal(project(45_999).games[watchedId].update, null);
  assert.equal(project(46_000).games[watchedId].update.homeScore, 10);
  history.ingest([touchdown, snapshot('pit-bal', 27)], 50_000);
  const first = project(50_000);
  assert.equal(first.games['pit-bal'].update.homeScore, 27);
  assert.equal(first.games[watchedId].update.homeScore, 10);
  assert.equal(first.games[watchedId].update.clock, '8:48');
  assert.equal(first.games[watchedId].update.event, undefined);
  assert.equal(first.games[watchedId].update.football, undefined);
  assert.equal(first.games[watchedId].update.stats, undefined);
  assert.ok(!JSON.stringify(first).includes('Touchdown fixture'));
  assert.deepEqual(first.choices.find(({ id }) => id === watchedId).openingScore, [0, 0]);
  assert.equal(project(94_999).games[watchedId].update.homeScore, 10);
  assert.equal(project(95_000).games[watchedId].update.homeScore, 17);
  assert.equal(project(95_000).games[watchedId].update.event, 'touchdown');
  assert.equal(project(95_000).games[watchedId].releasedAt, 95_000);
  const held = project(95_000, 180).games[watchedId];
  assert.equal(held.update.homeScore, 17);
  assert.equal(held.releasedAt, 95_000);
});

test('final and stale states preserve the last eligible observation through delay changes', () => {
  const history = createSportsHistory();
  const watchedId = 'cin-cle';
  history.ingest([snapshot(watchedId, 10)], 1000);
  history.ingest([snapshot(watchedId, 13, { status: 'final', period: 'Final' })], 100_000);
  history.markLeague('NFL', 'unavailable', 101_000);
  const during = history.project({ watchedId, delay: 45, now: 144_999 });
  assert.equal(during.games[watchedId].stale, true);
  assert.equal(during.games[watchedId].update.status, 'active');
  assert.equal(during.games[watchedId].update.homeScore, 10);
  const after = history.project({ watchedId, delay: 45, now: 145_000 });
  assert.equal(after.games[watchedId].update.status, 'final');
  assert.equal(after.games[watchedId].update.homeScore, 13);
  assert.ok(!after.choices.some(({ id }) => id === watchedId));
});

test('NBA margin begins at the first observed score and holds later observations and corrections', () => {
  const history = createSportsHistory();
  const watchedId = 'bos-cle';
  history.ingest([snapshot(watchedId, 49, { awayScore: 51, period: 'Halftime' })], 1000);
  history.ingest([snapshot(watchedId, 51, { awayScore: 51, period: 'Q3' })], 10_000);
  history.ingest([snapshot(watchedId, 50, { awayScore: 51, period: 'Q3', correction: true })], 12_000);
  const project = (now) => history.project({ watchedId, delay: 45, now }).games[watchedId];
  assert.deepEqual(project(45_999).margin, []);
  assert.deepEqual(project(54_999).margin, [{ at: 1000, value: -2 }]);
  assert.deepEqual(project(57_000).margin, [{ at: 1000, value: -2 }, { at: 10_000, value: 0 }, { at: 12_000, value: -1 }]);
  assert.equal(project(57_000).update.correction, true);
});

test('duplicate football events do not celebrate and a correction restores the reported position', () => {
  const apply = createFootballEvents();
  const before = { possession: 'home', yard: 8, direction: -1, down: 2, distance: 8, goalToGo: true };
  const first = { id: 'line', sequence: 1, revision: 0, position: before, driveId: 'home-1' };
  const touchdown = { id: 'td', sequence: 2, revision: 0, position: { ...before, yard: 0 }, driveId: 'home-1', event: 'touchdown' };
  assert.equal(apply([first]).football.yard, 8);
  assert.equal(apply([touchdown]).event, 'touchdown');
  assert.equal(apply([touchdown]).event, undefined);
  const correction = apply([{ ...touchdown, revision: 1, voided: true }]);
  assert.equal(correction.football.yard, 8);
  assert.equal(correction.correction, true);
  assert.equal(correction.event, undefined);
  assert.equal(apply([touchdown]).football.yard, 8);
});

test('confirmed shot IDs deduplicate, corrections replace and invalid coordinates stay absent', () => {
  const apply = createShotEvents();
  const shot = { id: 'shot1', sequence: 1, revision: 0, shot: { x: 32, y: 44, side: 'home', made: true, points: 2 } };
  const unknown = { id: 'shot2', sequence: 2, revision: 0, shot: { side: 'away', made: true, points: 3 } };
  assert.equal(apply([shot, unknown, shot]).shots.length, 1);
  const corrected = apply([{ ...shot, revision: 1, shot: { ...shot.shot, made: false } }]);
  assert.equal(corrected.shots.length, 1);
  assert.equal(corrected.shots[0].made, false);
  assert.equal(corrected.correction, true);
  assert.equal(apply([shot]).shots[0].made, false);
});


test('developer replay uses each supported rate and Next advances one frame while paused', () => {
  const gameId = 'replay-cin-cle';
  const sports = { follow: true, gameId, assignments: {} };
  const start = 100_000;
  for (const speed of replaySpeeds) {
    const runtime = createSportsRuntime(undefined, () => {}, () => start);
    const score = (now) => runtime.project(sports, 0, now).games[gameId].update.homeScore;
    try {
      runtime.setSource('replay', start);
      runtime.replay('speed', speed, start);
      runtime.replay('play', undefined, start);
      const boundary = start + 10_000 / speed;
      runtime.replay('pause', undefined, boundary - 1);
      assert.equal(score(boundary - 1), 10, `${speed}× initial score`);
      assert.deepEqual(runtime.replaySettings(), { playing: false, speed });
      runtime.replay('play', undefined, boundary - 1);
      runtime.replay('pause', undefined, boundary);
      assert.equal(score(boundary), 17, `${speed}× advanced score`);
      runtime.replay('next', undefined, boundary + 100);
      const next = runtime.project(sports, 0, boundary + 100).games[gameId].update;
      assert.equal(next.homeScore, 17);
      assert.equal(next.event, undefined, 'duplicate touchdown does not celebrate twice');
    } finally {
      runtime.close();
    }
  }
});
