"use client"

import { useEffect, useRef, useState } from "react"
import { leagueGames, simulateLeagueGame, type Game } from "../lib/sports"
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

type LeagueSnapshot = ReturnType<typeof simulateLeagueGame>

function LeagueTeam({ team, score, possession }: { team: Game["away"]; score: number | null; possession: boolean }) {
  return (
    <div className={styles.team}>
      <TeamLogo team={team} className={styles.logo} />
      <span aria-hidden="true">{team.code}</span>
      <span className="sr-only">{team.fullName}{possession ? ", possession" : ""}</span>
      <strong>{score === null ? "–" : score}</strong>
      <span className={styles.possessionDot} data-has-possession={possession} aria-hidden="true" />
    </div>
  )
}

function LeagueMatchup({ game, snapshot }: { game: Game; snapshot: LeagueSnapshot }) {
  const { status, period, clock, tipTime, overtime, redZone } = snapshot
  const inPlay = status === "live"
  const upcoming = status === "upcoming"
  const possession = inPlay ? snapshot.possession.id : null
  const showRedZone = inPlay && game.sport === "football" && redZone

  return (
    <li className={styles.matchup} data-league-game={game.id} data-game-status={status} data-red-zone={showRedZone} data-overtime={overtime}>
      <div className={styles.teams}>
        <LeagueTeam team={game.away} score={upcoming ? null : snapshot.awayScore} possession={possession === game.away.id} />
        <LeagueTeam team={game.home} score={upcoming ? null : snapshot.homeScore} possession={possession === game.home.id} />
      </div>
      <div className={styles.gameInfo}>
        <span className={styles.period}>{inPlay ? (overtime && !period.includes("OT") ? `${period} · OT` : period) : upcoming ? "Upcoming" : overtime ? "Final / OT" : "Final"}</span>
        {inPlay && <strong className={styles.clock}>{clock}</strong>}
        {upcoming && <strong className={styles.tipTime}>{tipTime}</strong>}
        {showRedZone && <span className={styles.redZone}>Red zone</span>}
      </div>
    </li>
  )
}

export function SportsLeague({ game, elapsedMs, presentation }: BroadcastProps) {
  const { ref, pageSize } = usePageSize()
  const games = leagueGames(game.league)
  const others = games.filter(candidate => candidate.id !== game.id)
  const fixtures = others.length >= 5 ? others : [game, ...others]
  const pageCount = Math.max(1, Math.ceil(fixtures.length / pageSize))
  const page = Math.floor(Math.max(elapsedMs, 0) / pageInterval) % pageCount
  const first = Math.min(page * pageSize, Math.max(0, fixtures.length - pageSize))
  const shown = fixtures.slice(first, first + pageSize)

  return (
    <section ref={ref} className={styles.league} data-sports-league={game.league} data-presentation={presentation} aria-label={`${game.league} scoreboard`}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <span className={styles.leagueName}>{game.league}</span>
          <h2 aria-label="Around the League"><span>Around the</span><span>League</span></h2>
        </div>
        <div className={styles.ribbon}>Simulated data</div>
      </header>
      <ol className={styles.matchups} key={`${game.id}-${pageSize}-${page}`}>
        {shown.map((fixture, index) => (
          <LeagueMatchup key={fixture.id} game={fixture} snapshot={simulateLeagueGame(fixture, elapsedMs, first + index)} />
        ))}
      </ol>
      <footer className={styles.footer} data-focus-secondary aria-label={`Scoreboard page ${page + 1} of ${pageCount}`}>
        {pageCount > 1 && <>
          <span>Games {first + 1}–{first + shown.length} of {fixtures.length}</span>
          <span className={styles.pagination} aria-hidden="true">
            {Array.from({ length: pageCount }, (_, index) => <i key={index} data-active={page === index} />)}
          </span>
        </>}
      </footer>
    </section>
  )
}
