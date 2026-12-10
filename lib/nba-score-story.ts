import type { SportsGameUpdate } from './live-sports.ts'
import { nbaQuarterScoring } from './nba-quarter-scoring.ts'

type Score = { away: number; home: number }
type Anchor = { margin: number; origin: 'halftime' | 'tune-in' | 'correction' }
type ScoreObservation = Pick<SportsGameUpdate, 'status' | 'awayScore' | 'homeScore' | 'correction'>

function validPoints(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= 0
}

function totals(update: ScoreObservation): Score | null {
  if (!validPoints(update.awayScore) || !validPoints(update.homeScore)) return null
  return { away: update.awayScore, home: update.homeScore }
}

function halfTimeAnchor(update: SportsGameUpdate, current: Score): Anchor | null {
  const { selected, visible } = nbaQuarterScoring(update, { margin: [] })
  if (!selected || selected.number < 3) return null

  const [first, second] = visible
  if (!validPoints(first.away) || !validPoints(first.home) ||
      !validPoints(second.away) || !validPoints(second.home)) return null
  const atHalf = { away: first.away + second.away, home: first.home + second.home }
  if (atHalf.away > current.away || atHalf.home > current.home) return null

  // When all the relevant splits are reported, cross-check against the released game total.
  // A provider can revise a total and its quarter breakdown in different observations.
  for (const side of ['away', 'home'] as const) {
    const known = visible.slice(0, selected.number).map(split => split[side]).filter(validPoints)
    const sum = known.reduce((total, points) => total + points, 0)
    if (sum > current[side] || (known.length === selected.number && sum !== current[side])) return null
  }
  return { margin: atHalf.home - atHalf.away, origin: 'halftime' }
}

function observedRange(observations: readonly ScoreObservation[]) {
  let prior: Score | null = null
  let low = Infinity
  let high = -Infinity
  let origin: 'tune-in' | 'correction' = 'tune-in'
  for (const observation of observations) {
    if (observation.status !== 'active') continue
    const score = totals(observation)

    // A correction can make an earlier peak fictitious. Restart the live comparison
    // from the corrected totals. Explicit flags also cover upward-only corrections.
    if (observation.correction || (prior && score && (score.away < prior.away || score.home < prior.home))) {
      low = Infinity
      high = -Infinity
      prior = null
      origin = 'correction'
    }
    if (!score) continue
    const margin = score.home - score.away
    low = Math.min(low, margin)
    high = Math.max(high, margin)
    prior = score
  }
  return prior ? { low, high, origin } : null
}

const observedSince = (origin: 'tune-in' | 'correction') =>
  origin === 'correction' ? 'since the score correction' : 'since you tuned in'

/** Build one factual note from released scoring. Observations include the currently displayed score. */
export function nbaScoreStory(update: SportsGameUpdate, observations: readonly ScoreObservation[]): string | null {
  if (update.status !== 'active' || update.game.league !== 'NBA') return null
  const current = totals(update)
  if (!current) return null
  const margin = current.home - current.away
  const half = halfTimeAnchor(update, current)
  const observed = observedRange(observations)
  const anchors = half ? [half] : []
  if (observed && observed.low < 0) anchors.push({ margin: observed.low, origin: observed.origin })
  if (observed && observed.high > 0) anchors.push({ margin: observed.high, origin: observed.origin })
  const stories = anchors.flatMap(anchor => {
    const from = Math.abs(anchor.margin)
    const remaining = margin * Math.sign(anchor.margin)
    const change = from - remaining
    if (from === 0 || change < 3) return []
    const priority = remaining < 0 ? 3 : remaining === 0 ? 2 : 1
    return [{ anchor, from, remaining, change, priority }]
  })
  const story = stories.sort((a, b) => b.priority - a.priority || b.change - a.change)[0]

  const { away, home } = update.game
  const sameCity = away.city === home.city
  const names = { away: sameCity ? away.code : away.city || away.code, home: sameCity ? home.code : home.city || home.code }
  if (!story) {
    if (!observed || observed.high - observed.low < 3) return null
    const peak = observed.high >= -observed.low ? observed.high : observed.low
    const team = peak > 0 ? names.home : names.away
    return `${team}’s largest observed lead ${observedSince(observed.origin)} is ${Math.abs(peak)}.`
  }

  const leader = story.anchor.margin > 0 ? names.home : names.away
  const challenger = story.anchor.margin > 0 ? names.away : names.home
  const halftime = story.anchor.origin === 'halftime'
  const lead = halftime ? 'halftime lead' : 'lead'
  const since = story.anchor.origin === 'halftime' ? '' : ` ${observedSince(story.anchor.origin)}`
  if (story.remaining < 0) {
    return `${challenger} has turned a ${story.from}-point ${halftime ? 'halftime ' : ''}deficit into a ${-story.remaining}-point lead${since}.`
  }
  if (story.remaining === 0) {
    return `${challenger} has erased ${leader}’s ${story.from}-point ${lead} to tie the game${since}.`
  }
  return `${challenger} has cut ${leader}’s ${lead} from ${story.from} to ${story.remaining}${since}.`
}
