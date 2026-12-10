'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { cinemaPosition, parseCinemaPosition, type CinemaMovie, type CinemaPlayback } from '../lib/cinema'
import { formatPlaybackTime, movieCatalog } from '../lib/entertainment'
import type { Command } from '../lib/theatre'
import { CinemaCredits, MoviePoster } from './cinema-display'
import { useTheatre } from './theatre-provider'
import styles from './remote.module.css'
import cinemaStyles from './cinema.module.css'

type Props = {
  cinema: CinemaPlayback
  disabled: boolean
  dispatch: (command: Command) => Promise<boolean>
}

function MovieSearch({ disabled, dispatch, catalogVersion }: Omit<Props, 'cinema'> & { catalogVersion: number }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CinemaMovie[]>([])
  const [source, setSource] = useState<'demo' | 'tmdb' | 'unavailable'>()
  const [selecting, setSelecting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const abort = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/cinema/search?q=' + encodeURIComponent(query.trim()), { signal: abort.signal })
        if (!response.ok) throw new Error('Could not search the movie catalog.')
        const data = await response.json()
        if (abort.signal.aborted) return
        setResults(data.movies)
        setSource(data.status)
      } catch {
        if (!abort.signal.aborted) setSource('unavailable')
      }
    }, 300)
    return () => { clearTimeout(timer); abort.abort() }
  }, [query, catalogVersion])

  async function select(movie: CinemaMovie) {
    setError('')
    setSelecting(true)
    try {
      if (movie.source === 'tmdb') {
        const response = await fetch('/api/cinema/movie/' + encodeURIComponent(movie.id))
        if (!response.ok) throw new Error('Movie details unavailable. Try again.')
      }
      await dispatch({ type: 'cinema', movieId: movie.id })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not select the movie.')
    } finally {
      setSelecting(false)
    }
  }

  return <div className={styles.form}>
    <label>Search movies
      <input type="search" value={query} placeholder="Movie title" onChange={event => setQuery(event.target.value)} />
    </label>
    {source === 'demo' && <p className={styles.muted}>Demo catalog. Configure a TMDB token for real movie search and posters.</p>}
    {source === 'unavailable' && <p className={styles.muted}>Real movie search is temporarily unavailable. Demo titles are still available.</p>}
    {query.trim().length >= 2 && <div className={cinemaStyles.results}>
      {results.map(movie => <button className={cinemaStyles.result} type="button" key={movie.id} disabled={disabled || selecting} onClick={() => void select(movie)}>
        <MoviePoster movie={movie} />
        <span><strong>{movie.title}</strong><small>{movie.year ?? 'Year unavailable'}{movie.source === 'demo' ? ' · Demo' : ''}</small></span>
      </button>)}
      {!!source && !results.length && <p className={styles.muted}>No matching movies.</p>}
    </div>}
    {error && <p role="alert" className={styles.muted}>{error}</p>}
    {source === 'tmdb' && <CinemaCredits />}
    <label>Movie (demo)
      <select value="" disabled={disabled || selecting} onChange={event => {
        if (event.target.value) void dispatch({ type: 'cinema', movieId: event.target.value })
      }}>
        <option value="">Choose a demo title</option>
        {movieCatalog.map(movie => <option value={movie.id} key={movie.id}>{movie.title} ({movie.year})</option>)}
      </select>
    </label>
  </div>
}

export function CinemaControls({ cinema, dispatch, disabled }: Props) {
  const { now } = useTheatre()
  const [, tick] = useState(0)
  const [position, setPosition] = useState('')
  const [runtime, setRuntime] = useState('')
  const [error, setError] = useState('')
  const movie = cinema.movie

  useEffect(() => {
    if (!cinema.playing) return
    const timer = window.setInterval(() => tick(value => value + 1), 300)
    return () => window.clearInterval(timer)
  }, [cinema.playing])

  const timing = cinemaPosition(cinema, now())
  if (!movie) return <MovieSearch disabled={disabled} dispatch={dispatch} catalogVersion={cinema.catalogVersion} />

  async function adjust(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const offset = position.trim() ? parseCinemaPosition(position) : undefined
    const duration = runtime.trim() ? parseCinemaPosition(runtime) : undefined
    if (offset === null || duration === null || duration === 0) {
      setError('Use MM:SS or H:MM:SS, and enter a positive runtime.')
      return
    }
    if (offset === undefined && duration === undefined) return
    setError('')
    if (await dispatch({ type: 'cinema', ...(offset === undefined ? {} : { offset }), ...(duration === undefined ? {} : { runtime: duration }) })) {
      setPosition('')
      setRuntime('')
    }
  }

  return <div className={styles.form}>
    <div className={cinemaStyles.selectedTitle}>
      <h3>{movie.title}{movie.year ? ` (${movie.year})` : ''}</h3>
      <p>{formatPlaybackTime(timing.position)} elapsed{timing.remaining !== null && ` · ${formatPlaybackTime(Math.ceil(timing.remaining))} remaining`}</p>
    </div>
    {!cinema.hasStarted && <button type="button" className={`${styles.action} ${cinemaStyles.start}`}
      disabled={disabled || !cinema.runtime} onClick={() => void dispatch({ type: 'cinema', playing: true })}>Start movie</button>}
    {cinema.hasStarted && <div className={styles.actions}>
      {timing.finished ? <button type="button" className={styles.action} disabled={disabled}
        onClick={() => void dispatch({ type: 'cinema', offset: 0, playing: true })}>Restart movie</button>
        : <button type="button" className={styles.action} disabled={disabled || !cinema.runtime}
          onClick={() => void dispatch({ type: 'cinema', playing: !cinema.playing })}>{cinema.playing ? 'Pause' : 'Resume'}</button>}
    </div>}
    <form className={styles.form} onSubmit={adjust}>
      <label>Elapsed time
        <input placeholder="37:20" inputMode="text" value={position} onChange={event => setPosition(event.target.value)} />
      </label>
      <label>Runtime
        <input placeholder={cinema.runtime ? formatPlaybackTime(cinema.runtime) : '2:04:00'} value={runtime} onChange={event => setRuntime(event.target.value)} />
      </label>
      <p className={styles.muted}>{cinema.runtime ? 'Use MM:SS or H:MM:SS.' : 'Enter the movie runtime to enable playback.'}</p>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className={styles.action} disabled={disabled || !(position.trim() || runtime.trim())}>Adjust position</button>
    </form>
    <button type="button" className={`${styles.action} ${styles.secondary}`} disabled={disabled}
      onClick={async () => {
        if (await dispatch({ type: 'cinema', movieId: null })) { setPosition(''); setRuntime(''); setError('') }
      }}>End movie</button>
    {movie.source === 'tmdb' && <CinemaCredits />}
  </div>
}
