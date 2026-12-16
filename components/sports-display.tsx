import type { CSSProperties } from 'react'
import type { ReleasedGame } from '../lib/live-sports'
import type { Screen, TheatreState } from '../lib/theatre'
import { getGame, simulateGame } from '../lib/sports'
import { resolveTheme } from '../lib/sports-branding'
import { BroadcastMatchup, type BroadcastProps } from './sports-broadcast'
import { SportsStats } from './sports-stats'
import { LiveSportsLeague, SportsLeague } from './sports-league'
import { SportsLiveView, sportsSourceName } from './sports-live'
import { SportsFootball } from './sports-football'
import { SportsBasketball } from './sports-basketball'
import styles from './sports.module.css'

export function SportsDisplay({ state, screen, now }: { state: TheatreState; screen: Screen; now: number }) {
  const { follow, gameId, assignments, startedAt, source, watchedId, feed } = state.sports
  const assignment = assignments[screen]
  const selectedId = follow ? gameId : assignment.gameId
  const { broadcastDelay, presentation } = state.settings
  const view = presentation === 'subtle' ? 'score' : assignment.view
  const elapsedMs = now - startedAt
  const real = source !== 'simulation'
  const released = selectedId && real ? feed.games[selectedId] : undefined
  const game = real ? released?.game ?? feed.choices.find(candidate => candidate.id === selectedId) : getGame(selectedId)
  const theme = resolveTheme(game, state.settings, screen)
  const appearance = {
    '--sport-accent': theme.accent,
    '--sport-primary': theme.primary,
    '--sport-secondary': theme.secondary,
    '--sport-background': theme.background,
    '--sport-contrast': theme.text,
  } as CSSProperties

  if (real && view === 'league') {
    const league = game?.league ?? feed.choices[0]?.league ?? Object.values(feed.games)[0]?.game.league ?? 'NFL'
    return <section className={styles.broadcast} style={appearance} data-view={view} data-source={source} data-game-id={game?.id}
      data-theme={theme.team?.id ?? 'neutral'} data-theme-team={theme.team?.id ?? 'neutral'} data-theme-source={theme.source}>
      <LiveSportsLeague league={league} feed={feed} watchedId={follow ? gameId : watchedId} elapsedMs={elapsedMs} presentation={presentation} source={source} now={now} />
    </section>
  }

  if (!game) return <section className={styles.empty} data-source={source}>
    <p>Game Day · {sportsSourceName(source)}</p>
    <h2>Choose a matchup</h2>
    <span>Select a football or basketball game from the iPhone remote.</span>
  </section>

  if (real) {
    const available: ReleasedGame = released ?? { game, update: null, stale: false, receivedAt: null, releasedAt: null, margin: [] }
    return <section className={styles.broadcast} style={appearance} data-view={view} data-source={source} data-game-id={game.id}
      data-theme={theme.team?.id ?? 'neutral'} data-theme-team={theme.team?.id ?? 'neutral'} data-theme-source={theme.source}
      data-game-status={available.update?.status} data-update-state={available.stale ? 'stale' : available.update ? 'ready' : 'syncing'}>
      <SportsLiveView key={game.id} released={available} view={view} source={source} now={now} table={screen === 'table'} shotFilter={screen === 'table' ? state.sports.shotFilter : 'all'} />
    </section>
  }

  const delayedTime = elapsedMs - broadcastDelay * 1000
  const snapshot = simulateGame(game, delayedTime)
  const props: BroadcastProps = { game, snapshot, theme, screen, presentation, elapsedMs: delayedTime }
  return <section className={styles.broadcast} style={appearance} data-view={view} data-source={source} data-game-id={game.id}
    data-theme={theme.team?.id ?? 'neutral'} data-theme-team={theme.team?.id ?? 'neutral'} data-theme-source={theme.source}>
    {view === 'stats' && <SportsStats {...props} />}
    {view === 'league' && <SportsLeague {...props} now={now} />}
    {view === 'score' && <BroadcastMatchup {...props} />}
    {view === 'visual' && (game.sport === 'football' ? <SportsFootball {...props} /> : <SportsBasketball {...props} />)}
  </section>
}
