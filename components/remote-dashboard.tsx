'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { getGame } from '../lib/sports'
import { leagues, TEAMS } from '../lib/sports-branding'
import { modes, screens, type Command, type Mode, type Presentation, type Rotation, type Screen, type TheatreState } from '../lib/theatre'
import { DelayField, ModeControls, screenLabels } from './remote-controls'
import { RemoteIcon, type RemoteIconName } from './remote-icons'
import { useTheatre } from './theatre-provider'
import { CredentialSettings } from './credential-settings'
import styles from './remote.module.css'

const modeInfo: Record<Mode, { label: string; caption: string; summary: string }> = {
  sports: { label: 'Game Day', caption: 'Live sports & simulation', summary: 'Follow one matchup or assign a different game to each screen.' },
  cinema: { label: 'Cinema', caption: 'Movie posters & progress', summary: 'Browse the poster gallery and sync movie progress with the main TV.' },
  game: { label: 'Game Night', caption: 'Play the board together', summary: 'Set up players and draw cards in a shared board game.' },
  music: { label: 'Music', caption: 'Artwork, lyrics & queue', summary: 'See what’s playing across the room and collect guest requests.' },
  ambient: { label: 'Ambient', caption: 'Family galleries & clock', summary: 'Play personal photo and video albums on the portrait displays.' },
  events: { label: 'Special Events', caption: 'Countdowns & fireworks', summary: 'Synchronize countdowns and celebrations on all three displays.' },
  news: { label: 'News', caption: 'Headlines & local weather', summary: 'See headlines, Norwalk weather and a dashboard at a glance.' },
  off: { label: 'Off', caption: 'Black out the displays', summary: 'All three secondary displays are black.' },
}

function Section({ title, icon, children, shortcut }: { title: string; icon: RemoteIconName; children: ReactNode; shortcut?: ReactNode }) {
  return <section className={styles.panel}>
    <div className={styles.panelHeading}><RemoteIcon name={icon} /><h2>{title}</h2>{shortcut}</div>
    {children}
  </section>
}

function descriptionFor(state: TheatreState, screen: Screen) {
  if (state.mode === 'sports') {
    const { sports } = state
    const id = sports.follow ? sports.gameId : sports.assignments[screen].gameId
    const game = sports.source === 'simulation' ? getGame(id) : id && (sports.feed.games[id]?.game ?? sports.feed.choices.find(choice => choice.id === id))
    if (!game) return 'Awaiting game selection'
    return `${game.away.code} at ${game.home.code}`
  }
  if (state.mode === 'cinema') {
    const movie = state.cinema.movie
    return movie ? movie.title : screen === 'table' ? 'Cinema lobby' : 'Rotating movie posters'
  }
  if (state.mode === 'game') return { left: 'Current player', right: 'Standings', table: 'Game board' }[screen]
  if (state.mode === 'music') return { left: 'Album artwork', right: 'Lyrics', table: 'Music queue' }[screen]
  if (state.mode === 'events') return { left: 'Countdown', right: 'Ball drop', table: 'Celebration' }[screen]
  if (state.mode === 'news') return { left: 'Headlines', right: 'Norwalk weather', table: 'News dashboard' }[screen]
  if (state.mode === 'ambient') return screen === 'table' ? 'Clock' : state.ambient.album
  return 'Black screen'
}

function PresentationPicker({ presentation, disabled, dispatch }: { presentation: Presentation; disabled: boolean; dispatch: (command: Command) => Promise<boolean> }) {
  const descriptions = { full: 'Show the full layout and graphics.', subtle: 'Dim the display for a darker room.', focus: 'Keep attention on the primary content.' }
  return <>
    <div className={styles.segmented} role="group" aria-label="Presentation mode">
      {(['full', 'subtle', 'focus'] as const).map(option => <button key={option} type="button" disabled={disabled} aria-pressed={presentation === option} onClick={() => dispatch({ type: 'settings', presentation: option })}>{option[0].toUpperCase() + option.slice(1)}</button>)}
    </div>
    <p className={styles.muted}>{descriptions[presentation]}</p>
  </>
}

function SportsBrandingSettings({ settings, disabled, dispatch }: {
  settings: TheatreState['settings']
  disabled: boolean
  dispatch: (command: Command) => Promise<boolean>
}) {
  return <>
    <Section title="Favorite teams" icon="sports">
      <div className={styles.form} id="favorites">
        <p className={styles.muted}>Automatic themes use a participating favorite. If both teams are favorites, the home team sets the theme.</p>
        {leagues.map(league => {
          const teams = TEAMS.filter(team => team.league === league)
          const favoriteCount = teams.filter(team => settings.favoriteTeams.includes(team.id)).length
          return <details className={styles.teamLeague} key={league}>
            <summary>{league}<span>{favoriteCount} selected</span></summary>
            <div className={styles.teamChoices}>
              {teams.map(team => <label key={team.id}>
                <input
                  type="checkbox"
                  checked={settings.favoriteTeams.includes(team.id)}
                  disabled={disabled}
                  onChange={event => void dispatch({ type: 'settings', favoriteTeam: { id: team.id, enabled: event.target.checked } })}
                />
                {team.fullName}
              </label>)}
            </div>
          </details>
        })}
      </div>
    </Section>
    <Section title="Sports display themes" icon="table">
      <div className={styles.form}>
        {screens.map(screen => <label key={screen}>{screenLabels[screen]} sports theme
          <select value={settings.sportsThemes[screen]} disabled={disabled}
            onChange={event => void dispatch({ type: 'settings', sportsTheme: { screen, theme: event.target.value } })}>
            <option value="auto">Automatic</option>
            <option value="neutral">Neutral</option>
            {leagues.map(league => <optgroup key={league} label={league}>
              {TEAMS.filter(team => team.league === league).map(team => <option key={team.id} value={team.id}>{team.fullName}</option>)}
            </optgroup>)}
          </select>
        </label>)}
      </div>
    </Section>
  </>
}

export function RemoteDashboard({ page }: { page: 'remote' | 'settings' }) {
  const { state, connected, ready, hasSnapshot, send } = useTheatre()
  const [error, setError] = useState('')
  const disabled = !connected || !ready
  const meta = modeInfo[state.mode]
  async function dispatch(command: Command) {
    setError('')
    try {
      const result = await send(command)
      if (!result.ok) setError(result.error)
      return result.ok
    } catch {
      setError('The theatre server did not respond. Reconnect and try again.')
      return false
    }
  }

  return <div className={styles.shell}>
    <div className={styles.headerWrap}>
      <header className={styles.header}>
        <Link href="/remote" className={styles.brand}>
          <span className={styles.brandMark}><RemoteIcon name="brand" size={22} /></span>
          <span><span className={styles.brandName}>Griffith Theatre</span><span className={styles.brandType}>Home theatre</span></span>
        </Link>
        <nav className={styles.nav} aria-label="Theatre">
          <Link href="/remote" aria-label="Remote" aria-current={page === 'remote' ? 'page' : undefined}><RemoteIcon name="remote" size={16} /><span>Remote</span></Link>
          <Link href="/preview" aria-label="Preview"><RemoteIcon name="table" size={16} /><span>Preview</span></Link>
          <Link href="/settings" aria-label="Settings" aria-current={page === 'settings' ? 'page' : undefined}><RemoteIcon name="settings" size={16} /><span>Settings</span></Link>
        </nav>
      </header>
    </div>
    <main className={styles.content}>
      <div className={styles.intro}>
        <div><h1>{page === 'remote' ? 'Theatre remote' : 'Theatre settings'}</h1><p>{page === 'remote' ? 'Control your three secondary displays.' : 'Set display orientation, presentation, sports timing and themes.'}</p></div>
        <span className={styles.status} role="status" data-connected={connected && ready}>{connected && ready ? 'Connected' : hasSnapshot ? 'Reconnecting' : 'Connecting'}</span>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {page === 'remote' ? <>
        <section className={styles.hero} aria-label="Active mode">
          <div><p className={styles.heroLabel}><RemoteIcon name={state.mode} size={16} />Active mode</p><h2>{meta.label}</h2><p>{meta.summary}</p></div>
          <div className={styles.heroArt}><RemoteIcon name={state.mode} size={52} /></div>
        </section>
        <div className={styles.columns}>
          <div className={styles.stack}>
            <Section title="Theatre modes" icon="grid">
              <div className={styles.modes}>
                {modes.map(mode => <button className={styles.mode} key={mode} type="button" aria-pressed={state.mode === mode} aria-label={modeInfo[mode].label} aria-description={modeInfo[mode].caption} disabled={disabled} onClick={() => void dispatch({ type: 'mode', mode })}>
                  <span className={styles.modeIcon}><RemoteIcon name={mode} /></span>
                  <span><span className={styles.modeName}>{modeInfo[mode].label}</span><span className={styles.modeCaption}>{modeInfo[mode].caption}</span></span>
                </button>)}
              </div>
            </Section>
            {state.mode !== 'off' && <Section title={`${meta.label} controls`} icon={state.mode}><ModeControls state={state} dispatch={dispatch} disabled={disabled} /></Section>}
          </div>
          <div className={styles.stack}>
            <Section title="Displays" icon="table" shortcut={<Link href="/preview" className={styles.shortcut}>Preview <RemoteIcon name="arrow" size={14} /></Link>}>
              <div className={styles.layers}>
                {screens.map(screen => <div className={styles.displayItem} key={screen}>
                  <span className={styles.modeIcon}><RemoteIcon name={screen === 'table' ? 'table' : 'portrait'} size={16} /></span>
                  <div><Link className={styles.displayTitle} href={`/${screen}`}>{screenLabels[screen]}</Link><span className={styles.displayMeta}>{descriptionFor(state, screen)}</span></div>
                  <Link className={styles.shortcut} href={`/${screen}`} aria-label={`Open ${screenLabels[screen]}`}><RemoteIcon name="arrow" size={15} /></Link>
                </div>)}
              </div>
            </Section>
            <Section title="Presentation" icon="settings"><PresentationPicker presentation={state.settings.presentation} dispatch={dispatch} disabled={disabled} /></Section>
          </div>
        </div>
      </> : <div className={styles.columns}>
        <div className={styles.stack}>
          <Section title="Display rotation" icon="table">
            <p className={styles.muted}>Rotate content to match how each television is installed.</p>
            <div className={styles.form}>
              {screens.map(screen => <label key={screen}>{screenLabels[screen]} rotation
                <select value={state.settings.rotation[screen]} disabled={disabled} onChange={event => void dispatch({ type: 'settings', rotation: { screen, degrees: Number(event.target.value) as Rotation } })}>
                  {[0, 90, 180, 270].map(degrees => <option key={degrees} value={degrees}>{degrees}°</option>)}
                </select>
              </label>)}
            </div>
          </Section>
        </div>
        <div className={styles.stack}>
          <Section title="Presentation" icon="settings"><PresentationPicker presentation={state.settings.presentation} dispatch={dispatch} disabled={disabled} /></Section>
          <Section title="Sports timing" icon="sports"><div className={styles.form}>
            <DelayField key={state.settings.broadcastDelay} delay={state.settings.broadcastDelay} dispatch={dispatch} disabled={disabled} />
            <p className={styles.muted}>Match the delay to the main TV broadcast. In Live, only the watched matchup is delayed.</p>
          </div></Section>
        </div>
        <SportsBrandingSettings settings={state.settings} dispatch={dispatch} disabled={disabled} />
        <Section title="Live sports" icon="sports">
          <CredentialSettings endpoint="/api/settings/sports-key" label="BALLDONTLIE API key" name="API key" />
          <section className={styles.form} aria-labelledby="nflmeta-settings-heading">
            <h3 id="nflmeta-settings-heading">NFLMeta</h3>
            <CredentialSettings endpoint="/api/settings/nflmeta-key" label="NFLMeta API key" name="API key" testOnSave />
          </section>
        </Section>
        <Section title="Cinema posters" icon="cinema">
          <CredentialSettings endpoint="/api/settings/tmdb-token" label="TMDB API Read Access Token" name="TMDB token" />
        </Section>
      </div>}
      <footer className={styles.footer}>Griffith Theatre · Local control</footer>
    </main>
  </div>
}
