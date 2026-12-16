import { team, type League, type TeamBrand } from './sports-branding.ts'

export type Sport = 'football' | 'basketball'

export type Game = {
  id: string
  sport: Sport
  league: League
  away: TeamBrand
  home: TeamBrand
  openingScore: readonly [number, number]
  kickoffAt?: number
  gameDate?: string
}

type Fixture = readonly [string, string, number, number]

const leagueFixtures: Record<League, readonly Fixture[]> = {
  NFL: [
    ['cin', 'cle', 14, 10], ['pit', 'bal', 17, 20], ['buf', 'mia', 24, 14],
    ['kc', 'den', 21, 17], ['det', 'gb', 17, 21], ['phi', 'dal', 13, 10],
    ['cle', 'pit', 20, 20], ['gb', 'buf', 27, 24], ['mia', 'cin', 0, 0],
  ],
  'NCAA Football': [
    ['osu', 'mich', 17, 14], ['uga', 'bama', 21, 17], ['texas', 'psu', 17, 10],
    ['oreg', 'nd', 21, 24], ['tenn', 'lsu', 14, 21], ['usc', 'clem', 17, 16],
    ['mich', 'oreg', 28, 28], ['bama', 'tenn', 34, 28], ['clem', 'texas', 0, 0],
  ],
  NBA: [
    ['bos', 'cle', 72, 74], ['chi', 'nyk', 68, 65], ['lal', 'gsw', 78, 83],
    ['mil', 'phx', 66, 70], ['den', 'dal', 84, 77], ['mia', 'phi', 75, 73],
    ['cle', 'nyk', 109, 109], ['gsw', 'den', 118, 124], ['mil', 'bos', 0, 0],
  ],
  'NCAA Basketball': [
    ['osu', 'mich', 52, 50], ['duke', 'unc', 61, 58], ['ku', 'uk', 65, 56],
    ['pur', 'ind', 55, 60], ['uconn', 'gonz', 59, 62], ['msu', 'ill', 55, 57],
    ['mich', 'msu', 72, 72], ['duke', 'ku', 80, 77], ['ind', 'ill', 0, 0],
  ],
}

const prefixes: Record<League, string> = { NFL: 'nfl', NBA: 'nba', 'NCAA Football': 'ncaaf', 'NCAA Basketball': 'ncaam' }

const fixtures = Object.entries(leagueFixtures).flatMap(([key, entries]) => {
  const league = key as League
  const prefix = prefixes[league]
  const sport = league === 'NFL' || league === 'NCAA Football' ? 'football' : 'basketball'
  return entries.map(([away, home, awayScore, homeScore]): Game => ({
    id: (league === 'NCAA Basketball' ? 'ncaam-' : '') + away + '-' + home,
    sport,
    league,
    away: team(prefix + '-' + away),
    home: team(prefix + '-' + home),
    openingScore: [awayScore, homeScore],
  }))
})

export const GAMES: readonly Game[] = fixtures.filter((game) => game.openingScore.some(Boolean))
export const leagueGames = (league: League): Game[] => fixtures.filter((game) => game.league === league)
export const getGame = (id: string | null | undefined): Game | undefined => GAMES.find((game) => game.id === id)

type FootballPlay = { yard: number; firstDown: number; side: 0 | 1; down: number; message: string }
const FOOTBALL_PLAYS: readonly FootballPlay[] = [
  { yard: 24, firstDown: 34, side: 0, down: 1, message: "Drive starts at the 24" },
  { yard: 30, firstDown: 34, side: 0, down: 2, message: "Outside run for six yards" },
  { yard: 37, firstDown: 47, side: 0, down: 1, message: "Completion moves the chains" },
  { yard: 53, firstDown: 63, side: 0, down: 1, message: "First down near midfield" },
  { yard: 57, firstDown: 63, side: 0, down: 2, message: "Quick pass for four yards" },
  { yard: 72, firstDown: 82, side: 0, down: 1, message: "Receiver finds a seam" },
  { yard: 92, firstDown: 100, side: 0, down: 1, message: "Offense enters the red zone" },
  { yard: 100, firstDown: 100, side: 0, down: 1, message: "Touchdown" },
  { yard: 75, firstDown: 65, side: 1, down: 1, message: "Home team takes possession" },
  { yard: 71, firstDown: 65, side: 1, down: 2, message: "Hand-off for four yards" },
  { yard: 62, firstDown: 52, side: 1, down: 1, message: "Catch and run for a first down" },
  { yard: 48, firstDown: 38, side: 1, down: 1, message: "Pass complete across midfield" },
  { yard: 38, firstDown: 28, side: 1, down: 1, message: "Ten-yard gain on the ground" },
  { yard: 19, firstDown: 9, side: 1, down: 1, message: "Completion inside the 20" },
  { yard: 12, firstDown: 9, side: 1, down: 2, message: "Run into the secondary" },
  { yard: 12, firstDown: 9, side: 1, down: 3, message: "Pass falls incomplete" },
  { yard: 12, firstDown: 9, side: 1, down: 4, message: "Field goal is good" },
  { yard: 25, firstDown: 35, side: 0, down: 1, message: "Kickoff return to the 25" },
  { yard: 34, firstDown: 24, side: 1, down: 1, message: "Interception — possession changes" },
] as const;

const BASKETBALL_PLAYS = [
  { x: 47, y: 52, side: 0, points: 0, message: "Away team brings it up" },
  { x: 65, y: 36, side: 0, points: 0, message: "Screen at the top of the key" },
  { x: 88, y: 53, side: 0, points: 2, message: "Layup off the glass" },
  { x: 51, y: 47, side: 1, points: 0, message: "Home team pushes in transition" },
  { x: 34, y: 20, side: 1, points: 0, message: "Kick-out to the wing" },
  { x: 13, y: 5, side: 1, points: 3, message: "Three-pointer from the corner" },
  { x: 53, y: 67, side: 0, points: 0, message: "Away team calls a set" },
  { x: 76, y: 65, side: 0, points: 2, message: "Midrange jumper drops" },
  { x: 53, y: 52, side: 1, points: 0, message: "Home team resets the offense" },
  { x: 25, y: 37, side: 1, points: 0, message: "Contested shot misses" },
] as const;


export function simulateGame(game: Game, timeMs: number) {
  const football = game.sport === 'football'
  const collegeHoops = game.league === 'NCAA Basketball'
  const interval = football ? 18 : 9
  const periodLength = football ? 900 : 720
  const initialClock = collegeHoops ? 684 : football ? 528 : 322
  const remainingAtStart = initialClock + (collegeHoops ? 0 : periodLength)
  const elapsedMs = Math.max(0, Math.min(remainingAtStart * 1000, timeMs))
  const elapsed = Math.floor(elapsedMs / 1000)
  const step = Math.floor(elapsed / interval)
  const cycleLength = football ? FOOTBALL_PLAYS.length : BASKETBALL_PLAYS.length
  const cycle = Math.floor(step / cycleLength)
  const playIndex = step % cycleLength
  const footballPlay = FOOTBALL_PLAYS[playIndex % FOOTBALL_PLAYS.length]
  const basketballPlay = BASKETBALL_PLAYS[playIndex % BASKETBALL_PLAYS.length]
  const remaining = remainingAtStart - elapsed
  const clockSeconds = elapsed < initialClock ? initialClock - elapsed : remaining
  const period = remaining === 0 ? 'Final' : collegeHoops ? '2H' : elapsed < initialClock ? 'Q3' : 'Q4'
  const clock = clockText(clockSeconds)

  const awayScore = football
    ? game.openingScore[0] + cycle * 7 + (playIndex >= 7 ? 7 : 0)
    : game.openingScore[0] + cycle * 4 + (playIndex >= 2 ? 2 : 0) + (playIndex >= 7 ? 2 : 0)
  const homeScore = football
    ? game.openingScore[1] + cycle * 3 + (playIndex >= 16 ? 3 : 0)
    : game.openingScore[1] + cycle * 3 + (playIndex >= 5 ? 3 : 0)
  const yard = footballPlay.yard
  const possession = (football ? footballPlay.side : basketballPlay.side) === 0 ? game.away : game.home
  const driveStart = playIndex >= 18 ? 18 : playIndex >= 17 ? 17 : playIndex >= 8 ? 8 : 0
  const fieldPosition = yard === 50 ? 'MIDFIELD' : `${yard < 50 ? game.away.code : game.home.code} ${Math.min(yard, 100 - yard)}`

  return {
    awayScore, homeScore, period, clock, elapsedMs,
    progress: 1 - remaining / (collegeHoops ? 2400 : periodLength * 4),
    play: football ? footballPlay.message : basketballPlay.message,
    possession, footballPlay, basketballPlay, fieldPosition,
    footballEvent: (playIndex === 7 ? 'touchdown' : playIndex === 16 ? 'field-goal' : playIndex === 18 ? 'turnover' : 'drive') as 'drive' | 'touchdown' | 'field-goal' | 'turnover',
    basketballEvent: (basketballPlay.points === 3 ? 'three' : basketballPlay.points ? 'made' : playIndex === 9 ? 'missed' : 'move') as 'move' | 'made' | 'missed' | 'three',
    redZone: football && remaining > 0 && (footballPlay.side === 0 ? yard >= 80 : yard <= 20),
    goalToGo: footballPlay.firstDown === 0 || footballPlay.firstDown === 100,
    yardsToGo: Math.abs(footballPlay.firstDown - yard),
    driveHistory: FOOTBALL_PLAYS.slice(driveStart, playIndex + 1).map((play) => play.yard),
    playElapsedMs: elapsedMs % (interval * 1000),
    timeouts: [period === 'Q3' ? 3 : 2, period === 'Q3' ? 3 : 1] as [number, number],
    shotClock: football || remaining === 0 ? null : Math.max(0, (collegeHoops ? 30 : 24) - (playIndex % 3 * 6) - elapsed % interval),
  }
}

const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export function simulateLeagueGame(game: Game, elapsedMs: number, index: number) {
  const fixtureIndex = leagueGames(game.league).findIndex(({ id }) => id === game.id)
  const snapshot = simulateGame(game, Math.max(0, elapsedMs) + (index % 5) * 27_000)
  const upcoming = fixtureIndex === 8
  const completed = fixtureIndex === 7
  const overtime = fixtureIndex === 6
  const overtimeEnded = overtime && elapsedMs >= 180_000
  const status: 'upcoming' | 'final' | 'live' = upcoming ? 'upcoming' : completed || overtimeEnded || snapshot.period === 'Final' ? 'final' : 'live'
  return {
    ...snapshot, status, overtime,
    awayScore: completed || overtime ? game.openingScore[0] : snapshot.awayScore,
    homeScore: overtimeEnded ? game.openingScore[1] + (game.sport === 'football' ? 3 : 2) : completed || overtime ? game.openingScore[1] : snapshot.homeScore,
    period: status === 'final' ? 'Final' : overtime ? 'OT' : snapshot.period,
    clock: status === 'final' ? '0:00' : overtime ? clockText(180 - Math.max(0, Math.floor(elapsedMs / 1000))) : snapshot.clock,
    tipTime: upcoming ? '8:15 PM ET' : null,
  }
}
