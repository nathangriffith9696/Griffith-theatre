'use client'

import { useEffect, useMemo, useState } from 'react'
import { cinemaLobbyRefreshInterval, cinemaPosition, cinemaPosterInterval, shuffleCinemaLobby, tmdbAttribution, tmdbLogo, type CinemaMovie, type CinemaPlayback } from '../lib/cinema'
import { formatPlaybackTime, movieCatalog } from '../lib/entertainment'
import type { Screen } from '../lib/theatre'
import demoStyle from './entertainment-display.module.css'
import styles from './cinema.module.css'

const demos: CinemaMovie[] = movieCatalog.map(movie => ({ ...movie, source: 'demo' }))

export function CinemaCredits() {
  return <aside className={styles.credits} aria-label="Cinema credits">
    <a href="https://www.themoviedb.org/" aria-label="The Movie Database"><img src={tmdbLogo} alt="TMDB" /></a>
    <span>{tmdbAttribution}</span>
  </aside>
}

export function MoviePoster({ movie, artworkOnly = false }: { movie: CinemaMovie; artworkOnly?: boolean }) {
  const [failed, setFailed] = useState<string>()
  return <div className={styles.poster}>
    {movie.poster && failed !== movie.poster
      ? <>
        {artworkOnly && <img className={styles.posterBackdrop} src={movie.poster} alt="" aria-hidden="true" />}
        <img className={artworkOnly ? styles.posterArtwork : undefined} src={movie.poster} alt={`${movie.title} poster`} onError={() => setFailed(movie.poster)} />
      </>
      : movie.art ? <div role="img" aria-label={`${movie.title} poster`} className={`${demoStyle.art} ${demoStyle[movie.art]}`} />
        : artworkOnly ? null : <span>Poster unavailable</span>}
  </div>
}

type PosterFrame = { movie: CinemaMovie; unavailable?: boolean }

function LobbyPortrait({ movie }: { movie: CinemaMovie }) {
  const [frame, setFrame] = useState<{ current: PosterFrame; outgoing?: PosterFrame }>({ current: { movie } })

  useEffect(() => {
    if (movie.id === frame.current.movie.id && movie.poster === frame.current.movie.poster) return
    let cancelled = false
    const show = (unavailable = false) => {
      if (!cancelled) setFrame(({ current }) => ({ current: { movie, unavailable }, outgoing: current }))
    }
    const image = movie.poster ? new Image() : undefined
    if (image && movie.poster) {
      // Keep the current poster visible until the incoming artwork is ready.
      if (typeof image.decode === 'function') {
        image.src = movie.poster
        void image.decode().then(() => show(), () => show(true))
      } else {
        image.onload = () => show()
        image.onerror = () => show(true)
        image.src = movie.poster
      }
    } else {
      show()
    }
    return () => { cancelled = true }
  }, [movie, frame.current])

  function portrait({ movie: entry, unavailable }: PosterFrame, outgoing: boolean) {
    return <div key={entry.id + (entry.poster ?? '')}
      className={`${styles.screen} ${styles.portrait} ${styles.lobbyFrame}`}
      aria-hidden={outgoing || undefined}
      inert={outgoing || undefined}
      data-cinema-transition={outgoing ? 'outgoing' : frame.outgoing ? 'incoming' : undefined}>
      <MoviePoster movie={unavailable ? { ...entry, poster: undefined } : entry} artworkOnly />
    </div>
  }

  return <section className={styles.lobbyPortrait} data-cinema-movie={frame.current.movie.id} data-cinema-phase="lobby">
    {frame.outgoing && portrait(frame.outgoing, true)}
    {portrait(frame.current, false)}
  </section>
}

export function CinemaDisplay({ cinema, screen, now }: { cinema: CinemaPlayback; screen: Screen; now: number }) {
  const [lobby, setLobby] = useState(demos)
  const selected = cinema.movie
  useEffect(() => {
    if (selected || screen === 'table') return
    const abort = new AbortController()
    const refresh = () => fetch('/api/cinema/lobby', { signal: abort.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!abort.signal.aborted && data?.movies?.length) setLobby(data.movies) })
      .catch(() => {})
    void refresh()
    const timer = window.setInterval(refresh, cinemaLobbyRefreshInterval)
    return () => { clearInterval(timer); abort.abort() }
  }, [screen, selected, cinema.catalogVersion])
  const slot = Math.floor(now / cinemaPosterInterval)
  const pass = Math.floor(slot / lobby.length)
  const rotation = useMemo(() => shuffleCinemaLobby(lobby, pass), [lobby, pass])

  if (screen === 'table' && !selected) {
    return <section className={styles.lobby} aria-label="Cinema Lobby">
      <div className={styles.lobbyMark} aria-hidden="true">GT</div>
      <h1>Griffith Theatre</h1>
      <p>Cinema Lobby</p>
    </section>
  }

  const index = slot + Number(screen === 'right')
  if (!selected) return <LobbyPortrait movie={rotation[index % rotation.length]} />
  if (screen !== 'table') return <section className={`${styles.screen} ${styles.portrait}`}
    data-cinema-movie={selected.id} data-cinema-phase="selected">
    <MoviePoster key={selected.id} movie={selected} artworkOnly />
  </section>
  const movie = selected
  const { position, remaining, finished } = cinemaPosition(cinema, now)
  const status = finished ? 'Finished' : cinema.playing ? 'Playing' : cinema.hasStarted ? 'Paused' : 'Ready to start'
  const runtime = cinema.runtime ?? 0
  return <section className={`${styles.screen} ${styles.landscape}`}
    data-cinema-movie={movie.id} data-cinema-phase="selected">
    <MoviePoster key={movie.id} movie={movie} />
    <div className={styles.info}>
      <p className={styles.label}>{status}{movie.source === 'demo' && ' · Demo'}</p>
      <h1>{movie.title}</h1>
      <p className={styles.meta}>{movie.year ?? 'Year unavailable'}</p>
      <div className={styles.timing}>
        <div className={styles.track} role="progressbar" aria-label="Movie progress"
          aria-valuenow={Math.floor(position)} aria-valuemax={runtime || undefined}>
          <div style={{ width: `${runtime ? position / runtime * 100 : 0}%` }} />
        </div>
        <div className={styles.times}>
          <span><small>Elapsed</small>{formatPlaybackTime(position)}</span>
          <span><small>Remaining</small>{remaining === null ? '–' : formatPlaybackTime(Math.ceil(remaining))}</span>
        </div>
      </div>
      {movie.source === 'tmdb' && <CinemaCredits />}
    </div>
  </section>
}
