import type { ReleasedGame } from './live-sports.ts'
import type { Game } from './sports.ts'

const easternDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
})
const easternTip = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
})
const calendarLabel = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric',
})

export function easternGameDate(time: number) {
  const parts = Object.fromEntries(easternDate.formatToParts(time).map(({ type, value }) => [type, value]))
  return parts.year + '-' + parts.month + '-' + parts.day
}

export function adjacentGameDate(day: string, offset: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function formatGameTip(time: number) {
  return easternTip.format(time)
}

export function formatGameDay(day: string | undefined) {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const date = new Date(day + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null
  return calendarLabel.format(date)
}

export function formatFinalGameDate({ kickoffAt, gameDate }: Pick<Game, 'kickoffAt' | 'gameDate'>) {
  return formatGameDay(kickoffAt === undefined ? gameDate : easternGameDate(kickoffAt))
}

export function liveLeagueSchedule(games: ReleasedGame[], watchedId: string | null, now: number) {
  const live: ReleasedGame[] = []
  const upcoming: ReleasedGame[] = []
  const recent: ReleasedGame[] = []
  const lastDay = adjacentGameDate(easternGameDate(now), 1)
  for (const game of games) {
    const status = game.update?.status
    if (status === 'active' || (!status && game.game.id === watchedId)) {
      live.push(game)
    } else if (status === 'upcoming') {
      const kickoff = game.game.kickoffAt
      if (!game.stale && kickoff !== undefined && kickoff >= now && easternGameDate(kickoff) <= lastDay) {
        upcoming.push(game)
      }
    } else if (status === 'final') {
      recent.push(game)
    }
  }

  live.sort((a, b) => Number(b.game.id === watchedId) - Number(a.game.id === watchedId))
  upcoming.sort((a, b) => (a.game.kickoffAt ?? 0) - (b.game.kickoffAt ?? 0))
  recent.sort((a, b) => (b.game.kickoffAt ?? b.receivedAt ?? 0) - (a.game.kickoffAt ?? a.receivedAt ?? 0))
  return [...live, ...upcoming, ...recent.slice(0, 10)]
}
