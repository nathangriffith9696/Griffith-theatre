import { nbaScoreSourceLabel, nbaScoreUpdateTime, type ReleasedGame, type SportsGameUpdate } from '../lib/live-sports'
import { nbaQuarterScoring } from '../lib/nba-quarter-scoring'
import { BasketballCourt } from './sports-basketball'
import { TeamLogo } from './sports-broadcast'
import styles from './nba-table-scoring.module.css'

const sides = ['away', 'home'] as const

export function NbaTableScoring({ update, released }: { update: SportsGameUpdate; released: ReleasedGame }) {
  const { game, period } = update
  const scoreTime = nbaScoreUpdateTime(released.scoreUpdatedAt)
  const { label, selected, visible, margins } = nbaQuarterScoring(update, released)
  const scale = Math.max(1, ...margins.map(Math.abs))
  const chart = margins.map((margin, index) => `${4 + index * 112 / Math.max(1, margins.length - 1)},${24 - margin * 19 / scale}`).join(' ')

  return <section className={styles.layout} data-nba-table-scoring="" aria-label={`${game.away.fullName} at ${game.home.fullName}`}>
    <figure className={styles.hardwood}>
      <BasketballCourt game={game} role="img" aria-label={label}>
        <g textAnchor="middle" className={styles.courtScores}>
          <text x="47" y="7.5" className={styles.quarterLabel}>{label}</text>
          {sides.map((side, index) => {
            const x = index === 0 ? 25 : 69
            return <g key={side} transform={`translate(${x} 28)`} data-quarter-score={side}>
              <rect x="-12" y="-7" width="24" height="14" rx="1.2" className={styles.tile} stroke={game[side].accent} />
              <text y="-2.1" className={styles.code}>{game[side].code}</text>
              <text y="4.8" className={styles.points}>{selected?.[side] ?? '–'}</text>
            </g>
          })}
        </g>
      </BasketballCourt>
    </figure>
    <div className={styles.sideline}>
      <div className={styles.gameScore} aria-label="Overall game score">
        <div className={styles.gameLabel}><strong>{update.status === 'final' ? 'Final' : period ?? 'In progress'}</strong><span>{update.scoreSource ? nbaScoreSourceLabel(update.scoreSource) : 'Game score'}{released.stale ? ' · Stale' : ''}</span></div>
        {sides.map(side => <div key={side} className={styles.team}><TeamLogo team={game[side]} alternate /><span>{game[side].code}</span><strong data-score-side={side}>{(side === 'away' ? update.awayScore : update.homeScore) ?? '–'}</strong></div>)}
        {scoreTime && <small className={styles.missing}>Updated {scoreTime}</small>}
      </div>
      <div className={styles.splits}>
        <table aria-label="Quarter by quarter scoring">
          <thead><tr><th scope="col">Splits</th>{visible.map(split => <th key={split.number} scope="col" data-current={selected?.number === split.number}>{split.label}</th>)}</tr></thead>
          <tbody>{sides.map(side => <tr key={side}><th scope="row">{game[side].code}</th>
            {visible.map(split => <td key={split.number} data-current={selected?.number === split.number}>{split[side] ?? '–'}</td>)}
          </tr>)}</tbody>
        </table>
        {selected && (selected.away === null || selected.home === null) && <span className={styles.missing}>Quarter splits incomplete</span>}
      </div>
      {released.nbaScoreStory && <div className={styles.storySlot}>
        <p data-nba-score-story="" className={styles.story}>{released.nbaScoreStory}</p>
      </div>}
      {margins.length > 1 && <figure className={styles.graph} aria-label="Lead trend from completed quarters and observed scores">
        <figcaption>Lead trend</figcaption>
        <svg viewBox="0 0 120 48" aria-hidden="true" preserveAspectRatio="none">
          <line x1="4" x2="116" y1="24" y2="24" />
          <polyline points={chart} />
        </svg>
      </figure>}
    </div>
  </section>
}
