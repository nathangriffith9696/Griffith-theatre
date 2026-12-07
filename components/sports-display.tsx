import type { CSSProperties } from 'react'
import type { Screen, TheatreState } from '../lib/theatre'
import { getGame, simulateGame } from '../lib/sports'
import { resolveTheme } from '../lib/sports-branding'
import { BroadcastMatchup, type BroadcastProps } from './sports-broadcast'
import { SportsStats } from './sports-stats'
import { SportsLeague } from './sports-league'
import { SportsFootball } from './sports-football'
import { SportsBasketball } from './sports-basketball'
import styles from './sports.module.css'

export function SportsDisplay({ state, screen, now }: { state: TheatreState; screen: Screen; now: number }) {
  const { follow, gameId, assignments, startedAt } = state.sports
  const assignment = assignments[screen]
  const game = getGame(follow ? gameId : assignment.gameId)
  const { broadcastDelay, presentation } = state.settings
  if (!game) return <section className={styles.empty}>
    <p>Game Day · Simulation</p>
    <h2>Choose a matchup</h2>
    <span>Select a football or basketball game from the iPhone remote.</span>
  </section>

  const elapsedMs = now - startedAt - broadcastDelay * 1000
  const snapshot = simulateGame(game, elapsedMs)
  const theme = resolveTheme(game, state.settings, screen)
  const view = presentation === 'subtle' ? 'score' : assignment.view
  const props: BroadcastProps = { game, snapshot, theme, screen, presentation, elapsedMs }
  const appearance = {
    '--sport-accent': theme.accent,
    '--sport-primary': theme.primary,
    '--sport-secondary': theme.secondary,
    '--sport-background': theme.background,
    '--sport-contrast': theme.text,
  } as CSSProperties

  return <section className={styles.broadcast} style={appearance} data-view={view} data-game-id={game.id}
    data-theme={theme.team?.id ?? 'neutral'} data-theme-team={theme.team?.id ?? 'neutral'} data-theme-source={theme.source}>
    {view === 'stats' && <SportsStats {...props} />}
    {view === 'league' && <SportsLeague {...props} />}
    {view === 'score' && <BroadcastMatchup {...props} />}
    {view === 'visual' && (game.sport === 'football' ? <SportsFootball {...props} /> : <SportsBasketball {...props} />)}
  </section>
}
