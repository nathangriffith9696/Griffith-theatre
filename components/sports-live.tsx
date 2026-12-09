"use client"

import { useEffect, useState } from "react"
import type { ConfirmedShot, ReleasedGame, SportsGameUpdate, SportsSource } from "../lib/live-sports"
import type { SportView } from "../lib/theatre"
import { TeamLogo } from "./sports-broadcast"
import { BasketballCourt } from "./sports-basketball"
import { FootballAction, FootballField } from "./sports-football"
import styles from "./sports-live.module.css"

export function sportsSourceName(source: SportsSource) {
  return source === "replay" ? "Developer Replay" : source === "live" ? "Live data" : "Simulated data"
}

function FeedLabel({ source, stale }: { source: SportsSource; stale: boolean }) {
  return <p className={styles.feed} data-stale={stale}>{sportsSourceName(source)}{stale && <span>Stale</span>}</p>
}

function TeamScore({ update, side }: { update: SportsGameUpdate; side: "away" | "home" }) {
  const { game, football } = update
  return (
    <div className={styles.team}>
      <TeamLogo team={game[side]} alternate />
      <abbr title={game[side].fullName}>{game[side].code}</abbr>
      <strong data-score-side={side}>{(side === "away" ? update.awayScore : update.homeScore) ?? "–"}</strong>
      {update.status === "active" && football?.possession === side && <span className={styles.ballLabel}>Ball</span>}
    </div>
  )
}

function GameClock({ update }: { update: SportsGameUpdate }) {
  return (
    <div className={styles.clock} aria-label="Game clock">
      <span>{update.status === "final" ? "Final" : update.status === "upcoming" ? "Upcoming" : update.period ?? "In progress"}</span>
      {update.status === "active" && update.clock && <strong>{update.clock}</strong>}
    </div>
  )
}

function LiveScoreboard({ update }: { update: SportsGameUpdate }) {
  return (
    <div className={styles.scoreboard} aria-label="Selected matchup">
      <TeamScore update={update} side="away" />
      <GameClock update={update} />
      <TeamScore update={update} side="home" />
    </div>
  )
}

function Stats({ update }: { update: SportsGameUpdate }) {
  const { stats, leaders } = update
  if (!stats?.length && !leaders?.length) {
    return <p className={styles.unavailable}>Matchup statistics unavailable</p>
  }
  return (
    <div className={styles.details}>
      {!!stats?.length && (
        <dl className={styles.stats} aria-label="Matchup statistics">
          {stats.slice(0, 8).map(({ label, away, home }, index) => (
            <div key={`${label}-${index}`}>
              <dt>{label}</dt><dd>{away}</dd><dd>{home}</dd>
            </div>
          ))}
        </dl>
      )}
      {!!leaders?.length && <section className={styles.leaders}>
        <h3>Player leaders</h3>
        <ul>{leaders.slice(0, 4).map((leader, index) => <li key={index}>{leader}</li>)}</ul>
      </section>}
    </div>
  )
}

function Margin({ released }: { released: ReleasedGame }) {
  const points = released.margin
  const first = points[0]
  const last = points.at(-1)
  if (!first || !last) return null

  const span = Math.max(1, last.at - first.at)
  const maxMargin = Math.max(3, ...points.map(point => Math.abs(point.value)))
  const plot = points.map(point => [
    5 + 190 * (point.at - first.at) / span,
    29 - 23 * point.value / maxMargin,
  ])
  const [markX, markY] = plot[plot.length - 1]
  const edge = last.value === 0 ? "Tied" : `${last.value > 0 ? released.game.home.code : released.game.away.code} +${Math.abs(last.value)}`

  return (
    <figure className={styles.margin} data-sports-margin="">
      <figcaption><span>Observed scoring margin</span><strong>{edge}</strong></figcaption>
      <svg role="img" aria-label={`Scoring margin since first observation. Latest: ${edge}`} viewBox="0 0 200 58" preserveAspectRatio="none">
        <line x1="5" x2="195" y1="29" y2="29" />
        <polyline points={plot.map(pair => pair.join(",")).join(" ")} />
        <circle cx={markX} cy={markY} r="2" />
      </svg>
    </figure>
  )
}

function LiveFootball({ update, releasedAt, now }: { update: SportsGameUpdate; releasedAt: number | null; now: number }) {
  const { game, football } = update
  const age = releasedAt === null ? Number.POSITIVE_INFINITY : Math.max(0, now - releasedAt)
  const direction = football?.direction
  const firstDown = football ? football.goalToGo ? football.direction === 1 ? 100 : 0
    : Math.max(0, Math.min(100, football.yard + football.direction * football.distance)) : 0
  const position = football && `${football.yard === 50 ? "Midfield" : `${football.yard < 50 ? game.away.code : game.home.code} ${Math.min(football.yard, 100 - football.yard)}`}`
  const down = football && `${["1st", "2nd", "3rd", "4th"][football.down - 1]} & ${football.goalToGo ? "Goal" : football.distance}`

  return (
    <figure className={styles.field} data-field-yard={football?.yard}>
      <FootballField game={game} role="img" aria-label={football ? `Football field at ${position}` : "Football field without live field position"}>
        {football && (
          <FootballAction
            footballPlay={{ yard: football.yard, firstDown, side: football.possession === "away" ? 0 : 1 }}
            footballEvent={update.correction ? "drive" : update.event ?? "drive"}
            playElapsedMs={age}
            goalToGo={football.goalToGo}
            redZone={direction === 1 ? football.yard >= 80 : football.yard <= 20}
            driveHistory={football.drive ?? []}
            period={update.period}
            possession={game[football.possession]}
            direction={direction}
          />
        )}
      </FootballField>
      <figcaption className={styles.fieldCaption}>
        <strong>{football ? `${down} · ${position}` : "Field position unavailable"}</strong>
        {update.play && <span>{update.play}</span>}
      </figcaption>
    </figure>
  )
}

function Shot({ shot, recent }: { shot: ConfirmedShot; recent: boolean }) {
  const x = shot.x * .94
  const y = shot.y * .5
  return (
    <g data-shot-id={shot.id} data-shot-made={shot.made} data-shot-side={shot.side} data-shot-recent={recent} className={styles.shot}>
      <title>{`${shot.side === "home" ? "Home" : "Away"} ${shot.made ? "made" : "missed"} ${shot.points}-point shot`}</title>
      {shot.made ? <circle cx={x} cy={y} r=".82" /> : <path d={`M${x - .75} ${y - .75}l1.5 1.5m0 -1.5-1.5 1.5`} />}
      {recent && <circle cx={x} cy={y} r="1.7" className={styles.lastShot} />}
    </g>
  )
}

function LiveBasketball({ update, released, now }: { update: SportsGameUpdate; released: ReleasedGame; now: number }) {
  const shots = Array.from(new Map((update.shots ?? [])
    .filter(shot => Number.isFinite(shot.x) && Number.isFinite(shot.y) && shot.x >= 0 && shot.x <= 100 && shot.y >= 0 && shot.y <= 100)
    .map(shot => [shot.id, shot])).values())
  const latestId = shots.at(-1)?.id
  const [highlight, setHighlight] = useState<string>()
  useEffect(() => {
    const timely = released.releasedAt !== null && now - released.releasedAt < 3200
    if (timely && !update.correction) setHighlight(latestId)
    const timeout = window.setTimeout(() => setHighlight(undefined), 3000)
    return () => window.clearTimeout(timeout)
    // A score update without a new shot leaves the current highlight unchanged.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestId])

  return (
    <div className={styles.hoops}>
      <figure className={styles.court}>
        <BasketballCourt game={update.game} role="img" aria-label="Basketball shot chart">
          {shots.map(shot => <Shot key={shot.id} shot={shot} recent={shot.id === highlight && !update.correction} />)}
        </BasketballCourt>
        <figcaption className={styles.fieldCaption}>
          {shots.length ? <span>● Made · × Missed</span> : <strong>Shot coordinates unavailable</strong>}
        </figcaption>
      </figure>
      <div className={styles.hoopsData}>
        <Margin released={released} />
        {!shots.length && (!!update.stats?.length || !!update.leaders?.length) && <Stats update={update} />}
      </div>
    </div>
  )
}

export function SportsLiveView({ released, view, source, now }: { released: ReleasedGame; view: SportView; source: SportsSource; now: number }) {
  const { game, update, stale } = released
  if (!update) return (
    <section className={styles.sync} aria-label="Syncing to broadcast">
      <FeedLabel source={source} stale={stale} />
      <div className={styles.syncTeams}>
        <TeamLogo team={game.away} alternate /><span>at</span><TeamLogo team={game.home} alternate />
      </div>
      <h2>Syncing to broadcast</h2>
    </section>
  )

  const final = update.status === "final"
  const wide = view === "visual" && !final
  return (
    <section className={styles.live} data-live-layout={wide ? "visual" : view} data-live-postgame={final ? "" : undefined} aria-label={`${game.away.fullName} at ${game.home.fullName}`}>
      <header className={styles.header}><h2>{final ? "Game summary" : game.league}</h2><FeedLabel source={source} stale={stale} /></header>
      {wide && (game.sport === "football"
        ? <LiveFootball update={update} releasedAt={released.releasedAt} now={now} />
        : <LiveBasketball update={update} released={released} now={now} />)}
      <LiveScoreboard update={update} />
      {(view === "stats" || final) && <Stats update={update} />}
      {final && game.sport === "basketball" && <Margin released={released} />}
      {!wide && update.play && <p className={styles.play}>{update.play}</p>}
    </section>
  )
}
