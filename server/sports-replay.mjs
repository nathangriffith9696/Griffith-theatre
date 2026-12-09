import { getGame } from '../lib/sports.ts';
import { createFootballEvents, createShotEvents } from './sports-events.mjs';

function replayGame(id) {
  const game = getGame(id);
  if (!game) throw new Error(`Missing base matchup for Developer Replay fixture: ${id}`);
  return { ...game, id: `replay-${id}` };
}

const browns = replayGame('cin-cle');
const ravens = replayGame('pit-bal');
const cavaliers = replayGame('bos-cle');
const knicks = replayGame('chi-nyk');
const packers = replayGame('det-gb');

const frame = (at, ...updates) => ({ at, updates });
const update = (game, period, clock, awayScore, homeScore, fields = {}) => ({
  game, period, clock, awayScore, homeScore, status: period === 'Final' ? 'final' : 'active', ...fields,
});

const footballEvents = createFootballEvents();
const shotEvents = createShotEvents();
const brownsPosition = (yard, down, distance, goalToGo, drive) => ({
  possession: 'home', direction: -1, yard, down, distance, goalToGo, drive,
});
const play = (sequence, revision, playText, position, fields = {}) => ({
  id: `cle-drive-1-${sequence}`, sequence, revision,
  driveId: 'cle-drive-1', play: playText, position, ...fields,
});
const shot = (sequence, value, revision = 0) => ({
  id: `cle-bos-shot-${sequence}`, sequence, revision, shot: value,
});

const cleSetup = play(1, 0, 'Cleveland inside the red zone at the Cincinnati 8', brownsPosition(8, 2, 8, true, [24, 17, 8]));
const cleTouchdown = play(2, 0, 'Cleveland touchdown on an eight-yard reception', brownsPosition(0, 2, 0, true), { event: 'touchdown' });
const cleCorrection = play(2, 1, 'Touchdown overturned on review. Cleveland at the Cincinnati 3', brownsPosition(3, 3, 3, true));
const cleFieldGoal = play(3, 0, 'Cleveland makes the field goal', brownsPosition(3, 4, 3, true), { event: 'field-goal' });
const cinDrive = play(4, 0, 'Cincinnati takes over following the kickoff', {
  possession: 'away', direction: 1, yard: 25, down: 1, distance: 10, goalToGo: false,
}, { driveId: 'cin-drive-2' });
const cleTurnover = play(5, 0, 'Cleveland intercepts the pass near midfield', brownsPosition(44, 1, 10, false), {
  driveId: 'cle-drive-3', event: 'turnover',
});
const clePenalty = play(6, 0, 'Holding penalty. Cleveland faces first and 20', brownsPosition(54, 1, 20, false), { driveId: 'cle-drive-3' });

const earlyShot = shot(1, { side: 'home', made: true, points: 2 });
const madeThree = shot(2, { x: 13, y: 8, side: 'home', made: true, points: 3 });
const missedShot = shot(3, { x: 82, y: 61, side: 'away', made: false, points: 2 });
const correctedThree = shot(2, { x: 15, y: 14, side: 'home', made: true, points: 2 }, 1);
const madeTwo = shot(4, { x: 90, y: 44, side: 'away', made: true, points: 2 });

const stats = (records) => records.map(([label, away, home]) => ({ label, away, home }));
const brownsStats = [
  ['Total yards', 248, 237], ['Passing yards', 175, 152], ['Rushing yards', 73, 85],
  ['First downs', 14, 15], ['Turnovers', 1, 0], ['Third-down efficiency', '4/10', '5/11'],
  ['Time of possession', '19:24', '21:03'],
];
const cavaliersStats = [
  ['Field goal percentage', '43.2%', '47.5%'], ['Three-point percentage', '36.0%', '38.1%'],
  ['Free throw percentage', '75%', '80%'], ['Rebounds', 20, 22], ['Assists', 11, 13],
];
const cavaliersLeaders = ['BOS · Jayson Tatum · 14 points', 'CLE · Donovan Mitchell · 16 points'];

export const replayFrames = [
  frame(0,
    update(browns, 'Q3', '4:55', 14, 10, { ...footballEvents([cleSetup]), stats: stats(brownsStats) }),
    update(ravens, 'Q3', '6:41', 17, 20, { play: 'Baltimore has the ball in the red zone' }),
    update(cavaliers, 'Halftime', null, 51, 49, { ...shotEvents([earlyShot]), stats: stats(cavaliersStats), leaders: cavaliersLeaders }),
    update(knicks, 'OT', '3:10', 109, 109),
    update(packers, 'Q2', '2:04', 17, 21)),
  frame(10_000,
    update(browns, 'Q3', '4:42', 14, 17, { ...footballEvents([cleTouchdown]), stats: stats(brownsStats) }),
    update(ravens, 'Q3', '6:21', 17, 27, { play: 'Baltimore touchdown' }),
    update(cavaliers, 'Q3', '11:07', 51, 52, { ...shotEvents([madeThree]), stats: stats(cavaliersStats), leaders: cavaliersLeaders })),
  frame(20_000,
    update(browns, 'Q3', '4:42', 14, 17, { ...footballEvents([cleTouchdown]), stats: stats(brownsStats) }),
    update(cavaliers, 'Q3', '10:53', 51, 52, { ...shotEvents([madeThree, missedShot]), stats: stats(cavaliersStats), leaders: cavaliersLeaders }),
    update(knicks, 'OT', '2:46', 111, 109)),
  frame(30_000,
    update(browns, 'Q3', '4:42', 14, 10, { ...footballEvents([cleCorrection]), stats: stats(brownsStats) }),
    update(cavaliers, 'Q3', '10:42', 51, 51, { ...shotEvents([correctedThree]), stats: stats(cavaliersStats), leaders: cavaliersLeaders }),
    update(ravens, 'Q3', '5:04', 17, 27)),
  frame(40_000,
    update(browns, 'Q3', '4:18', 14, 13, { ...footballEvents([cleFieldGoal]), stats: stats(brownsStats) }),
    update(cavaliers, 'Q3', '10:33', 53, 51, { ...shotEvents([madeTwo]), stats: stats(cavaliersStats), leaders: cavaliersLeaders })),
  frame(50_000,
    update(browns, 'Q4', '11:05', 14, 13, { ...footballEvents([cinDrive, cleTurnover]), stats: stats(brownsStats) })),
  frame(55_000,
    update(browns, 'Q4', '10:48', 14, 13, { ...footballEvents([clePenalty]), stats: stats(brownsStats) })),
  frame(60_000,
    update(browns, 'Final', '0:00', 14, 13, {
      play: 'Cincinnati holds on after a late Cleveland field-goal attempt falls short.',
      stats: stats([
        ['Total yards', 343, 331], ['Passing yards', 236, 215], ['Rushing yards', 107, 116],
        ['First downs', 20, 20], ['Turnovers', 2, 0], ['Third-down efficiency', '6/15', '7/16'],
        ['Time of possession', '28:13', '31:47'],
      ]),
      leaders: ['CIN · Joe Burrow · 236 passing yards', 'CLE · Nick Chubb · 86 rushing yards'],
    })),
];
