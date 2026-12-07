import type { MusicSnapshot, MusicTrack, TimedLyric } from '../lib/entertainment'

export interface AuthorizedLyricsProvider {
  timedLyrics(track: { spotifyId: string; isrc?: string }): Promise<TimedLyric[] | null>
}

type SpotifyTrack = {
  type: string
  id: string
  name: string
  duration_ms: number
  artists: { name: string }[]
  album: { name: string; images: { url: string }[] }
  external_ids?: { isrc?: string }
}

type SpotifyPlayback = {
  item: SpotifyTrack | null
  is_playing: boolean
  progress_ms: number | null
}

function normalize(track: SpotifyTrack): MusicTrack {
  const artworkUrl = track.album.images.find(({ url }) => url.startsWith('https://i.scdn.co/'))?.url
  return {
    title: track.name,
    duration: track.duration_ms / 1000,
    artist: track.artists.map(({ name }) => name).join(', '),
    album: track.album.name,
    artworkUrl,
  }
}

// Instantiate on the Node server only. The host supplies a valid token from its
// OAuth session and requests user-read-playback-state. Tokens stay out of snapshots.
export function createSpotifyProvider(
  getAccessToken: () => Promise<string>,
  lyricsProvider?: AuthorizedLyricsProvider,
) {
  let pausedAt = 0
  return {
    async read(): Promise<MusicSnapshot> {
      const token = await getAccessToken()
      async function readJson<T>(path: 'player' | 'player/queue'): Promise<T | null> {
        const response = await fetch(`https://api.spotify.com/v1/me/${path}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(5000),
        })
        if (response.status === 204) return null
        if (!response.ok) throw new Error(`Spotify playback request failed (${response.status}).`)
        return await response.json() as T
      }

      const playback = await readJson<SpotifyPlayback>('player')
      const observedAt = Date.now()
      const playing = playback?.is_playing ?? false
      pausedAt = playing ? 0 : pausedAt || observedAt
      const current = playback?.item?.type === 'track' ? playback.item : null
      const [queued, lyrics] = current ? await Promise.all([
        readJson<{ queue: SpotifyTrack[] }>('player/queue'),
        lyricsProvider?.timedLyrics({ spotifyId: current.id, isrc: current.external_ids?.isrc }).catch(() => null) ?? null,
      ]) : [null, null]

      return {
        source: 'live',
        track: current && normalize(current),
        upcoming: queued?.queue.filter(({ type }) => type === 'track').slice(0, 15).map(normalize) ?? [],
        lyrics: lyrics?.slice().sort((a, b) => a.start - b.start) ?? null,
        playing,
        observedAt,
        position: (playback?.progress_ms ?? 0) / 1000,
        pausedAt,
      }
    },
  }
}
