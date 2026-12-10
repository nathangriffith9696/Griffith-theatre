// A synthetic field-position sequence for the isolated Chromium acceptance server.
import { getGame } from '../lib/sports.ts';
import { createFootballEvents } from '../server/sports-events.mjs';
import { replayFrames } from '../server/sports-replay.mjs';

const { home: browns, away: bengals, ...matchup } = getGame('cin-cle');
const game = { ...matchup, id: 'test-cle-cin', away: browns, home: bengals, openingScore: [10, 14] };
const normalize = createFootballEvents();
function play(sequence, yard, down, distance, { revision = 0, possession = 'away', goalToGo = false, text, event } = {}) {
  return {
    id: `position-${sequence}`, sequence, revision, event, play: text,
    driveId: possession === 'away' ? 'cle-drive' : 'cin-drive',
    position: { possession, yard, direction: possession === 'away' ? 1 : -1, down, distance, goalToGo },
  };
}
const polls = [
  [play(1, 24, 1, 10)],
  [play(2, 27, 2, 7)],
  [play(3, 36, 1, 10)],
  [play(3, 31, 2, 3, { revision: 1, text: 'Penalty changes the spot to the Cleveland 31.' })],
  [play(4, 61, 1, 10, { possession: 'home', event: 'turnover' })],
  // Two plays arrive in one response, newest first. The projection reflects
  // the latest play after ingest while the drive includes both new spots.
  [play(6, 50, 1, 10, { possession: 'home' }), play(5, 58, 2, 7, { possession: 'home' })],
  [play(7, 8, 2, 8, { possession: 'home', goalToGo: true })],
];
replayFrames.splice(0, replayFrames.length, ...polls.map((poll, index) => ({
  at: index * 10_000,
  updates: [{ game, status: 'active', period: 'Q3', clock: '6:24', awayScore: 10, homeScore: 14, ...normalize(poll) }],
})));
