import assert from 'node:assert/strict';
import test from 'node:test';
import { createLiveSportsProvider, normalizeBallDontLieGame } from '../server/live-sports-provider.mjs';

const game = {
  id: 9182,
  visitor_team: { id: 8, abbreviation: 'CLE', full_name: 'Cleveland Browns' },
  home_team: { id: 31, abbreviation: 'SEA', location: 'Seattle', name: 'Seahawks', full_name: 'Seattle Seahawks' },
  visitor_team_score: 21,
  home_team_score: 17,
};

const easternEvening = Date.parse('2026-12-09T03:00:00Z');
const emptySlate = () => Response.json({ data: [], meta: { next_cursor: null } });

test('normalizes the documented NFL Games response without inventing field data or exposing scores in metadata', () => {
  const update = normalizeBallDontLieGame('NFL', {
    ...game, status_state: 'in_progress', status: '10:41 - 3rd',
    summary: 'A recap belongs only in the final snapshot.', visitor_team_q1: 7, home_team_q1: 10,
  });
  assert.equal(update.game.id, 'bdl-nfl-9182');
  assert.equal(update.game.away.id, 'nfl-cle');
  assert.match(update.game.away.logo, /^\/api\/team-logo\//);
  assert.equal(update.game.home.fullName, 'Seattle Seahawks');
  assert.match(update.game.home.logo, /^\/api\/team-logo\//);
  assert.deepEqual(update.game.openingScore, [0, 0]);
  assert.equal(update.status, 'active');
  assert.equal(update.period, 'Q3');
  assert.equal(update.clock, '10:41');
  assert.equal(update.awayScore, 21);
  assert.deepEqual(update.stats, [{ label: 'Q1 points', away: 7, home: 10 }]);
  assert.equal(update.football, undefined);
  assert.equal(update.event, undefined);
  assert.equal(update.play, undefined);

  const final = normalizeBallDontLieGame('NFL', {
    ...game, status_state: 'final', status: 'Final/OT', summary: 'Game recap.', date: '2026-12-06',
  });
  assert.equal(final.status, 'final');
  assert.equal(final.game.gameDate, '2026-12-06');
  assert.equal(final.play, 'Game recap.');
  assert.equal(final.clock, null);
});

test('recognizes halftime, intermissions and overtime without mistaking a scheduled NBA start time for a game clock', () => {
  const visitor_team = { id: 6, abbreviation: 'CLE', city: 'Cleveland', name: 'Cavaliers' };
  const home_team = { id: 2, abbreviation: 'BOS', city: 'Boston', name: 'Celtics' };
  const nba = { ...game, visitor_team, home_team };
  const halftime = normalizeBallDontLieGame('NBA', { ...nba, status: 'Halftime', period: 2, time: '0:00' });
  assert.equal(halftime.game.away.id, 'nba-cle');
  assert.equal(halftime.status, 'active');
  assert.equal(halftime.period, 'Halftime');
  assert.equal(halftime.clock, null);
  assert.equal(halftime.shots, undefined);

  const intermission = normalizeBallDontLieGame('NBA', { ...nba, status: 'End of 3rd', period: 3, time: '0:00' });
  assert.equal(intermission.status, 'active');
  assert.equal(intermission.period, 'End Q3');
  assert.equal(intermission.clock, null);
  const overtime = normalizeBallDontLieGame('NBA', { ...nba, status: '2OT', period: 6, time: '2:15' });
  assert.equal(overtime.status, 'active');
  assert.equal(overtime.period, '2OT');
  assert.equal(overtime.clock, '2:15');
  const quarterClock = normalizeBallDontLieGame('NBA', { ...nba, status: '2nd Qtr', period: 2, time: 'Q2 10:49' });
  assert.equal(quarterClock.clock, '10:49');
  const overtimeClock = normalizeBallDontLieGame('NBA', { ...nba, status: '2OT', period: 6, time: '2OT 1:05.2' });
  assert.equal(overtimeClock.clock, '1:05.2');

  const upcoming = normalizeBallDontLieGame('NBA', { ...nba, status: '7:00 PM ET', period: 0 });
  assert.equal(upcoming.status, 'upcoming');
  assert.equal(upcoming.clock, null);
  assert.equal(upcoming.awayScore, null);
  assert.equal(normalizeBallDontLieGame('NBA', { ...nba, status: 'Final', period: 4 }).status, 'final');
  assert.equal(normalizeBallDontLieGame('NBA', { ...nba, status_state: 'suspended', period: 4 }), null);
});

test('publishes each league as soon as it arrives and backs off independently on ordinary failures', async () => {
  let now = easternEvening;
  const seen = [];
  const calls = [];
  const nba = Promise.withResolvers();
  const nflReceived = Promise.withResolvers();
  const provider = createLiveSportsProvider({
    key: 'fixture-key',
    now: () => now,
    fetchImpl(url, options) {
      assert.equal(url.origin, 'https://api.balldontlie.io');
      assert.equal(options.headers.Authorization, 'fixture-key');
      assert.equal(options.redirect, 'error');
      assert.equal(url.searchParams.get('per_page'), '100');
      assert.deepEqual(url.searchParams.getAll('dates[]'), ['2026-12-07', '2026-12-08', '2026-12-09']);
      calls.push(url.pathname);
      return url.pathname === '/nfl/v1/games' ? Promise.resolve(emptySlate()) : nba.promise;
    },
  });

  const batch = provider.poll(result => {
    seen.push(result);
    if (result.league === 'NFL') nflReceived.resolve();
  });
  await nflReceived.promise;
  assert.deepEqual(seen, [{ league: 'NFL', status: 'ok', updates: [], checkedAt: easternEvening }]);
  assert.deepEqual(await provider.poll(), []);
  now += 1000;
  nba.resolve(new Response('server failure', { status: 503 }));
  assert.deepEqual(await batch, [
    ...seen.slice(0, 1), { league: 'NBA', status: 'unavailable', updates: [], checkedAt: now },
  ]);
  now = easternEvening + 31_000;
  assert.deepEqual((await provider.poll()).map(result => result.league), ['NFL']);
  assert.deepEqual(calls, ['/nfl/v1/games', '/v1/games', '/nfl/v1/games']);
});

test('honors shared rate-limit backoff, halts delivery on stop, and skips all requests when unconfigured', async () => {
  let now = easternEvening;
  let calls = 0;
  const provider = createLiveSportsProvider({
    key: 'fixture-key',
    now: () => now,
    async fetchImpl(url) {
      calls++;
      return calls <= 2 && url.pathname === '/v1/games'
        ? new Response(null, { status: 429, headers: { 'retry-after': '90' } })
        : emptySlate();
    },
  });

  assert.deepEqual((await provider.poll()).map(result => result.status), ['ok', 'unavailable']);
  now += 89_999;
  assert.deepEqual(await provider.poll(), []);
  assert.equal(calls, 2);
  now++;
  assert.equal((await provider.poll()).length, 2);

  const pending = createLiveSportsProvider({
    key: 'fixture-key',
    now: () => now,
    fetchImpl(_url, { signal }) {
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
  });
  const abandoned = pending.poll(() => assert.fail('Stopped poll must not publish a result.'));
  pending.stop();
  assert.deepEqual(await abandoned, []);
  assert.deepEqual(await pending.poll(), []);

  const missing = createLiveSportsProvider({ fetchImpl: () => assert.fail('Missing keys must not issue network requests.') });
  assert.deepEqual((await missing.poll()).map(result => result.status), ['unconfigured', 'unconfigured']);
  assert.deepEqual(await missing.poll(), []);
  missing.stop();
  assert.equal((await missing.poll()).length, 2);
});
