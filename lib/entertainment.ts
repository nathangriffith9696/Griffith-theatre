export const movieCatalog = [
  { id: 'afterlight', title: 'Afterlight', genre: 'Science fiction', year: 2025, duration: 6840, art: 'eclipse', tagline: 'The dark is only the beginning.' },
  { id: 'northern-line', title: 'The Northern Line', genre: 'Adventure', year: 2024, duration: 6120, art: 'mountain', tagline: 'Somewhere beyond the last stop.' },
  { id: 'velvet-hour', title: 'Velvet Hour', genre: 'Mystery', year: 2025, duration: 7260, art: 'velvet', tagline: 'Every secret keeps its own time.' },
  { id: 'salt-and-sky', title: 'Salt & Sky', genre: 'Drama', year: 2024, duration: 5880, art: 'coast', tagline: 'The tide remembers.' },
] as const

export function formatPlaybackTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor(whole / 60) % 60
  const rest = String(whole % 60).padStart(2, '0')
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

export const boardDistricts = [
  'Lantern Grove', 'Honey Crossing', 'Cloudberry Hill', 'Taffy Bridge', 'Mint Meadow',
] as const


export const musicTracks = [
  { title: 'Midnight Drive', artist: 'The Observatory', album: 'Night Signals', duration: 228, art: 'eclipse' },
  { title: 'Satellite Hearts', artist: 'Nova Arcade', album: 'Venus Calling', duration: 201, art: 'mountain' },
  { title: 'Blue Hour', artist: 'Cedar Avenue', album: 'Last Light', duration: 186, art: 'velvet' },
  { title: 'Last Train Home', artist: 'Low Horizon', album: 'Quiet Roads', duration: 245, art: 'coast' },
] as const


export type MusicTrack = {
  title: string
  artist: string
  album: string
  duration: number
  art?: typeof movieCatalog[number]['art']
  artworkUrl?: string
}

export type TimedLyric = { start: number; end?: number; text: string }

const midnightDriveLyrics: TimedLyric[] = [
  { start: 0, end: 6, text: 'The streetlights count us out' },
  { start: 6, end: 12, text: 'Two windows down on a sleeping street' },
  { start: 12, end: 18, text: 'There’s still a little yellow in the sky' },
  { start: 18, end: 25, text: 'Keep driving till the city disappears' },
]

export type MusicSnapshot = {
  source: 'simulated' | 'live'
  track: MusicTrack | null
  upcoming: MusicTrack[]
  lyrics: TimedLyric[] | null
  playing: boolean
  observedAt: number
  position: number
  pausedAt: number
}

export function simulatedMusicSnapshot(
  playback: { trackIndex: number; playing: boolean; startedAt: number; offset: number; pausedAt: number },
): MusicSnapshot {
  return {
    source: 'simulated',
    track: musicTracks[playback.trackIndex % musicTracks.length],
    upcoming: [1, 2, 3].map((step) => musicTracks[(playback.trackIndex + step) % musicTracks.length]),
    lyrics: playback.trackIndex % musicTracks.length === 0 ? midnightDriveLyrics : null,
    playing: playback.playing,
    observedAt: playback.startedAt,
    position: playback.offset,
    pausedAt: playback.pausedAt,
  }
}
