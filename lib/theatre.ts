import type { CinemaPlayback } from './cinema'
import { emptySportsFeed, type SportsFeed, type SportsSource, type ReplaySpeed, type ShotFilter } from './live-sports.ts'
import type { MusicSnapshot } from './entertainment'
import { defaultFavoriteTeams } from './sports-branding.ts'

export const screens = ['left', 'right', 'table'] as const
export type Screen = typeof screens[number]
export const modes = ['sports', 'cinema', 'game', 'music', 'ambient', 'events', 'news', 'off'] as const
export type Mode = typeof modes[number]
export type Presentation = 'full' | 'subtle' | 'focus'
export type Rotation = 0 | 90 | 180 | 270
export type SportView = 'visual' | 'score' | 'stats' | 'league'
export type PieceColor = 'rose' | 'amber' | 'mint' | 'violet'
export type MediaItem = { id: string; name: string; album: string; mime: string; url: string }
export type Player = { name: string; position: number }
export type Request = { id: string; song: string; guest: string; at: number }
export type Settings = {
  rotation: Record<Screen, Rotation>
  presentation: Presentation
  broadcastDelay: number
  favoriteTeams: string[]
  sportsThemes: Record<Screen, string>
}
export type TheatreState = {
  mode: Mode
  settings: Settings
  sports: { follow: boolean; gameId: string | null; assignments: Record<Screen, { gameId: string | null; view: SportView }>; startedAt: number; source: SportsSource; shotFilter: ShotFilter; watchedId: string | null; feed: SportsFeed; replay: { playing: boolean; speed: ReplaySpeed } }
  cinema: CinemaPlayback
  game: { players: Player[]; turn: number; lastDraw: PieceColor | null; winner: number | null }
  music: { playing: boolean; startedAt: number; offset: number; pausedAt: number; trackIndex: number; requests: Request[]; snapshot?: MusicSnapshot }
  ambient: { album: string; items: MediaItem[]; albums: string[] }
  events: { targetAt: number | null; test: boolean }
  revision: number
}
export type Packet = { state: TheatreState; serverNow: number }
export type Command =
  | { type: 'mode'; mode: Mode }
  | { type: 'settings'; rotation?: { screen: Screen; degrees: Rotation }; presentation?: Presentation; broadcastDelay?: number; adjustBroadcastDelay?: 5 | -5; favoriteTeams?: string[]; favoriteTeam?: { id: string; enabled: boolean }; sportsTheme?: { screen: Screen; theme: string } }
  | { type: 'sports'; source?: SportsSource; shotFilter?: ShotFilter; watchedId?: string | null; replay?: { action: 'play' | 'pause' | 'next' | 'speed'; speed?: ReplaySpeed }; follow?: boolean; gameId?: string | null; assignment?: { screen: Screen; gameId?: string | null; view?: SportView } }
  | { type: 'cinema'; movieId?: string | null; playing?: boolean; offset?: number; runtime?: number }
  | { type: 'game'; action: 'start'; names: string[] }
  | { type: 'game'; action: 'draw' }
  | { type: 'music'; action: 'play' | 'pause' | 'next' }
  | { type: 'music'; action: 'remove'; id: string }
  | { type: 'ambient'; album: string; action: 'select' | 'create' | 'delete' }
  | { type: 'events'; action: 'test' | 'new-year' | 'cancel'; seconds?: number }
  | { type: 'request'; song: string; guest: string }

export type Ack = { ok: true } | { ok: false; error: string }

export function initialState(now = Date.now()): TheatreState {
  return {
    mode: 'off',
    settings: {
      rotation: { left: 0, right: 0, table: 0 }, presentation: 'full', broadcastDelay: 0,
      favoriteTeams: [...defaultFavoriteTeams], sportsThemes: { left: 'auto', right: 'auto', table: 'auto' },
    },
    sports: { follow: true, gameId: null, source: 'simulation', shotFilter: 'all', watchedId: null, feed: emptySportsFeed, replay: { playing: false, speed: 1 }, assignments: {
      left: { gameId: null, view: 'stats' }, right: { gameId: null, view: 'league' }, table: { gameId: null, view: 'visual' },
    }, startedAt: now },
    cinema: { catalogVersion: 0, movieId: null, movie: null, runtime: null, playing: false, hasStarted: false, startedAt: now, offset: 0 },
    game: { players: [], turn: 0, lastDraw: null, winner: null },
    music: { playing: false, startedAt: now, offset: 0, pausedAt: now, trackIndex: 0, requests: [] },
    ambient: { album: 'Family', items: [], albums: ['Family'] },
    events: { targetAt: null, test: false },
    revision: 0,
  }
}

export const pieceColors: PieceColor[] = ['rose', 'amber', 'mint', 'violet']
export const boardColors: PieceColor[] = Array.from({ length: 30 }, (_, index) =>
  pieceColors[(index * 3 + Math.floor(index / 6)) % pieceColors.length],
)
