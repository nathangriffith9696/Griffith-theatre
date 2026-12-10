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
