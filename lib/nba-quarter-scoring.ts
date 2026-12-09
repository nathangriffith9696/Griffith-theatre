import type { ReleasedGame, SportsGameUpdate } from './live-sports'

const ordinals = ['1st', '2nd', '3rd', '4th']

function quarterNumber(period: string) {
  const overtime = period.match(/^(?:End )?(?:(\d+)OT|OT(\d*)|Overtime)$/i)
  const regulation = period.match(/^(?:End )?Q([1-4])$/i)
  return overtime ? 4 + Number(overtime[1] || overtime[2] || 1)
    : period === 'Halftime' ? 2 : regulation ? Number(regulation[1]) : null
}

export function nbaQuarterScoring(update: SportsGameUpdate, released: Pick<ReleasedGame, 'margin' | 'marginStartPeriod'>) {
  const period = update.period ?? ''
  const current = quarterNumber(period)
  const final = update.status === 'final'
  const splits = new Map<number, { away: number | null; home: number | null }>()
  for (const stat of update.stats ?? []) {
    const quarter = stat.label.match(/^Q([1-4]) points$/)
    const extra = stat.label.match(/^OT (\d+) points$/)
    const number = quarter ? Number(quarter[1]) : extra ? 4 + Number(extra[1]) : null
    if (!number) continue
    splits.set(number, {
      away: typeof stat.away === 'number' ? stat.away : null,
      home: typeof stat.home === 'number' ? stat.home : null,
    })
  }

  const lastOvertime = Math.max(4, ...Array.from(splits, ([number, scores]) =>
    number > 4 && (scores.away || scores.home) ? number : 4))
  const visible = Array.from({ length: Math.max(4, current ?? (final ? lastOvertime : 4)) }, (_, index) => {
    const number = index + 1
    const scores = current !== null && number > current ? undefined : splits.get(number)
    return {
      number,
      label: number <= 4 ? `Q${number}` : number === 5 ? 'OT' : `${number - 4}OT`,
      away: scores?.away ?? null,
      home: scores?.home ?? null,
    }
  })
  const selected = current === null ? null : visible[current - 1]
  const label = current === null ? 'Quarter scoring unavailable'
    : current <= 4 ? `${ordinals[current - 1]} quarter scoring`
    : current === 5 ? 'Overtime scoring' : `${current - 4}OT scoring`
  const completed = final ? visible.length : current === null ? 0
    : current - (period === 'Halftime' || /^End /i.test(period) ? 0 : 1)

  const margins: number[] = []
  let margin = 0
  const firstObserved = quarterNumber(released.marginStartPeriod ?? '')
  const historic = released.margin.length ? (firstObserved === null ? 0 : firstObserved - 1) : completed
  for (const split of visible.slice(0, Math.min(completed, historic))) {
    if (split.away === null || split.home === null) break
    margin += split.home - split.away
    margins.push(margin)
  }
  for (const observation of released.margin) {
    if (margins.at(-1) !== observation.value) margins.push(observation.value)
  }
  return { selected, label, visible, margins }
}
