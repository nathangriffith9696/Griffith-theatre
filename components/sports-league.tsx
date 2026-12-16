"use client"

import { useEffect, useRef, useState } from "react"
import { leagueGames, simulateLeagueGame, type Game } from "../lib/sports"
import { adjacentGameDate, easternGameDate, formatFinalGameDate, formatGameDay, formatGameTip, liveLeagueSchedule } from "../lib/sports-schedule"
import { nbaScoreSourceLabel, type NbaScoreSource, type ReleasedGame, type SportsFeed, type SportsSource } from "../lib/live-sports"
import type { League } from "../lib/sports-branding"
import type { Presentation } from "../lib/theatre"
import { TeamLogo, type BroadcastProps } from "./sports-broadcast"
import styles from "./sports-league.module.css"

const pageInterval = 14_000

function usePageSize() {
  const ref = useRef<HTMLElement>(null)
  const [pageSize, setPageSize] = useState(5)

  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(([entry]) => {
      const { height, width } = entry.contentRect
      setPageSize(height >= 1450 && width >= 675 ? 7 : height >= 1000 && width >= 480 ? 6 : 5)
    })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  return { ref, pageSize }
}

type LeagueRow = {
  game: Game
  status: "live" | "active" | "upcoming" | "final" | "syncing"
  awayScore: number | null
  homeScore: number | null
  period: string | null
  clock: string | null
  tipTime?: string | null
  finalDate?: string | null
  possession?: "away" | "home"
  overtime: boolean
  redZone: boolean
  stale?: boolean
}

function LeagueTeam({ team, score, possession, scoreSide }: {
  team: Game["away"]; score: number | null; possession: boolean; scoreSide: "away" | "home"
}) {
  return (
    <div className={styles.team}>
      <TeamLogo team={team} className={styles.logo} alternate />
      <span aria-hidden="true">{team.code}</span>
      <span className="sr-only">{team.fullName}{possession ? ", possession" : ""}</span>
      <strong data-score-side={scoreSide}>{score ?? "–"}</strong>
      <span className={styles.possessionDot} data-has-possession={possession} aria-hidden="true" />
    </div>
  )
}

function LeagueMatchup({ row }: { row: LeagueRow }) {
  const { game, status, period, clock, tipTime, finalDate, overtime, redZone, possession, stale } = row
  const inPlay = status === "live" || status === "active"
  const showRedZone = inPlay && redZone
  const running = period ?? "In progress"
  const statusLabel = inPlay ? overtime && !running.includes("OT") ? `${running} · OT` : running
    : status === "syncing" ? "Syncing to broadcast"
    : status === "upcoming" ? "Upcoming" : overtime ? "Final / OT" : "Final"
  const showScore = inPlay || status === "final"

  return (
    <li className={styles.matchup} data-league-game={game.id} data-game-status={status} data-red-zone={showRedZone} data-overtime={overtime} data-stale={stale}>
      <div className={styles.teams}>
        <LeagueTeam team={game.away} score={showScore ? row.awayScore : null} scoreSide="away" possession={inPlay && possession === "away"} />
        <LeagueTeam team={game.home} score={showScore ? row.homeScore : null} scoreSide="home" possession={inPlay && possession === "home"} />
      </div>
      <div className={styles.gameInfo}>
        <span className={styles.period}>{statusLabel}</span>
        {inPlay && clock && <strong className={styles.clock} data-game-clock="">{clock}</strong>}
        {status === "upcoming" && tipTime && <strong className={styles.tipTime}>{tipTime}</strong>}
        {status === "final" && finalDate && <strong className={styles.tipTime}>{finalDate}</strong>}
        {showRedZone && <span className={styles.redZone}>Red zone</span>}
        {stale && <span className={styles.stale}>Stale</span>}
      </div>
    </li>
  )
}

function LeagueBoard({ league, rows, elapsedMs, presentation, source, empty, scoreSource }: {
  league: League
  rows: LeagueRow[]
  elapsedMs: number
  presentation: Presentation
  source: SportsSource
  empty?: string
  scoreSource?: NbaScoreSource
}) {
  const { ref, pageSize } = usePageSize()
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const page = Math.floor(Math.max(elapsedMs, 0) / pageInterval) % pageCount
  const first = Math.min(page * pageSize, Math.max(0, rows.length - pageSize))
  const shown = rows.slice(first, first + pageSize)
  const sourceLabel = source === "simulation" ? "Simulated data" : source === "replay" ? "Developer Replay"
    : scoreSource ? nbaScoreSourceLabel(scoreSource) : "Live data"

  return (
    <section ref={ref} className={styles.league} data-sports-league={league} data-presentation={presentation} aria-label={`${league} scoreboard`}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <span className={styles.leagueName}>{league}</span>
          <h2 aria-label="Around the League"><span>Around the</span><span>League</span></h2>
        </div>
        <div className={styles.ribbon}>{sourceLabel}</div>
      </header>
      {!!shown.length ? (
        <ol className={styles.matchups} key={`${league}-${pageSize}-${page}`}>
          {shown.map(row => <LeagueMatchup key={row.game.id} row={row} />)}
        </ol>
      ) : <p className={styles.empty}>{empty}</p>}
      <footer className={styles.footer} data-focus-secondary aria-label={`Scoreboard page ${page + 1} of ${pageCount}`}>
        {pageCount > 1 && <>
          <span>Games {first + 1}–{first + shown.length} of {rows.length}</span>
          <span className={styles.pagination} aria-hidden="true">
            {Array.from({ length: pageCount }, (_, index) => <i key={index} data-active={page === index} />)}
          </span>
        </>}
      </footer>
    </section>
  )
}

export function SportsLeague({ game, elapsedMs, presentation, now }: BroadcastProps & { now: number }) {
  const others = leagueGames(game.league).filter(candidate => candidate.id !== game.id)
  const fixtures = others.length >= 5 ? others : [game, ...others]
  const today = easternGameDate(now)
  const day = formatGameDay(adjacentGameDate(today, 1))
  const finalDate = formatGameDay(today)
  const rows = fixtures.map((fixture, index) => {
    const snapshot = simulateLeagueGame(fixture, elapsedMs, index)
    const possession = snapshot.possession.id === fixture.away.id ? "away" : "home"
    const tipTime = snapshot.tipTime ? `${day}, ${snapshot.tipTime}` : null
    return { ...snapshot, game: fixture, possession, tipTime, finalDate } satisfies LeagueRow
  })
  return <LeagueBoard league={game.league} rows={rows} elapsedMs={elapsedMs} presentation={presentation} source="simulation" />
}

function releasedRow({ game, update, stale }: ReleasedGame, source: SportsSource): LeagueRow {
  const football = update?.football
  return {
    game,
    status: update?.status ?? "syncing",
    period: update?.period ?? null,
    awayScore: update?.awayScore ?? null,
    homeScore: update?.homeScore ?? null,
    clock: source === "live" && game.league === "NBA" ? null : update?.clock ?? null,
    tipTime: game.kickoffAt === undefined ? null : formatGameTip(game.kickoffAt),
    finalDate: update?.status === "final" ? formatFinalGameDate(game) : null,
    overtime: !!update?.period && /\bOT(?:[0-9]+)?\b|overtime/i.test(update.period),
    redZone: !!football && (football.direction === 1 ? football.yard >= 80 : football.yard <= 20),
    possession: football?.possession,
    stale: stale && update?.status === "active",
  }
}

export function LiveSportsLeague({ league, feed, watchedId, elapsedMs, presentation, source, now }: {
  league: League
  feed: SportsFeed
  watchedId: string | null
  elapsedMs: number
  presentation: Presentation
  source: SportsSource
  now: number
}) {
  const games = Object.values(feed.games).filter(game => game.game.league === league)
  const rowStatus = ({ game, update }: ReleasedGame) => {
    if (game.id === watchedId && update?.status !== "final") return 0
    return update?.status === "active" ? 1 : update?.status === "upcoming" ? 2 : 3
  }
  const visible = source === "live"
    ? liveLeagueSchedule(games, watchedId, now)
    : games.sort((left, right) => rowStatus(left) - rowStatus(right))
  const rows = visible.map(game => releasedRow(game, source))
  const status = feed.leagues[league]?.status
  const empty = status === "unavailable" ? `${league} feed unavailable`
    : status === "unconfigured" ? `${league} feed is not configured`
    : status === "loading" ? `Checking ${league} games…` : "No live games available"

  return <LeagueBoard league={league} rows={rows} elapsedMs={elapsedMs} presentation={presentation} source={source} empty={empty}
    scoreSource={feed.leagues[league]?.scoreSource} />
}
