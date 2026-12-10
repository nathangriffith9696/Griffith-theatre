'use client'

import { useEffect, useState } from 'react'
import { cinemaPosition, tmdbAttribution, tmdbLogo, type CinemaMovie, type CinemaPlayback } from '../lib/cinema'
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

export function MoviePoster({ movie }: { movie: CinemaMovie }) {
  const [failed, setFailed] = useState<string>()
  return <div className={styles.poster}>
    {movie.poster && failed !== movie.poster
      ? <img src={movie.poster} alt={`${movie.title} poster`} onError={() => setFailed(movie.poster)} />
      : movie.art ? <div aria-hidden="true" className={`${demoStyle.art} ${demoStyle[movie.art]}`} />
        : <span>Poster unavailable</span>}
  </div>
}

export function CinemaDisplay({ cinema, screen, now }: { cinema: CinemaPlayback; screen: Screen; now: number }) {
  const [lobby, setLobby] = useState(demos)
  const selected = cinema.movie
  useEffect(() => {
    if (selected || screen === 'table') return
    const abort = new AbortController()
    fetch('/api/cinema/lobby', { signal: abort.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!abort.signal.aborted && data?.movies?.length) setLobby(data.movies) })
      .catch(() => {})
    return () => abort.abort()
  }, [screen, selected, cinema.catalogVersion])

  if (screen === 'table' && !selected) {
    return <section className={styles.lobby} aria-label="Cinema Lobby">
      <div className={styles.lobbyMark} aria-hidden="true">GT</div>
      <h1>Griffith Theatre</h1>
      <p>Cinema Lobby</p>
    </section>
  }

  const index = Math.floor(now / 9000) + Number(screen === 'right')
  const movie = selected ?? lobby[index % lobby.length]
  const { position, remaining, finished } = cinemaPosition(cinema, now)
  const status = finished ? 'Finished' : cinema.playing ? 'Playing' : cinema.hasStarted ? 'Paused' : 'Ready to start'
  const runtime = cinema.runtime ?? 0
  return <section className={`${styles.screen} ${screen === 'table' ? styles.landscape : styles.portrait}`}
    data-cinema-movie={movie.id} data-cinema-phase={selected ? 'selected' : 'lobby'}>
    <MoviePoster key={movie.id} movie={movie} />
    <div className={styles.info}>
      <p className={styles.label}>{selected ? status : 'Cinema Lobby'}{movie.source === 'demo' && ' · Demo'}</p>
      <h1>{movie.title}</h1>
      <p className={styles.meta}>{movie.year ?? 'Year unavailable'}</p>
      {screen === 'table' && <div className={styles.timing}>
        <div className={styles.track} role="progressbar" aria-label="Movie progress"
          aria-valuenow={Math.floor(position)} aria-valuemax={runtime || undefined}>
          <div style={{ width: `${runtime ? position / runtime * 100 : 0}%` }} />
        </div>
        <div className={styles.times}>
          <span><small>Elapsed</small>{formatPlaybackTime(position)}</span>
          <span><small>Remaining</small>{remaining === null ? '–' : formatPlaybackTime(Math.ceil(remaining))}</span>
        </div>
      </div>}
      {movie.source === 'tmdb' && <CinemaCredits />}
    </div>
  </section>
}
