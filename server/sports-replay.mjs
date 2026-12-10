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

const mitchell = { id: 'replay-mitchell', name: 'Donovan Mitchell' };
const mobley = { id: 'replay-mobley', name: 'Evan Mobley' };
const tatum = { id: 'replay-tatum', name: 'Jayson Tatum' };
const white = { id: 'replay-white', name: 'Derrick White' };
const shooter = ({ id, name }) => ({ playerId: id, playerName: name });

const earlyShot = shot(1, { ...shooter(mobley), side: 'home', made: true, points: 2 });
const madeThree = shot(2, { ...shooter(mitchell), x: 13, y: 8, side: 'home', made: true, points: 3 });
const missedShot = shot(3, { ...shooter(tatum), x: 82, y: 61, side: 'away', made: false, points: 2 });
const correctedThree = shot(2, { ...shooter(mitchell), x: 15, y: 14, side: 'home', made: true, points: 2 }, 1);
const madeTwo = shot(4, { ...shooter(white), x: 90, y: 44, side: 'away', made: true, points: 2 });
const overturnedTwo = { ...madeTwo, revision: 1, voided: true };
const unlocatedTwo = shot(5, { ...shooter(mobley), side: 'home', made: true, points: 2 });

const stats = (records) => records.map(([label, away, home]) => ({ label, away, home }));
const brownsStats = [
  ['Total yards', 248, 237], ['Passing yards', 175, 152], ['Rushing yards', 73, 85],
  ['First downs', 14, 15], ['Turnovers', 1, 0], ['Third-down efficiency', '4/10', '5/11'],
  ['Time of possession', '19:24', '21:03'],
];
function player(person, points, rebounds, assists, fieldGoalsMade, fieldGoalsAttempted) {
  return { ...person, points, rebounds, assists, fieldGoalsMade, fieldGoalsAttempted };
}

function cavaliersUpdate(period, clock, awayScore, homeScore, shots, {
  mitchellBasket = 0, missed = false, whiteBasket = false, mobleyBasket = false, play,
} = {}) {
  const mitchellMadeThree = mitchellBasket === 3;
  const nbaBox = {
    away: {
      players: [
        player(tatum, 14, 6, 3, 5, missed ? 11 : 10),
        player({ id: 'replay-brown', name: 'Jaylen Brown' }, 12, 4, 2, 5, 9),
        player(white, whiteBasket ? 11 : 9, 2, 3, whiteBasket ? 5 : 4, whiteBasket ? 10 : 9),
      ],
      threesMade: 9, threesAttempted: 25, rebounds: 20, turnovers: 6,
    },
    home: {
      players: [
        player(mitchell, 16 + mitchellBasket, 2, 4, mitchellBasket ? 7 : 6, mitchellBasket ? 12 : 11),
        player(mobley, mobleyBasket ? 16 : 14, 7, 2, mobleyBasket ? 7 : 6, mobleyBasket ? 10 : 9),
        player({ id: 'replay-garland', name: 'Darius Garland' }, 10, null, 5, 4, 8),
      ],
      threesMade: mitchellMadeThree ? 9 : 8, threesAttempted: mitchellMadeThree ? 22 : 21, rebounds: 22, turnovers: 5,
    },
  };
  return update(cavaliers, period, clock, awayScore, homeScore, {
    ...shotEvents(shots),
    ...(play ? { play } : {}),
    nbaBox,
    stats: stats([
      ['Three-point shooting', '9/25', `${nbaBox.home.threesMade}/${nbaBox.home.threesAttempted}`],
      ['Rebounds', 20, 22], ['Turnovers', 6, 5],
    ]),
  });
}

export const replayFrames = [
  frame(0,
    update(browns, 'Q3', '4:55', 14, 10, { ...footballEvents([cleSetup]), stats: stats(brownsStats) }),
    update(ravens, 'Q3', '6:41', 17, 20, { play: 'Baltimore has the ball in the red zone' }),
    cavaliersUpdate('Halftime', null, 51, 49, [earlyShot]),
    update(knicks, 'OT', '3:10', 109, 109),
    update(packers, 'Q2', '2:04', 17, 21)),
  frame(10_000,
    update(browns, 'Q3', '4:42', 14, 17, { ...footballEvents([cleTouchdown]), stats: stats(brownsStats) }),
    update(ravens, 'Q3', '6:21', 17, 27, { play: 'Baltimore touchdown' }),
    cavaliersUpdate('Q3', '11:07', 51, 52, [madeThree], { mitchellBasket: 3 })),
  frame(20_000,
    update(browns, 'Q3', '4:42', 14, 17, { ...footballEvents([cleTouchdown]), stats: stats(brownsStats) }),
    cavaliersUpdate('Q3', '10:53', 51, 52, [madeThree, missedShot], { mitchellBasket: 3, missed: true }),
    update(knicks, 'OT', '2:46', 111, 109)),
  frame(30_000,
    update(browns, 'Q3', '4:42', 14, 10, { ...footballEvents([cleCorrection]), stats: stats(brownsStats) }),
    cavaliersUpdate('Q3', '10:42', 51, 51, [correctedThree], {
      mitchellBasket: 2, missed: true, play: 'Review changes Donovan Mitchell’s three to a two.',
    }),
    update(ravens, 'Q3', '5:04', 17, 27)),
  frame(40_000,
    update(browns, 'Q3', '4:18', 14, 13, { ...footballEvents([cleFieldGoal]), stats: stats(brownsStats) }),
    cavaliersUpdate('Q3', '10:33', 53, 51, [madeTwo], { mitchellBasket: 2, missed: true, whiteBasket: true })),
  frame(50_000,
    ...footballEvents.batch([cinDrive, cleTurnover]).map(fields =>
      update(browns, 'Q4', '11:05', 14, 13, { ...fields, stats: stats(brownsStats) })),
    cavaliersUpdate('Q3', '10:33', 51, 51, [overturnedTwo], {
      mitchellBasket: 2, missed: true, play: 'Derrick White’s basket is overturned on review.',
    })),
  frame(55_000,
    update(browns, 'Q4', '10:48', 14, 13, { ...footballEvents([clePenalty]), stats: stats(brownsStats) }),
    cavaliersUpdate('Q3', '10:13', 51, 53, [unlocatedTwo], {
      mitchellBasket: 2, missed: true, mobleyBasket: true, play: 'Evan Mobley makes a two-point shot.',
    })),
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
