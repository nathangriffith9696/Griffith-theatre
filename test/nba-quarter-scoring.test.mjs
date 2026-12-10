import assert from 'node:assert/strict';
import test from 'node:test';
import { nbaQuarterScoring } from '../lib/nba-quarter-scoring.ts';
import { nbaScoreStory } from '../lib/nba-score-story.ts';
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
  const release = now => history.project({
    watchedId: game.id, delay: 45, now, storyId: game.id, storyTunedAt: 0,
  }).games[game.id];
  assert.equal(release(44_999).update, null);
  assert.equal(release(44_999).nbaScoreStory, undefined);
  assert.equal(release(45_000).nbaScoreStory, 'Boston has cut Cleveland’s halftime lead from 13 to 7.');
  const held = release(94_999);
  const comparison = nbaQuarterScoring(held.update, held);
  assert.equal(comparison.label, '3rd quarter scoring');
  assert.deepEqual(comparison.selected, { number: 3, label: 'Q3', away: 20, home: 14 });
  assert.deepEqual(comparison.margins, [8, 13, 7]);
  assert.equal(held.update.awayScore, 75);
  assert.equal(held.nbaScoreStory, 'Boston has cut Cleveland’s halftime lead from 13 to 7.');
  const released = release(95_000);
  assert.equal(released.update.awayScore, 78);
  assert.equal(released.nbaScoreStory, 'Boston has cut Cleveland’s halftime lead from 13 to 4.');
  assert.equal(nbaQuarterScoring(released.update, released).selected.away, 23);
});

test('late joins use only the first delayed score visible on tune-in and later observations', () => {
  const history = createSportsHistory();
  const score = (awayScore, homeScore, extra = {}) => ({ ...q3, stats: undefined, awayScore, homeScore, ...extra });
  history.ingest([score(40, 60)], 0);
  history.ingest([score(55, 63)], 32_000);
  history.ingest([score(58, 64)], 64_000);
  const storyTunedAt = 96_000;
  const release = now => history.project({
    watchedId: game.id, delay: 45, now, storyId: game.id, storyTunedAt,
  }).games[game.id];

  // At tune-in visitors see the eight-point margin already released, never the older 20-point lead.
  assert.equal(release(96_000).nbaScoreStory, undefined);
  // Two points of narrowing is below the note threshold and the score arrives after the full delay.
  assert.equal(release(108_999).update.awayScore, 55);
  assert.equal(release(109_000).update.awayScore, 58);
  assert.equal(release(109_000).nbaScoreStory, undefined);
  history.ingest([score(63, 67)], 96_000);
  assert.equal(release(141_000).nbaScoreStory, 'Boston has cut Cleveland’s lead from 8 to 4 since you tuned in.');
  assert.equal(release(141_010).nbaScoreStory, release(141_000).nbaScoreStory, 'reconnects read the same released note');
  history.ingest([score(61, 67, { correction: true })], 128_000);
  assert.equal(release(172_999).nbaScoreStory, 'Boston has cut Cleveland’s lead from 8 to 4 since you tuned in.');
  assert.equal(release(173_000).update.awayScore, 61);
  assert.equal(release(173_000).nbaScoreStory, undefined, 'the corrected score withdraws the obsolete note at release');
});

test('a useful observed fallback survives snapshot pruning but not a correction', () => {
  const history = createSportsHistory();
  const score = (awayScore, homeScore, extra = {}) => ({ ...q3, stats: undefined, awayScore, homeScore, ...extra });
  const release = now => history.project({ watchedId: game.id, now, storyId: game.id, storyTunedAt: 0 }).games[game.id];
  history.ingest([score(50, 63)], 0);
  history.ingest([score(56, 63)], 32_000);
  assert.equal(release(32_000).nbaScoreStory, 'Boston has cut Cleveland’s lead from 13 to 7 since you tuned in.');

  history.ingest([score(80, 93)], 40 * 60_000);
  assert.equal(release(40 * 60_000).nbaScoreStory, 'Cleveland’s largest observed lead since you tuned in is 13.');
  history.ingest([score(83, 93, { correction: true })], 41 * 60_000);
  assert.equal(release(41 * 60_000).nbaScoreStory, undefined, 'even an upward correction resets observed comparisons');
  history.ingest([score(83, 96)], 42 * 60_000);
  assert.equal(release(42 * 60_000).nbaScoreStory, 'Cleveland’s largest observed lead since the score correction is 13.');
});

test('partial splits, ties, reversals, overtime, and missing scores', () => {
  const firstHalf = q3.stats.slice(0, 2);
  const tie = { ...q3, awayScore: 82, homeScore: 82, stats: firstHalf };
  assert.equal(nbaScoreStory(tie, [tie]), 'Boston has erased Cleveland’s 13-point halftime lead to tie the game.');
  const overtime = { ...tie, period: 'OT', awayScore: 111, homeScore: 109 };
  assert.equal(nbaScoreStory(overtime, [overtime]), 'Boston has turned a 13-point halftime deficit into a 2-point lead.');
  const missing = { ...q3, stats: firstHalf.slice(0, 1) };
  assert.equal(nbaScoreStory(missing, [missing]), null);
  assert.equal(nbaScoreStory({ ...q3, homeScore: null }, [q3]), null);
  const inconsistent = { ...q3, awayScore: 70 };
  assert.equal(nbaScoreStory(inconsistent, [inconsistent]), null);
  assert.equal(nbaScoreStory({ ...q3, status: 'final' }, [q3]), null);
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
