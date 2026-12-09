import type { Game } from './sports'
import type { League } from './sports-branding'

export type SportsSource = 'simulation' | 'live' | 'replay'
export const replaySpeeds = [1, 2, 5, 10, 20] as const
export type ReplaySpeed = typeof replaySpeeds[number]
export type GameStatus = 'upcoming' | 'active' | 'final'
export type LeagueFeed = { status: 'loading' | 'ok' | 'unavailable' | 'unconfigured'; checkedAt?: number }
export type GameStat = { label: string; away: string | number; home: string | number }
export type FootballPosition = {
  possession: 'away' | 'home'; yard: number; direction: 1 | -1
  down: number; distance: number; goalToGo: boolean; drive?: number[]
}
export type ConfirmedShot = { id: string; x: number; y: number; side: 'away' | 'home'; made: boolean; points: number }
export type SportsGameUpdate = {
  game: Game
  status: GameStatus
  period: string | null
  clock: string | null
  awayScore: number | null
  homeScore: number | null
  play?: string
  stats?: GameStat[]
  leaders?: string[]
  football?: FootballPosition
  shots?: ConfirmedShot[]
  event?: 'touchdown' | 'field-goal' | 'turnover'
  correction?: boolean
}
export type ReleasedGame = {
  game: Game
  update: SportsGameUpdate | null
  stale: boolean
  receivedAt: number | null
  releasedAt: number | null
  margin: { at: number; value: number }[]
}
export type SportsFeed = {
  leagues: Partial<Record<League, LeagueFeed>>
  choices: Game[]
  games: Record<string, ReleasedGame>
}
export const emptySportsFeed: SportsFeed = { leagues: {}, choices: [], games: {} }
