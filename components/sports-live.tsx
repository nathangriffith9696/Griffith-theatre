"use client"

import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from "react"
import { nbaScoreSourceLabel, nbaScoreUpdateTime, type ConfirmedShot, type NbaBox, type NbaTeamBox, type ReleasedGame, type ShotFilter, type SportsGameUpdate, type SportsSource } from "../lib/live-sports"
import type { SportView } from "../lib/theatre"
import { TeamLogo } from "./sports-broadcast"
import { NbaTableScoring } from "./nba-table-scoring"
import { BasketballCourt } from "./sports-basketball"
import { FootballAction, FootballField } from "./sports-football"
import styles from "./sports-live.module.css"

export function sportsSourceName(source: SportsSource) {
  return source === "replay" ? "Developer Replay" : source === "live" ? "Live data" : "Simulated data"
}

function FeedLabel({ source, released }: { source: SportsSource; released: ReleasedGame }) {
  const { scoreUpdatedAt, stale, update } = released
  const time = nbaScoreUpdateTime(scoreUpdatedAt)
  return <p className={styles.feed} data-stale={stale}>
    {update?.scoreSource ? nbaScoreSourceLabel(update.scoreSource) : sportsSourceName(source)}
    {time && <span>Updated {time}</span>}{stale && <span>Stale</span>}
  </p>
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

function GameClock({ update, source }: { update: SportsGameUpdate; source: SportsSource }) {
  const showClock = source !== "live" || update.game.league !== "NBA"
  return (
    <div className={styles.clock} aria-label="Game status">
      <span>{update.status === "final" ? "Final" : update.status === "upcoming" ? "Upcoming" : update.period ?? "In progress"}</span>
      {showClock && update.status === "active" && update.clock && <strong data-game-clock="">{update.clock}</strong>}
    </div>
  )
}

function LiveScoreboard({ update, source }: { update: SportsGameUpdate; source: SportsSource }) {
  return (
    <div className={styles.scoreboard} aria-label="Selected matchup">
      <TeamScore update={update} side="away" />
      <GameClock update={update} source={source} />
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

const shotSides = ["away", "home"] as const
const missing = "–"

function madeAttempted(made: number | null, attempted: number | null) {
  return made === null && attempted === null ? missing : `${made ?? missing}/${attempted ?? missing}`
}

function PlayerLeaders({ team, box }: { team: SportsGameUpdate["game"]["home"]; box: NbaTeamBox }) {
  const leaders = [...box.players].sort((a, b) => (b.points ?? -1) - (a.points ?? -1)).slice(0, 3)
  return (
    <div className={styles.playerGroup} style={{ "--nba-team": team.accent } as CSSProperties}>
      <h3><TeamLogo team={team} alternate />{team.fullName}</h3>
      <table className={styles.playerTable} aria-label={`${team.fullName} scoring leaders`}>
        <thead><tr>
          <th scope="col">Player</th>
          <th scope="col"><abbr title="Points">PTS</abbr></th>
          <th scope="col"><abbr title="Rebounds">REB</abbr></th>
          <th scope="col"><abbr title="Assists">AST</abbr></th>
          <th scope="col"><abbr title="Field goals made and attempted">FGM/A</abbr></th>
        </tr></thead>
        <tbody>
          {leaders.map(player => <tr key={player.id} data-nba-player-id={player.id}>
            <th scope="row">{player.name}</th>
            <td data-player-stat="points">{player.points ?? missing}</td>
            <td data-player-stat="rebounds">{player.rebounds ?? missing}</td>
            <td data-player-stat="assists">{player.assists ?? missing}</td>
            <td data-player-stat="field-goals">{madeAttempted(player.fieldGoalsMade, player.fieldGoalsAttempted)}</td>
          </tr>)}
          {!leaders.length && <tr><td colSpan={5}>Player statistics unavailable</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

function NbaTeamTotals({ game, box }: { game: SportsGameUpdate["game"]; box: NbaBox }) {
  return (
    <table className={styles.totalsTable} aria-label="Team totals">
      <thead><tr><th scope="col">Team totals</th>
        {shotSides.map(side => <th key={side} scope="col">{game[side].code}</th>)}
      </tr></thead>
      <tbody>
        <tr data-team-stat="threes">
          <th scope="row">Three-pointers</th>
          {shotSides.map(side => <td key={side}>{madeAttempted(box[side].threesMade, box[side].threesAttempted)}</td>)}
        </tr>
        <tr data-team-stat="rebounds">
          <th scope="row">Rebounds</th>
          {shotSides.map(side => <td key={side}>{box[side].rebounds ?? missing}</td>)}
        </tr>
        <tr data-team-stat="turnovers">
          <th scope="row">Turnovers</th>
          {shotSides.map(side => <td key={side}>{box[side].turnovers ?? missing}</td>)}
        </tr>
      </tbody>
    </table>
  )
}

function NbaPlayers({ game, box }: { game: SportsGameUpdate["game"]; box: NbaBox }) {
  return (
    <div className={styles.nbaStats} aria-label="NBA player and team performance">
      {shotSides.map(side => <PlayerLeaders key={side} team={game[side]} box={box[side]} />)}
      <NbaTeamTotals game={game} box={box} />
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
        <strong>{football ? `${down} · ${position}` : "Waiting for field position"}</strong>
        {update.play && <span>{update.play}</span>}
      </figcaption>
    </figure>
  )
}

function shotDescription(shot: ConfirmedShot, game: SportsGameUpdate["game"]) {
  const shooter = shot.playerName ?? game[shot.side].code
  return `${shooter} · ${shot.made ? "Made" : "Missed"} ${shot.points}-pointer`
}

function Shot({ shot, recent, game }: { shot: ConfirmedShot; recent: boolean; game: SportsGameUpdate["game"] }) {
  const x = shot.x * .94
  const y = shot.y * .5
  const miss = `M${x - .75} ${y - .75}l1.5 1.5m0 -1.5-1.5 1.5`
  return (
    <g
      data-shot-id={shot.id}
      data-shot-player-id={shot.playerId}
      data-shot-made={shot.made}
      data-shot-points={shot.points}
      data-shot-side={shot.side}
      data-shot-recent={recent}
      data-shot-x={shot.x}
      data-shot-y={shot.y}
      className={styles.shot}
      style={{ "--shot-color": game[shot.side].accent } as CSSProperties}
    >
      <title>{shotDescription(shot, game)}</title>
      {shot.made ? <circle cx={x} cy={y} r=".82" /> : <>
        <path className={styles.missedOutline} d={miss} />
        <path className={styles.missedMark} d={miss} />
      </>}
      {recent && <circle cx={x} cy={y} r="1.7" className={styles.lastShot} />}
    </g>
  )
}

function LiveBasketball({ update, released, now, filter }: {
  update: SportsGameUpdate; released: ReleasedGame; now: number; filter: ShotFilter
}) {
  const { game, nbaBox } = update
  const shots = useMemo(() => Array.from(new Map((update.shots ?? [])
    .filter(shot => (shot.points === 2 || shot.points === 3) && Number.isFinite(shot.x) && Number.isFinite(shot.y)
      && shot.x >= 0 && shot.x <= 100 && shot.y >= 0 && shot.y <= 100)
    .map(shot => [shot.id, shot])).values()), [update.shots])

  const observed = useRef(new Set(shots.map(shot => shot.id)))
  const hasShotFeed = useRef(update.shots !== undefined)
  const [highlight, setHighlight] = useState<{ id: string; until: number }>()
  const markNewest = useEffectEvent(() => {
    const latest = shots.at(-1)
    const mayHighlight = hasShotFeed.current && latest && !observed.current.has(latest.id)
    for (const shot of shots) observed.current.add(shot.id)
    hasShotFeed.current ||= update.shots !== undefined
    const until = released.releasedAt === null ? 0 : released.releasedAt + 3200
    if (mayHighlight && !update.correction && now < until) setHighlight({ id: latest.id, until })
  })
  useEffect(() => markNewest(), [shots])

  const filtered = filter === "all" ? shots : shots.filter(shot => filter === shot.side || (shot.playerId && filter === `player:${shot.playerId}`))
  const recent = !update.correction && highlight && now < highlight.until ? filtered.find(shot => shot.id === highlight.id) : undefined
  const playerName = nbaBox && [...nbaBox.away.players, ...nbaBox.home.players].find(player => filter === `player:${player.id}`)?.name
  const filterName = filter === "away" || filter === "home" ? game[filter].code
    : playerName ?? filtered[0]?.playerName ?? "Selected player"

  return (
    <div className={styles.hoops}>
      <figure className={styles.court} data-shot-filter={filter} data-shot-correction={!!update.correction}>
        <BasketballCourt game={game} role="img" aria-label="Basketball shot chart">
          {filtered.map(shot => <Shot key={shot.id} shot={shot} recent={shot.id === recent?.id} game={game} />)}
        </BasketballCourt>
        {!!recent && <p className={styles.highlight} data-shot-highlight="">{shotDescription(recent, game)}</p>}
        <figcaption className={styles.fieldCaption}>
          {shots.length ? <>
            {filtered.length ? <>
              <span>● Made · × Missed</span>
              {shotSides.map(side => (
                <span key={side} className={styles.shotKey} style={{ "--shot-color": game[side].accent } as CSSProperties}>{game[side].code}</span>
              ))}
              {filter !== "all" && <strong>{filterName}</strong>}
            </> : <strong>No shot locations for {filterName}</strong>}
          </> : <strong>Shot coordinates unavailable</strong>}
        </figcaption>
      </figure>
      <div className={styles.hoopsData}>
        <Margin released={released} />
        {!shots.length && (nbaBox ? <NbaTeamTotals game={game} box={nbaBox} />
          : (!!update.stats?.length || !!update.leaders?.length) && <Stats update={update} />)}
      </div>
    </div>
  )
}

export function SportsLiveView({ released, view, source, now, shotFilter = "all", table = false }: {
  released: ReleasedGame; view: SportView; source: SportsSource; now: number; shotFilter?: ShotFilter; table?: boolean
}) {
  const { game, update, stale } = released
  if (!update) return (
    <section className={styles.sync} aria-label="Syncing to broadcast">
      <FeedLabel source={source} released={released} />
      <div className={styles.syncTeams}>
        <TeamLogo team={game.away} alternate /><span>at</span><TeamLogo team={game.home} alternate />
      </div>
      <h2>Syncing to broadcast</h2>
    </section>
  )

  if (table && view === "visual" && source === "live" && game.league === "NBA" &&
      update.status === "active" && (stale || !update.shots?.length)) {
    return <NbaTableScoring update={update} released={released} />
  }
  const final = update.status === "final"
  const wide = view === "visual" && !final
  const nbaStats = game.league === "NBA" && view === "stats"
  const box = stale ? undefined : update.nbaBox
  return (
    <section className={styles.live} data-live-layout={wide ? "visual" : nbaStats && box ? "nba-stats" : view} data-live-postgame={final ? "" : undefined} aria-label={`${game.away.fullName} at ${game.home.fullName}`}>
      <header className={styles.header}><h2>{final ? "Game summary" : game.league}</h2><FeedLabel source={source} released={released} /></header>
      {wide && (game.sport === "football"
        ? <LiveFootball update={update} releasedAt={released.releasedAt} now={now} />
        : <LiveBasketball update={update} released={released} now={now} filter={shotFilter} />)}
      <LiveScoreboard update={update} source={source} />
      {nbaStats && !box && <p className={styles.unavailable}>Player statistics unavailable</p>}
      {(view === "stats" || final) && (nbaStats && box ? <NbaPlayers game={game} box={box} />
        : final && game.league === "NBA" && box ? <NbaTeamTotals game={game} box={box} />
        : (!nbaStats || !!update.stats?.length || !!update.leaders?.length) && <Stats update={update} />)}
      {final && game.sport === "basketball" && !nbaStats && <Margin released={released} />}
      {!wide && !(nbaStats && box) && update.play && <p className={styles.play}>{update.play}</p>}
    </section>
  )
}
