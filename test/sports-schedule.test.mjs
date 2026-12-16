import assert from 'node:assert/strict';
import test from 'node:test';
import { createLiveSportsProvider } from '../server/live-sports-provider.mjs';
import { adjacentGameDate, easternGameDate, formatFinalGameDate, formatGameTip, liveLeagueSchedule } from '../lib/sports-schedule.ts';

const now = Date.parse('2026-12-16T01:00:00Z'); // Dec 15, 8 PM ET
const at = value => Date.parse(value);
const entry = (id, status, kickoffAt, stale = false) => ({
  game: { id, kickoffAt }, update: status ? { status } : null, receivedAt: now, stale,
});

test('Around the League keeps the watched and live games, upcoming through tomorrow, and ten recent finals', () => {
  const oldFinals = Array.from({ length: 12 }, (_, index) => entry('final' + index, 'final', now - (index + 1) * 3_600_000));
  const games = [
    entry('too far', 'upcoming', at('2026-12-17T05:00:00Z')),
    entry('tomorrow', 'upcoming', at('2026-12-17T01:00:00Z')),
    entry('other live', 'active', now),
    entry('watch', null, now),
    entry('late kickoff tonight', 'upcoming', at('2026-12-16T03:00:00Z')),
    entry('past', 'upcoming', now - 1000),
    entry('stale future', 'upcoming', now + 1000, true),
    entry('unknown', 'upcoming'),
    entry('other syncing', null, now),
    ...oldFinals.toReversed(),
  ];
  assert.deepEqual(liveLeagueSchedule(games, 'watch', now).map(({ game }) => game.id), [
    'watch', 'other live', 'late kickoff tonight', 'tomorrow', ...oldFinals.slice(0, 10).map(({ game }) => game.id),
  ]);
  assert.match(formatGameTip(at('2026-12-17T01:00:00Z')), /Wed, Dec 16, 8:00.*PM EST/);
  assert.equal(adjacentGameDate(easternGameDate(at('2026-11-01T04:30:00Z')), 1), '2026-11-02');
});

test('the live provider requests tomorrow even when Eastern and UTC share the current date', async () => {
  const requests = [];
  const provider = createLiveSportsProvider({
    key: 'fixture', now: () => at('2026-12-16T16:00:00Z'),
    fetchImpl: async url => {
      requests.push(url.searchParams.getAll('dates[]'));
      return Response.json({ data: [] });
    },
  });
  await provider.poll();
  assert.deepEqual(requests, [
    ['2026-12-15', '2026-12-16', '2026-12-17'],
    ['2026-12-15', '2026-12-16', '2026-12-17'],
  ]);
});

test('final dates use the Eastern kickoff day or the supplied calendar date', () => {
  assert.equal(formatFinalGameDate({ kickoffAt: at('2026-12-17T01:00:00Z') }), 'Wed, Dec 16');
  assert.equal(formatFinalGameDate({ gameDate: '2026-12-17' }), 'Thu, Dec 17');
  assert.equal(formatFinalGameDate({ gameDate: '2026-02-30' }), null);
  assert.equal(formatFinalGameDate({}), null);
});
