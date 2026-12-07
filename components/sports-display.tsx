import type { CSSProperties } from "react";
import type { Screen, TheatreState } from "../lib/theatre";
import { getGame, simulateGame, type Game } from "../lib/sports";
import styles from "./sports.module.css";

type Snapshot = ReturnType<typeof simulateGame>;

function FootballField({ snapshot }: { snapshot: Snapshot }) {
  const { footballPlay, possession } = snapshot;
  const fromLeft = (yard: number) => `${(10 + yard) / 1.2}%`;
  return (
    <figure className={styles.diagram}>
      <div className={styles.field} role="img" aria-label={`${possession.city} possession. Ball at the ${footballPlay.yard > 50 ? 100 - footballPlay.yard : footballPlay.yard} yard line. ${snapshot.play}.`}>
        <div className={styles.endZone} />
        <div className={styles.endZone} />
        <div className={styles.yardage} aria-hidden="true">
          {[10, 20, 30, 40, 50, 40, 30, 20, 10].map((yard, index) => <span key={index}>{yard}</span>)}
        </div>
        <div aria-hidden="true" className={styles.scrimmage} style={{ left: fromLeft(footballPlay.yard) }} />
        <div aria-hidden="true" className={styles.firstDown} style={{ left: fromLeft(footballPlay.firstDown) }} />
        <div aria-hidden="true" className={styles.marker} style={{ left: fromLeft(footballPlay.yard), background: possession.color }}>
          {footballPlay.side === 0 ? "›" : "‹"}
        </div>
      </div>
      <figcaption className={styles.legend}>
        <span className={styles.blueKey}>Line of scrimmage</span>
        <span className={styles.goldKey}>First down</span>
      </figcaption>
    </figure>
  );
}

function BasketballCourt({ snapshot }: { snapshot: Snapshot }) {
  const { basketballPlay: play, possession } = snapshot;
  return (
    <figure className={styles.diagram}>
      <div className={styles.court} role="img" aria-label={`${possession.city} possession. ${snapshot.play}.`}>
        <div className={styles.centerCircle} />
        <div className={styles.threePoint} />
        <div className={styles.threePoint} />
        <div className={styles.paint} />
        <div className={styles.paint} />
        <div className={styles.hoop} />
        <div className={styles.hoop} />
        <div aria-hidden="true" className={styles.ball} style={{ left: `${play.x}%`, top: `${play.y}%` }} />
      </div>
    </figure>
  );
}

function Scoreboard({ game, snapshot }: { game: Game; snapshot: Snapshot }) {
  return <div className={styles.scoreboard}>
    <div className={styles.team} style={{ "--team-color": game.away.color } as CSSProperties}>
      <span>{game.away.code}</span><strong>{snapshot.awayScore}</strong><small>{game.away.city} {game.away.name}</small>
    </div>
    <div aria-label={`${snapshot.period} ${snapshot.clock}`} className={styles.period}><span>{snapshot.period}</span><strong>{snapshot.clock}</strong></div>
    <div className={styles.team} style={{ "--team-color": game.home.color } as CSSProperties}>
      <span>{game.home.code}</span><strong>{snapshot.homeScore}</strong><small>{game.home.city} {game.home.name}</small>
    </div>
  </div>;
}

export function SportsDisplay({ state, screen, now }: { state: TheatreState; screen: Screen; now: number }) {
  const { follow, gameId, assignments, startedAt } = state.sports;
  const assignment = assignments[screen];
  const game = getGame(follow ? gameId : assignment.gameId);
  const { broadcastDelay, presentation } = state.settings;
  if (!game) return (
    <section className={`${styles.display} ${styles.empty}`}>
      <div className={styles.topline}><span>Game Day</span><span>Simulated data</span></div>
      <h2>Choose a matchup</h2>
      <p>Select a football or basketball game from the iPhone remote.</p>
    </section>
  );
  const elapsedMs = now - startedAt - broadcastDelay * 1000;
  const snapshot = simulateGame(game, elapsedMs);
  const view = presentation === "subtle" ? "score" : assignment.view;
  const finished = snapshot.period === "Final";
  return (
    <section className={styles.display} data-view={view}>
      <div className={styles.topline}><span>{game.league}</span><span>Simulated data</span></div>
      <Scoreboard game={game} snapshot={snapshot} />
      {view === "visual" && (game.sport === "football" ? <FootballField snapshot={snapshot} /> : <BasketballCourt snapshot={snapshot} />)}
      {view === "stats" && (
        <dl className={styles.stats}>
          <div><dt>Possession</dt><dd>{finished ? "Game over" : snapshot.possession.city}</dd></div>
          <div><dt>Scoring margin</dt><dd>{Math.abs(snapshot.awayScore - snapshot.homeScore)} pts</dd></div>
          <div><dt>{game.sport === "football" ? "Down & distance" : "Game progress"}</dt><dd>{game.sport === "football" ? `D${snapshot.footballPlay.down} · ${Math.abs(snapshot.footballPlay.firstDown - snapshot.footballPlay.yard)} yd` : `${Math.round(snapshot.progress * 100)}%`}</dd></div>
        </dl>
      )}
      <div className={styles.footer}>
        <div><span>{finished ? "Regulation complete" : `${snapshot.possession.code} possession`}</span><p>{elapsedMs < 0 ? `Broadcast delay · ${Math.ceil(-elapsedMs / 1000)}s` : finished ? "Final score" : snapshot.play}</p></div>
        <progress max={1} value={snapshot.progress} aria-label="Game progress" />
      </div>
    </section>
  );
}
