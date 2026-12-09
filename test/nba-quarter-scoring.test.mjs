import assert from 'node:assert/strict';
import test from 'node:test';
import { nbaQuarterScoring } from '../lib/nba-quarter-scoring.ts';
import { providerTeam, resolveTheme, TEAMS } from '../lib/sports-branding.ts';
import { getGame } from '../lib/sports.ts';
import { initialState } from '../lib/theatre.ts';
import { createSportsHistory } from '../server/sports-history.mjs';

const game = getGame('bos-cle');
const q3 = {
  game, status: 'active', period: 'Q3', clock: null, awayScore: 75, homeScore: 82,
  stats: [{ label: 'Q1 points', away: 25, home: 33 }, { label: 'Q2 points', away: 30, home: 35 }, { label: 'Q3 points', away: 20, home: 14 }],
};

test('Q3 quarter scoring, totals and lead trend all use eligible observations', () => {
  const history = createSportsHistory();
  history.ingest([q3], 0);
  history.ingest([{ ...q3, awayScore: 78, stats: [...q3.stats.slice(0, 2), { label: 'Q3 points', away: 23, home: 14 }] }], 50_000);
  const release = now => history.project({ watchedId: game.id, delay: 45, now }).games[game.id];
  assert.equal(release(44_999).update, null);
  const held = release(94_999);
  const comparison = nbaQuarterScoring(held.update, held);
  assert.equal(comparison.label, '3rd quarter scoring');
  assert.deepEqual(comparison.selected, { number: 3, label: 'Q3', away: 20, home: 14 });
  assert.deepEqual(comparison.margins, [8, 13, 7]);
  assert.equal(held.update.awayScore, 75);
  const released = release(95_000);
  assert.equal(released.update.awayScore, 78);
  assert.equal(nbaQuarterScoring(released.update, released).selected.away, 23);
});

test('halftime, future periods, missing splits and second overtime are explicit', () => {
  const halftime = nbaQuarterScoring({ ...q3, period: 'Halftime' }, { margin: [] });
  assert.equal(halftime.label, '2nd quarter scoring');
  assert.equal(halftime.visible[2].away, null);
  const overtime = nbaQuarterScoring({ ...q3, period: '2OT', stats: [{ label: 'OT 2 points', away: 0, home: '–' }] }, { margin: [] });
  assert.equal(overtime.label, '2OT scoring');
  assert.equal(overtime.selected.away, 0);
  assert.equal(overtime.selected.home, null);
  assert.equal(nbaQuarterScoring({ ...q3, period: null }, { margin: [] }).selected, null);
});

test('all current team identities map by league, provider ID and abbreviation', () => {
  const catalogs = {
    NBA: 'ATL BOS BKN CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS',
    NFL: 'NE - BUF NYJ MIA BAL PIT CLE CIN HOU TEN IND JAX KC DEN LV LAC PHI DAL NYG WSH GB MIN CHI DET NO ATL TB CAR SF SEA LAR ARI',
  };
  for (const [league, catalog] of Object.entries(catalogs)) {
    const expected = catalog.split(' ');
    const brands = TEAMS.filter(team => team.league === league);
    assert.equal(brands.length, expected.filter(code => code !== '-').length);
    for (const [index, code] of expected.entries()) {
      if (code === '-') continue;
      const byId = providerTeam(league, index + 1, code);
      assert.equal(byId?.code, code);
      assert.equal(providerTeam(league, undefined, code), byId);
      assert.equal(byId.logo, '/api/team-logo/' + byId.id + '.png');
    }
  }
  const away = providerTeam('NBA', 6, 'CLE');
  const home = providerTeam('NBA', 14, 'LAL');
  assert.equal(resolveTheme({ away, home }, initialState().settings, 'table').team.id, 'nba-cle');
  assert.notEqual(away.logo, home.logo);
  assert.equal(providerTeam('NFL', 17, 'LAC').id, 'nfl-lac');
  assert.equal(providerTeam('NBA', 13, 'LAC').id, 'nba-lac');
  assert.equal(providerTeam('NBA', 42, 'WAS'), undefined);
});
