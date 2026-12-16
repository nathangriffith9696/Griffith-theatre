import type { Game } from './sports'
import type { League } from './sports-branding'

export type SportsSource = 'simulation' | 'live' | 'replay'
export const replaySpeeds = [1, 2, 5, 10, 20] as const
export type ReplaySpeed = typeof replaySpeeds[number]
export type GameStatus = 'upcoming' | 'active' | 'final'
export type NbaScoreSource = 'nba' | 'balldontlie'
export type LeagueFeed = {
  status: 'loading' | 'ok' | 'unavailable' | 'unconfigured'
  checkedAt?: number
  scoreSource?: NbaScoreSource
  primaryError?: string
  liveGames?: number
}
export type GameStat = { label: string; away: string | number; home: string | number }
export type FootballPosition = {
  possession: 'away' | 'home'; yard: number; direction: 1 | -1
  down: number; distance: number; goalToGo: boolean; drive?: number[]
}
export type ShotFilter = 'all' | 'away' | 'home' | `player:${string}`
export type ConfirmedShot = { id: string; x: number; y: number; side: 'away' | 'home'; made: boolean; points: number; playerId?: string; playerName?: string }
export type NbaPlayerLine = {
  id: string; name: string; points: number | null; rebounds: number | null; assists: number | null
  fieldGoalsMade: number | null; fieldGoalsAttempted: number | null
}
export type NbaTeamBox = {
  players: NbaPlayerLine[]
  threesMade: number | null; threesAttempted: number | null; rebounds: number | null; turnovers: number | null
}
export type NbaBox = Record<'away' | 'home', NbaTeamBox>
export type SportsGameUpdate = {
  game: Game
  status: GameStatus
  period: string | null
  clock: string | null
  awayScore: number | null
  homeScore: number | null
  scoreSource?: NbaScoreSource
  play?: string
  stats?: GameStat[]
  leaders?: string[]
  football?: FootballPosition
  shots?: ConfirmedShot[]
  nbaBox?: NbaBox
  event?: 'touchdown' | 'field-goal' | 'turnover'
  correction?: boolean
}
export type ReleasedGame = {
  game: Game
  update: SportsGameUpdate | null
  stale: boolean
  receivedAt: number | null
  releasedAt: number | null
  scoreUpdatedAt?: number
  nbaScoreStory?: string
  marginStartPeriod?: string | null
  margin: { at: number; value: number }[]
}
export type NflMetaStatus = 'unconfigured' | 'matching' | 'no-kickoff' | 'no-match' | 'ambiguous' | 'unavailable' | 'tracking'
export type SportsFeed = {
  nflMetaStatus?: NflMetaStatus
  leagues: Partial<Record<League, LeagueFeed>>
  choices: Game[]
  games: Record<string, ReleasedGame>
}
export const emptySportsFeed: SportsFeed = { leagues: {}, choices: [], games: {} }

export function nbaScoreSourceLabel(source: NbaScoreSource) {
  return source === 'nba' ? 'NBA.com' : 'BALLDONTLIE'
}

export function nbaScoreUpdateTime(time: number | undefined) {
  return time === undefined ? null : new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
}
