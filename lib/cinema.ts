export type CinemaMovie = {
  id: string
  title: string
  year: number | null
  duration: number | null
  poster?: string
  art?: 'eclipse' | 'mountain' | 'velvet' | 'coast'
  tagline?: string
  source: 'demo' | 'tmdb'
}

export type CinemaPlayback = {
  catalogVersion: number
  movieId: string | null
  movie: CinemaMovie | null
  runtime: number | null
  playing: boolean
  hasStarted: boolean
  startedAt: number
  offset: number
}

export const cinemaPosterInterval = 9000
export const cinemaLobbyRefreshInterval = 10 * 60_000

export function shuffleCinemaLobby(movies: CinemaMovie[], pass: number) {
  // Both screens use the same shuffle for a given server-time pass.
  const shuffled = [...movies]
  let seed = pass | 0
  for (let index = shuffled.length - 1; index > 0; index--) {
    seed = (seed + 0x6D2B79F5) | 0
    let random = Math.imul(seed ^ (seed >>> 15), seed | 1)
    random ^= random + Math.imul(random ^ (random >>> 7), random | 61)
    const target = ((random ^ (random >>> 14)) >>> 0) % (index + 1)
    const movie = shuffled[index]
    shuffled[index] = shuffled[target]
    shuffled[target] = movie
  }
  return shuffled
}

export function cinemaPosition(playback: CinemaPlayback, now: number) {
  const elapsed = playback.offset + (playback.playing ? Math.max(0, now - playback.startedAt) / 1000 : 0)
  const position = Math.min(playback.runtime ?? Infinity, elapsed)
  return {
    position,
    remaining: playback.runtime === null ? null : playback.runtime - position,
    finished: playback.runtime !== null && position >= playback.runtime,
  }
}

export function parseCinemaPosition(value: string): number | null {
  const input = value.trim()
  if (!/^\d{1,4}(?::[0-5]\d){1,2}$/.test(input)) return null
  const parts = input.split(':').map(Number)
  if (parts.length === 3 && parts[0] > 24) return null
  return parts.reduce((seconds, part) => seconds * 60 + part, 0)
}

export const tmdbAttribution = 'This product uses the TMDB API but is not endorsed or certified by TMDB.'
export const tmdbLogo = 'https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg'
