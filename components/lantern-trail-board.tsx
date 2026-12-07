import { boardDistricts } from '../lib/entertainment'
import { boardColors, type PieceColor, type TheatreState } from '../lib/theatre'
import styles from './lantern-trail-board.module.css'

const trail = [
  [7, 76], [13, 83], [20, 86], [27, 83], [34, 76], [41, 69],
  [48, 67], [55, 71], [62, 80], [69, 86], [76, 85], [83, 78],
  [89, 68], [90, 55], [86, 44], [80, 39], [73, 41], [66, 48],
  [59, 52], [52, 51], [45, 44], [38, 36], [31, 35], [24, 42],
  [17, 47], [10, 44], [6, 34], [8, 21], [14, 13], [21, 12],
  [28, 16],
] as const

const tileColors: Record<PieceColor, string> = {
  rose: '#f8a4c4', amber: '#ffcf79', mint: '#a8e3bc', violet: '#cfb2ff',
}

const landmarks = [
  { x: 13, y: 62, icon: '🏮', color: '#a1dfc9' },
  { x: 40, y: 85, icon: '🍯', color: '#ffdc90' },
  { x: 76, y: 17, icon: '🧁', color: '#f6b5e1' },
  { x: 76, y: 62, icon: '🍬', color: '#c9b5ff' },
  { x: 41, y: 17, icon: '🍭', color: '#aae7bc' },
] as const

const pawnColors = ['#95264f', '#23468d', '#25604a', '#622f91', '#8e481d', '#34334d']
const pawnOffsets = [[0, 0], [-13, -12], [13, -12], [-13, 12], [13, 12], [0, -22]]

const segments = trail.slice(0, -1).map(([x, y], index) => {
  const [nextX, nextY] = trail[index + 1]
  const dx = nextX - x
  const dy = (nextY - y) * 9 / 16
  return { left: x + '%', top: y + '%', width: Math.hypot(dx, dy) + '%', transform: `translateY(-50%) rotate(${Math.atan2(dy, dx)}rad)` }
})

export function LanternTrailBoard({ game }: { game: TheatreState['game'] }) {
  const current = game.players[game.winner ?? game.turn]
  return <section className={styles.stage}>
    <header className={styles.header}>
      <h1>Lantern Trail</h1>
      <p>{current ? `${current.name} ${game.winner === null ? 'to draw' : 'wins!'}` : 'Add players on the remote'}</p>
    </header>
    <div className={styles.map} role="group" aria-label="Lantern Trail game board">
      {landmarks.map(({ x, y, icon, color }, index) => (
        <div key={icon} className={styles.landmark} style={{ left: x + '%', top: y + '%' }}>
          <span aria-hidden="true" style={{ backgroundColor: color }}>{icon}</span>
          <b>{boardDistricts[index]}</b>
        </div>
      ))}
      {segments.map((segment, index) => <span key={index} aria-hidden="true" className={styles.segment} style={segment} />)}
      {trail.map(([x, y], position) => {
        const label = position === 0 ? 'Start' : position === boardColors.length ? 'Finish' : null
        const color = boardColors[position - 1]
        return <div key={position} className={styles.tile} data-terminal={label ? true : undefined}
          aria-label={label ?? `Space ${position}, ${color}`}
          style={{ left: x + '%', top: y + '%', backgroundColor: label ? '#fff1c8' : tileColors[color] }}>
          {label && <b>{label}</b>}
        </div>
      })}
      {game.players.map((player, index) => {
        const [x, y] = trail[player.position]
        const [offsetX, offsetY] = pawnOffsets[index]
        return <span key={player.name} className={styles.pawn} data-current={index === (game.winner ?? game.turn)}
          role="img" aria-label={`${player.name}, ${player.position === 0 ? 'at Start' : `space ${player.position}`}`}
          style={{ left: x + '%', top: y + '%', backgroundColor: pawnColors[index], marginLeft: offsetX / 7 + 'em', marginTop: offsetY / 7 + 'em' }}>
          {index + 1}
        </span>
      })}
    </div>
    {game.players.length > 0 && <ol className={styles.legend} aria-label="Players">
      {game.players.map((player, index) => <li key={player.name}><span style={{ backgroundColor: pawnColors[index] }}>{index + 1}</span>{player.name}</li>)}
    </ol>}
  </section>
}
