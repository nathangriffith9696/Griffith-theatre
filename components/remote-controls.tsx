'use client'

import { useState, type FormEvent } from 'react'
import { GAMES, type Game } from '../lib/sports'
import { nbaScoreSourceLabel, nbaScoreUpdateTime, replaySpeeds, type ReplaySpeed, type ShotFilter, type SportsSource } from '../lib/live-sports'
import type { League } from '../lib/sports-branding'
import { musicTracks } from '../lib/entertainment'
import { screens, type Command, type Screen, type SportView, type TheatreState } from '../lib/theatre'
import { CinemaControls } from './cinema-controls'
import { TvSyncControls } from './tv-sync-controls'
import styles from './remote.module.css'

export const screenLabels: Record<Screen, string> = { left: 'Left TV', right: 'Right TV', table: 'Coffee table' }
type Dispatch = (command: Command) => Promise<boolean>

const sources: { value: SportsSource; label: string }[] = [
  { value: 'live', label: 'Live' },
  { value: 'simulation', label: 'Simulation' },
  { value: 'replay', label: 'Developer Replay' },
]

const gameGroups: { league: League; label: string }[] = [
  { league: 'NFL', label: 'Football · NFL' },
  { league: 'NCAA Football', label: 'Football · NCAA' },
  { league: 'NBA', label: 'Basketball · NBA' },
  { league: 'NCAA Basketball', label: 'Basketball · NCAA' },
]

type SportsState = TheatreState['sports']

function matchupLabel(game: Game) {
  return `${game.away.fullName} at ${game.home.fullName}`
}

function GamePicker({ label, value, sports, select, disabled }: {
  label: string
  value: string | null
  sports: SportsState
  select: (value: string | null) => void
  disabled: boolean
}) {
  const choices = sports.source === 'simulation' ? GAMES : sports.feed.choices
  const retained = value ? sports.feed.games[value]?.game : undefined
  const showRetained = value !== null && !choices.some(game => game.id === value)
  return <label>{label}
    <select value={value ?? ''} onChange={event => select(event.target.value || null)} disabled={disabled}>
      <option value="">Select a game</option>
      {showRetained && <option value={value} disabled hidden>{retained ? matchupLabel(retained) : 'Current selection'}</option>}
      {gameGroups.map(({ league, label: groupLabel }) => {
        const games = choices.filter(game => game.league === league)
        return games.length > 0 && <optgroup key={league} label={groupLabel}>
          {games.map(game => <option key={game.id} value={game.id}>{matchupLabel(game)}</option>)}
        </optgroup>
      })}
    </select>
  </label>
}

function LiveFeedStatus({ feed, watchedId }: { feed: SportsState['feed']; watchedId: string | null }) {
  const nba = feed.leagues.NBA
  const watched = watchedId ? feed.games[watchedId] : undefined
  const watchedSource = watched?.update?.scoreSource
  const scoreTime = nbaScoreUpdateTime(watched?.scoreUpdatedAt)
  const statuses = (['NFL', 'NBA'] as const).map(league => ({ league, status: feed.leagues[league]?.status ?? 'loading' }))
  const messages = statuses.flatMap(({ league, status }) => {
    if (status === 'unconfigured') return [`${league} live data needs a BALLDONTLIE API key.`]
    if (status === 'unavailable') return [`${league} live data is temporarily unavailable${league === 'NBA' && nba?.primaryError ? ` (NBA.com ${nba.primaryError})` : ''}. Previously confirmed results may be stale.`]
    return []
  })
  if (nba?.scoreSource) messages.push(`NBA scores: ${nbaScoreSourceLabel(nba.scoreSource)}${nba.primaryError ? ` (NBA.com ${nba.primaryError})` : ''}.`)
  if (nba?.status === 'ok' && nba.liveGames === 0) {
    messages.push('No live NBA games on the current feed.')
  }
  if (watchedSource && scoreTime) messages.push(`Watched score updated at ${scoreTime} · ${nbaScoreSourceLabel(watchedSource)}${watched?.stale ? ' · Stale' : ''}`)
  if (!feed.choices.length && statuses.every(({ status }) => status === 'ok')) messages.push('No live games available.')
  if (statuses.some(({ status }) => status === 'loading')) messages.push('Checking for live games…')

  return <div aria-live="polite" className={messages.length ? styles.form : undefined}>
    {messages.map(message => <p key={message} className={styles.muted}>{message}</p>)}
  </div>
}

function ReplayControls({ replay, dispatch, disabled }: {
  replay: SportsState['replay']
  dispatch: Dispatch
  disabled: boolean
}) {
  return <fieldset className={styles.form}>
    <legend>Replay playback</legend>
    <div className={styles.actions}>
      <button type="button" className={styles.action} disabled={disabled}
        onClick={() => void dispatch({ type: 'sports', replay: { action: replay.playing ? 'pause' : 'play' } })}>
        {replay.playing ? 'Pause replay' : 'Play replay'}
      </button>
      <button type="button" className={`${styles.action} ${styles.secondary}`} disabled={disabled}
        onClick={() => void dispatch({ type: 'sports', replay: { action: 'next' } })}>
        Next play
      </button>
    </div>
    <label>Replay speed
      <select value={replay.speed} disabled={disabled}
        onChange={event => void dispatch({ type: 'sports', replay: { action: 'speed', speed: Number(event.target.value) as ReplaySpeed } })}>
        {replaySpeeds.map(speed => <option key={speed} value={speed}>{speed}×</option>)}
      </select>
    </label>
  </fieldset>
}

function ShotChartControls({ sports, dispatch, disabled }: {
  sports: SportsState
  dispatch: Dispatch
  disabled: boolean
}) {
  const assignment = sports.assignments.table
  const id = sports.follow ? sports.gameId : assignment.gameId
  if (sports.source === 'simulation' || assignment.view !== 'visual' || !id) return null

  const released = sports.feed.games[id]
  const game = released?.game ?? sports.feed.choices.find(choice => choice.id === id)
  if (game?.league !== 'NBA') return null

  const update = released?.update
  const shots = update?.shots ?? []
  const teams = (['away', 'home'] as const).map(side => {
    const players = new Map<string, string>()
    for (const player of update?.nbaBox?.[side].players ?? []) players.set(player.id, player.name)
    for (const shot of shots) {
      if (shot.side === side && shot.playerId && shot.playerName && !players.has(shot.playerId)) {
        players.set(shot.playerId, shot.playerName)
      }
    }
    return { side, name: game[side].fullName, players: [...players].sort((a, b) => a[1].localeCompare(b[1])) }
  })
  const filter = sports.shotFilter
  const existingPlayer = teams.some(({ players }) => players.some(([playerId]) => filter === `player:${playerId}`))
  const retainedPlayer = filter.startsWith('player:') && !existingPlayer
  const hasLocations = shots.some(shot => Number.isFinite(shot.x) && Number.isFinite(shot.y))

  return <fieldset className={styles.form}>
    <legend>Coffee table shot chart</legend>
    <label>Shot chart filter
      <select value={filter} disabled={disabled}
        onChange={event => void dispatch({ type: 'sports', shotFilter: event.target.value as ShotFilter })}>
        <option value="all">Both teams</option>
        {teams.map(({ side, name }) => <option key={side} value={side}>{name}</option>)}
        {retainedPlayer && <option value={filter} disabled hidden>Selected player</option>}
        {teams.map(({ side, name, players }) => players.length > 0 && <optgroup key={side} label={`${name} players`}>
          {players.map(([playerId, name]) => <option key={playerId} value={`player:${playerId}`}>{name}</option>)}
        </optgroup>)}
      </select>
    </label>
    {!update && <p className={styles.muted}>Player and shot data appear after this matchup syncs to the broadcast.</p>}
    {update && !hasLocations && <p className={styles.muted}>Shot locations are unavailable. The table shows any available shooting splits and scoring history.</p>}
    {update && teams.every(({ players }) => players.length === 0) && <p className={styles.muted}>Player filters appear when the feed includes player details.</p>}
  </fieldset>
}

function SportsControls({ state, dispatch, disabled }: { state: TheatreState; dispatch: Dispatch; disabled: boolean }) {
  const { sports, settings } = state
  const { source } = sports
  const watchedId = sports.follow ? sports.gameId : sports.watchedId
  const watched = watchedId ? sports.feed.games[watchedId]?.game : undefined
  return <div className={styles.form}>
    <div className={styles.segmented} role="group" aria-label="Sports source">
      {sources.map(({ value, label }) => <button key={value} type="button" aria-pressed={source === value} disabled={disabled}
        onClick={() => void dispatch({ type: 'sports', source: value })}>{label}</button>)}
    </div>
    {source === 'simulation' && <span className={styles.tag}>Simulated matchups</span>}
    {source === 'replay' && <span className={styles.tag}>Developer Replay · Fixture data</span>}
    {source === 'live' && <LiveFeedStatus feed={sports.feed} watchedId={sports.follow ? sports.gameId : sports.watchedId} />}
    <div className={styles.segmented} role="group" aria-label="Game assignment">
      <button type="button" aria-pressed={sports.follow} disabled={disabled} onClick={() => dispatch({ type: 'sports', follow: true })}>Follow Game</button>
      <button type="button" aria-pressed={!sports.follow} disabled={disabled} onClick={() => dispatch({ type: 'sports', follow: false })}>Custom</button>
    </div>
    {sports.follow
      ? <GamePicker label="Matchup" value={sports.gameId} sports={sports} select={gameId => dispatch({ type: 'sports', gameId })} disabled={disabled} />
      : <>
        {source !== 'simulation' && <>
          <GamePicker label="Main TV matchup" value={sports.watchedId} sports={sports} select={watchedId => dispatch({ type: 'sports', watchedId })} disabled={disabled} />
          <p className={styles.muted}>Pick the game you’re watching on the main TV. Broadcast delay follows that matchup across the room.</p>
        </>}
        {screens.map(screen => {
          const assignment = sports.assignments[screen]
          return <fieldset key={screen} className={styles.form}>
            <legend>{screenLabels[screen]}</legend>
            <GamePicker label={`${screenLabels[screen]} matchup`} value={assignment.gameId} sports={sports} disabled={disabled}
              select={gameId => dispatch({ type: 'sports', assignment: { screen, gameId } })} />
            <label>Display {screenLabels[screen]} as
              <select value={assignment.view} disabled={disabled} onChange={event => dispatch({ type: 'sports', assignment: { screen, view: event.target.value as SportView } })}>
                <option value="visual">Field or court</option>
                <option value="score">Matchup scoreboard</option>
                <option value="league">Around the League</option>
                <option value="stats">Game statistics</option>
              </select>
            </label>
          </fieldset>
        })}
      </>}
    {source === 'live' && sports.feed.nflMetaStatus &&
      <p className={styles.muted} role="status">{nflMetaStatus[sports.feed.nflMetaStatus]}</p>}
    <ShotChartControls sports={sports} dispatch={dispatch} disabled={disabled} />
    {watched && (watched.league === 'NBA' || watched.league === 'NFL') &&
      <TvSyncControls key={source + ':' + watched.id} game={watched} disabled={disabled} />}
    <DelayField quick delay={settings.broadcastDelay} dispatch={dispatch} disabled={disabled} />
    {source === 'replay' && <ReplayControls replay={sports.replay} dispatch={dispatch} disabled={disabled} />}
  </div>
}

const nflMetaStatus = {
  unconfigured: 'NFLMeta field tracking needs a key in Settings.',
  matching: 'Looking up this matchup on NFLMeta…',
  'no-kickoff': 'NFLMeta needs a scheduled kickoff for this matchup.',
  'no-match': 'NFLMeta has no live match for these teams and kickoff.',
  ambiguous: 'NFLMeta returned multiple matches for these teams and kickoff.',
  unavailable: 'NFLMeta field tracking is temporarily unavailable.',
  tracking: 'NFLMeta matchup matched. Field timing is unverified on a live broadcast.',
}

type DelayFieldProps = { delay: number; dispatch: Dispatch; disabled: boolean }

export function DelayField({ delay, dispatch, disabled, quick }: DelayFieldProps & { quick?: boolean }) {
  return <div className={styles.form}>
    {quick && <div className={styles.quickDelay} role="group" aria-label="Quick broadcast delay">
      <span aria-live="polite" className={styles.tag} data-confirmed-delay={delay}>Current delay {delay}s</span>
      <button className={`${styles.action} ${styles.secondary}`} type="button" disabled={disabled}
        onClick={() => void dispatch({ type: 'settings', adjustBroadcastDelay: 5 })}>Table is ahead · add 5s</button>
      <button className={`${styles.action} ${styles.secondary}`} type="button" disabled={disabled}
        onClick={() => void dispatch({ type: 'settings', adjustBroadcastDelay: -5 })}>Table is behind · subtract 5s</button>
    </div>}
    <DelayEditor key={delay} delay={delay} dispatch={dispatch} disabled={disabled} />
  </div>
}

function DelayEditor({ delay, dispatch, disabled }: DelayFieldProps) {
  const [seconds, setSeconds] = useState(String(delay))
  return <form className={styles.form} onSubmit={event => { event.preventDefault(); dispatch({ type: 'settings', broadcastDelay: Number(seconds) }) }}>
    <div className={styles.row}>
      <label>Broadcast delay (seconds)
        <input type="number" min={0} max={180} step={0.1} required value={seconds} disabled={disabled} onChange={event => setSeconds(event.target.value)} />
      </label>
      <button className={styles.action} type="submit" disabled={disabled}>Apply delay</button>
    </div>
    <input type="range" aria-label="Adjust broadcast delay" min={0} max={180} step={0.1}
      value={seconds} disabled={disabled} onChange={event => setSeconds(event.target.value)} />
  </form>
}

function GameControls({ game, dispatch, disabled }: { game: TheatreState['game']; dispatch: Dispatch; disabled: boolean }) {
  const [names, setNames] = useState(['', ''])
  const [editing, setEditing] = useState(false)
  const running = game.players.length > 0 && game.winner === null
  return <div className={styles.form}>
    {game.players.length > 0 && <>
      <p className={styles.muted}>{game.winner === null ? `${game.players[game.turn]?.name}’s turn` : `${game.players[game.winner]?.name} won!`}{game.lastDraw && ` · Last card: ${game.lastDraw}`}</p>
      <div className={styles.actions}>
        {running && <button type="button" className={styles.action} disabled={disabled} onClick={() => dispatch({ type: 'game', action: 'draw' })}>Draw a card</button>}
        <button type="button" className={`${styles.action} ${styles.secondary}`} aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? 'Cancel new game' : 'New game'}</button>
      </div>
    </>}
    {(editing || game.players.length === 0) && <form className={styles.form} onSubmit={async event => { event.preventDefault(); if (await dispatch({ type: 'game', action: 'start', names: names.map(name => name.trim()) })) setEditing(false) }}>
      {names.map((name, index) => <label key={index}>Player {index + 1}<input required value={name} maxLength={24} onChange={event => setNames(names.map((value, position) => position === index ? event.target.value : value))} /></label>)}
      <div className={styles.actions}>
        {names.length < 6 && <button type="button" className={`${styles.action} ${styles.secondary}`} onClick={() => setNames([...names, ''])}>Add player</button>}
        {names.length > 2 && <button type="button" className={`${styles.action} ${styles.secondary}`} onClick={() => setNames(names.slice(0, -1))}>Remove last player</button>}
        <button type="submit" className={styles.action} disabled={disabled || names.some(name => !name.trim())}>Start game</button>
      </div>
    </form>}
  </div>
}

function MusicControls({ music, dispatch, disabled }: { music: TheatreState['music']; dispatch: Dispatch; disabled: boolean }) {
  const track = musicTracks[music.trackIndex % musicTracks.length]
  return <div className={styles.form}>
    <span className={styles.tag}>Simulated playback</span>
    <p className={styles.muted}>{track.title} · {track.artist}</p>
    <div className={styles.actions}>
      <button type="button" className={styles.action} disabled={disabled} onClick={() => dispatch({ type: 'music', action: music.playing ? 'pause' : 'play' })}>{music.playing ? 'Pause music' : 'Play music'}</button>
      <button type="button" className={`${styles.action} ${styles.secondary}`} disabled={disabled} onClick={() => dispatch({ type: 'music', action: 'next' })}>Next track</button>
      <a href="/party" className={styles.shortcut}>Guest request page ↗</a>
    </div>
    {music.requests.length > 0 && <>
      <h3 className={styles.smallHeading}>Guest requests</h3>
      <ul className={styles.queue}>{music.requests.map(request => <li key={request.id}><span>{request.song} · {request.guest}</span><button type="button" className={`${styles.action} ${styles.secondary}`} disabled={disabled} aria-label={`Remove ${request.song}`} onClick={() => dispatch({ type: 'music', action: 'remove', id: request.id })}>Remove</button></li>)}</ul>
    </>}
  </div>
}

const uploadTypes = 'image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime'

function AmbientControls({ ambient, dispatch, disabled }: { ambient: TheatreState['ambient']; dispatch: Dispatch; disabled: boolean }) {
  const [name, setName] = useState('')
  const [newAlbumName, setNewAlbumName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmAlbumDelete, setConfirmAlbumDelete] = useState(false)
  const albumItems = ambient.items.filter(item => item.album === ambient.album)

  async function updateMedia(path: string, init: RequestInit) {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(path, init)
      if (!response.ok) {
        const details: { error?: string } | null = await response.json().catch(() => null)
        setError(details?.error ?? 'The album could not be updated.')
        return false
      }
      return true
    } catch {
      setError('Could not reach the theatre. Reconnect and try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const body = new FormData(form)
    body.set('album', ambient.album)
    if (await updateMedia('/api/media', { method: 'POST', body })) form.reset()
  }

  function patchMedia(path: string, body: Record<string, string>) {
    return updateMedia(path, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  }

  return <div className={styles.form}>
    <label>Active album
      <select value={ambient.album} disabled={disabled || busy} onChange={event => { setNewAlbumName(''); setConfirmAlbumDelete(false); void dispatch({ type: 'ambient', action: 'select', album: event.target.value }) }}>
        {ambient.albums.map(album => <option key={album}>{album}</option>)}
      </select>
    </label>
    <form className={styles.row} onSubmit={async event => { event.preventDefault(); if (await dispatch({ type: 'ambient', action: 'create', album: name.trim() })) { setName(''); setConfirmAlbumDelete(false) } }}>
      <label>New album name<input required maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
      <button type="submit" className={styles.action} disabled={disabled || busy || !name.trim()}>Create</button>
    </form>
    <form className={styles.row} onSubmit={async event => { event.preventDefault(); if (await patchMedia('/api/albums', { from: ambient.album, to: newAlbumName.trim() })) setNewAlbumName('') }}>
      <label>Rename active album<input required maxLength={80} value={newAlbumName} onChange={event => setNewAlbumName(event.target.value)} /></label>
      <button type="submit" className={styles.action} disabled={disabled || busy || !newAlbumName.trim() || ambient.albums.includes(newAlbumName.trim())}>Rename</button>
    </form>
    <form className={styles.form} onSubmit={handleUpload}>
      <label>Photo or video<input name="file" required type="file" accept={uploadTypes} disabled={busy || disabled} /></label>
      <button type="submit" className={styles.action} disabled={busy || disabled}>Upload to album</button>
    </form>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {albumItems.length > 0 && <ul className={styles.queue}>{albumItems.map(item => {
      const itemPath = `/api/media/${encodeURIComponent(item.id)}`
      return <li className={styles.mediaRow} key={item.id}>
        <span>{item.name}</span>
        <div className={styles.actions}>
          {ambient.albums.length > 1 && <select aria-label={`Move ${item.name} to another album`} value="" disabled={disabled || busy} onChange={event => { if (event.target.value) void patchMedia(itemPath, { album: event.target.value }) }}>
            <option value="">Move to album</option>
            {ambient.albums.filter(album => album !== ambient.album).map(album => <option key={album}>{album}</option>)}
          </select>}
          <button type="button" className={`${styles.action} ${styles.secondary}`} disabled={disabled || busy} aria-label={`Remove ${item.name}`} onClick={() => { if (window.confirm(`Remove ${item.name}?`)) void updateMedia(itemPath, { method: 'DELETE' }) }}>Remove</button>
        </div>
      </li>
    })}</ul>}
    {confirmAlbumDelete && albumItems.length === 0
      ? <div className={styles.actions}>
          <p className={styles.muted}>Delete the empty album {ambient.album}?</p>
          <button type="button" className={styles.action} disabled={disabled || busy} onClick={async () => { if (await dispatch({ type: 'ambient', action: 'delete', album: ambient.album })) setConfirmAlbumDelete(false) }}>Delete album</button>
          <button type="button" className={`${styles.action} ${styles.secondary}`} onClick={() => setConfirmAlbumDelete(false)}>Cancel</button>
        </div>
      : <button type="button" className={`${styles.action} ${styles.secondary}`} disabled={disabled || busy || albumItems.length > 0} onClick={() => setConfirmAlbumDelete(true)}>Delete empty album…</button>}
  </div>
}

function EventControls({ events, dispatch, disabled }: { events: TheatreState['events']; dispatch: Dispatch; disabled: boolean }) {
  const [seconds, setSeconds] = useState('15')
  return <div className={styles.form}>
    {events.targetAt && <p className={styles.muted}>{events.test ? 'Test countdown' : 'New Year’s countdown'} · {new Date(events.targetAt).toLocaleString('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' })}</p>}
    <div className={styles.actions}>
      <button type="button" className={styles.action} disabled={disabled} onClick={() => dispatch({ type: 'events', action: 'new-year' })}>Schedule New Year’s Eve</button>
      {events.targetAt && <button type="button" className={`${styles.action} ${styles.secondary}`} disabled={disabled} onClick={() => dispatch({ type: 'events', action: 'cancel' })}>Cancel countdown</button>}
    </div>
    <form className={styles.row} onSubmit={event => { event.preventDefault(); dispatch({ type: 'events', action: 'test', seconds: Number(seconds) }) }}>
      <label>Test duration (seconds)<input value={seconds} type="number" min={1} max={300} required onChange={event => setSeconds(event.target.value)} /></label>
      <button type="submit" className={styles.action} disabled={disabled}>Test countdown</button>
    </form>
  </div>
}

export function ModeControls({ state, dispatch, disabled }: { state: TheatreState; dispatch: Dispatch; disabled: boolean }) {
  switch (state.mode) {
    case 'sports': return <SportsControls state={state} dispatch={dispatch} disabled={disabled} />
    case 'cinema': return <CinemaControls cinema={state.cinema} dispatch={dispatch} disabled={disabled} />
    case 'game': return <GameControls game={state.game} dispatch={dispatch} disabled={disabled} />
    case 'music': return <MusicControls music={state.music} dispatch={dispatch} disabled={disabled} />
    case 'ambient': return <AmbientControls ambient={state.ambient} dispatch={dispatch} disabled={disabled} />
    case 'events': return <EventControls events={state.events} dispatch={dispatch} disabled={disabled} />
    case 'news': return <div className={styles.form}><span className={styles.tag}>Simulated news and weather</span><p className={styles.muted}>Headlines on the left TV, Norwalk weather on the right TV and the dashboard on the coffee table.</p></div>
    case 'off': return <p className={styles.muted}>Select a theatre mode to wake the displays.</p>
  }
}
