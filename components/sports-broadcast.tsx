import type { Game } from '../lib/sports'
import type { simulateGame } from '../lib/sports'
import { abbreviationLogo, type TeamBrand } from '../lib/sports-branding'
import type { resolveTheme } from '../lib/sports-branding'
import type { Screen, Presentation } from '../lib/theatre'
import styles from './sports.module.css'

export type BroadcastProps = {
  game: Game
  snapshot: ReturnType<typeof simulateGame>
  theme: ReturnType<typeof resolveTheme>
  screen: Screen
  presentation: Presentation
  elapsedMs: number
}

export function TeamLogo({ team, className, alternate }: { team: TeamBrand; className?: string; alternate?: boolean }) {
  return <img className={className} src={alternate ? team.alternateLogo ?? team.logo : team.logo} alt="" aria-hidden="true" draggable={false} onError={event => {
    const fallback = abbreviationLogo(team)
    if (event.currentTarget.src !== fallback) event.currentTarget.src = fallback
  }} />
}

export function TeamLogoOnSurface({ team, ...placement }: React.SVGProps<SVGImageElement> & { team: TeamBrand }) {
  return <image {...placement} href={team.alternateLogo ?? team.logo} onError={event => {
    const fallback = abbreviationLogo(team)
    if (event.currentTarget.getAttribute('href') !== fallback) event.currentTarget.setAttribute('href', fallback)
  }} />
}

export function footballDown(snapshot: BroadcastProps['snapshot']) {
  const down = ['1ST', '2ND', '3RD', '4TH'][snapshot.footballPlay.down - 1]
  return snapshot.period === 'Final' ? 'Final' : `${down} & ${snapshot.goalToGo ? 'GOAL' : snapshot.yardsToGo}`
}

export function BroadcastScorebar({ game, snapshot, presentation, elapsedMs }: BroadcastProps) {
  const finished = snapshot.period === 'Final'
  const teams = [
    { team: game.away, score: snapshot.awayScore },
    { team: game.home, score: snapshot.homeScore },
  ]
  return <footer className={styles.scorebar} aria-label="Broadcast scoreboard">
    <div className={styles.scorebarTeams}>
      {teams.map(({ team, score }, index) => <div className={styles.scorebarTeam} key={team.id}>
        <TeamLogo team={team} className={styles.barLogo} />
        <span>{team.code}</span><strong>{score}</strong>
        {snapshot.possession.id === team.id && !finished && <span className={styles.possession} aria-label="Possession">◆</span>}
        {game.sport === 'football' && presentation !== 'focus' &&
          <span className={styles.timeouts} aria-label={`${snapshot.timeouts[index]} timeouts`}>{'▮'.repeat(snapshot.timeouts[index])}</span>}
      </div>)}
    </div>
    <div className={styles.barTime}><span>{snapshot.period}</span><strong>{snapshot.clock}</strong></div>
    <strong className={styles.barSituation}>{game.sport === 'football' ? footballDown(snapshot) :
      snapshot.shotClock === null ? 'Final' : `SHOT ${snapshot.shotClock}`}</strong>
    <span className={styles.barSource}>{elapsedMs < 0 ? `SIM · -${Math.ceil(-elapsedMs / 1000)}s` : 'SIMULATION'}</span>
  </footer>
}

export function BroadcastMatchup(props: BroadcastProps) {
  const { game, snapshot } = props
  return <section className={styles.matchup}>
    <h2>{game.league}</h2>
    <div className={styles.matchupTeams}>
      <div><TeamLogo team={game.away} /><span>{game.away.code}</span><strong>{snapshot.awayScore}</strong></div>
      <div><span>{snapshot.period}</span><strong>{snapshot.clock}</strong></div>
      <div><TeamLogo team={game.home} /><span>{game.home.code}</span><strong>{snapshot.homeScore}</strong></div>
    </div>
    <p>Simulation</p>
  </section>
}
