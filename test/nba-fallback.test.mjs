import assert from 'node:assert/strict';
import test from 'node:test';
import { createDataDirectory } from './harness.mjs';
import { createNbaLiveProvider } from '../server/nba-live-provider.mjs';
import { createSportsCredentials } from '../server/sports-credentials.mjs';
import { createSportsHistory } from '../server/sports-history.mjs';

const tip = '2026-12-15T00:00:00Z';
const cavsId = '0022600220';
const otherId = '0022600221';
const fallbackId = 'bdl-nba-220';
const cavs = { gameId: cavsId, gameStatus: 2, gameTimeUTC: tip, period: 3,
  homeTeam: { teamTricode: 'CLE', score: 65, periods: [{ period: 3, score: 11 }], players: [] },
  awayTeam: { teamTricode: 'BOS', score: 60, periods: [{ period: 3, score: 9 }], players: [] } };
const other = { ...cavs, gameId: otherId,
  homeTeam: { teamTricode: 'NYK', score: 72 }, awayTeam: { teamTricode: 'CHI', score: 67 } };
const fallbackGame = { id: 220, datetime: tip, status: '3rd Qtr', period: 3,
  home_team: { id: 6, abbreviation: 'CLE' }, visitor_team: { id: 2, abbreviation: 'BOS' },
  home_team_score: 62, visitor_team_score: 60, home_q3: 8, visitor_q3: 9 };

test('NBA 403 falls back, empty recovery stays empty, and a unique tip preserves the watched ID and delay', async context => {
  const directory = await createDataDirectory(context);
  const requests = [];
  let now = 100_000;
  let slate;
  context.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    requests.push(url.pathname);
    if (url.hostname === 'api.balldontlie.io') {
      return Response.json({ data: url.pathname === '/v1/games' ? [fallbackGame] : [], meta: { next_cursor: null } });
    }
    if (url.pathname.includes('/scoreboard/')) {
      return slate ? Response.json({ scoreboard: { games: slate } }) : new Response(null, { status: 403 });
    }
    if (url.pathname.endsWith(`boxscore_${cavsId}.json`)) return Response.json({ game: cavs });
    if (url.pathname.endsWith(`playbyplay_${cavsId}.json`)) return Response.json({ game: {
      gameId: cavsId, actions: [{ actionNumber: 5, actionType: '3pt', isFieldGoal: 1, teamTricode: 'CLE',
        personId: 45, shotResult: 'Made', side: 'right', x: 85, y: 41 }],
    } });
    throw new Error('unexpected detail request');
  });
  const nba = createNbaLiveProvider({ now: () => now, interval: 100, playByPlay: true });
  const { provider } = createSportsCredentials(directory, 'fixture', () => {}, nba);
  context.after(provider.stop);
  const history = createSportsHistory();
  const observed = [];
  const poll = () => provider.poll(result => {
    if (result.league !== 'NBA') return;
    observed.push(result);
    history.markLeague('NBA', result.status, now, result);
    history.ingest(result.updates, now);
    history.setActive('NBA', result.updates);
  });
  const view = at => history.project({ watchedId: fallbackId, delay: 45, now: at });

  await poll();
  assert.equal(observed.at(-1).primaryError, 'HTTP 403');
  assert.equal(observed.at(-1).scoreSource, 'balldontlie');
  assert.equal(view(now).games[fallbackId].update, null);
  provider.watch(fallbackId, view(now).games[fallbackId].game);
  assert.equal(view(145_000).games[fallbackId].update.homeScore, 62);

  now = 145_000;
  slate = [];
  await poll();
  assert.equal(observed.at(-1).scoreSource, 'nba');
  assert.deepEqual(observed.at(-1).updates, []);
  assert.equal(requests.filter(path => path === '/v1/games').length, 1);
  assert.equal(view(now).games[fallbackId].update.homeScore, 62);
  assert.equal(view(now).games[fallbackId].stale, true);

  now = 150_000;
  slate = [other, cavs, { ...cavs, gameId: '0022600222' }];
  await poll();
  assert.equal(requests.some(path => /boxscore|playbyplay/.test(path)), false);
  assert.equal(view(now + 45_000).games[fallbackId].update.homeScore, 62);

  now = 155_000;
  slate = [other, cavs, { ...cavs, gameId: '0022600223', gameTimeUTC: '2026-12-16T00:00:00Z' }];
  await poll();
  assert.deepEqual(requests.filter(path => /boxscore|playbyplay/.test(path)).map(path => path.split('/').at(-1)),
    [`boxscore_${cavsId}.json`, `playbyplay_${cavsId}.json`]);
  assert.equal(view(199_999).games[fallbackId].update.homeScore, 62);
  assert.equal(view(199_999).games[fallbackId].scoreUpdatedAt, 100_000);
  assert.equal(view(now).games[otherId].update.homeScore, 72);
  const recovered = view(200_000).games[fallbackId];
  assert.equal(recovered.scoreUpdatedAt, 155_000);
  assert.equal(recovered.update.game.id, fallbackId);
  assert.equal(recovered.update.homeScore, 65);
  assert.equal(recovered.update.scoreSource, 'nba');
  assert.equal(recovered.update.shots.length, 1);
  assert.ok(recovered.update.nbaBox);
});
