import { simulateTeamStats, type StatComparison } from "../lib/sports-stats";
import { footballDown, TeamLogo, type BroadcastProps } from "./sports-broadcast";
import styles from "./sports-stats.module.css";

type Team = BroadcastProps["game"]["home"];

function TeamScore({ team, score, side, possession }: {
  team: Team;
  score: number;
  side: "away" | "home";
  possession: boolean;
}) {
  return (
    <div className={styles.team} data-team-side={side}>
      <div className={styles.logo} aria-hidden="true">
        <TeamLogo team={team} alternate />
      </div>
      <abbr className={styles.code} title={team.fullName}>{team.code}</abbr>
      <div className={styles.scoreLine}>
        <strong className={styles.score}>{score}</strong>
        {possession && <span className={styles.possession} aria-label={`${team.fullName} possession`}>Ball</span>}
      </div>
    </div>
  );
}

function ComparisonRow({ stat }: { stat: StatComparison }) {
  const [away, home] = stat.values;
  const total = away.value + home.value;
  const share = total === 0 ? 50 : 100 * away.value / total;

  return (
    <div className={styles.row} data-stat={stat.id}>
      <strong className={styles.value}>{away.text}</strong>
      <div className={styles.measure}>
        <h2>{stat.label}</h2>
        <div className={styles.bar} aria-hidden="true">
          <span style={{ width: `${share}%` }} />
        </div>
      </div>
      <strong className={styles.value}>{home.text}</strong>
    </div>
  );
}

export function SportsStats({ game, snapshot, theme, presentation }: BroadcastProps) {
  const { comparisons, leaders } = simulateTeamStats(game, snapshot);
  const final = snapshot.period === "Final";
  const football = game.sport === "football";
  const homePossession = !final && snapshot.possession.id === game.home.id;
  const awayPossession = !final && snapshot.possession.id === game.away.id;
  const touchdown = !final && snapshot.footballEvent === "touchdown";

  return (
    <section
      aria-label="Game statistics"
      className={styles.stats}
      data-sports-stats=""
      data-favorite-side={theme.team?.id === game.away.id ? "away" : "home"}
      data-stats-presentation={presentation}
    >
      <header className={styles.header}>
        <div>
          <p>{game.league}</p>
          <h1>Game stats</h1>
        </div>
        <span className={styles.feed}>Simulated data</span>
      </header>

      <div className={styles.hero} aria-label={`${game.away.fullName} at ${game.home.fullName}`}>
        <div className={styles.matchup}>
          <TeamScore team={game.away} score={snapshot.awayScore} side="away" possession={awayPossession} />
          <span className={styles.versus} aria-hidden="true">VS</span>
          <TeamScore team={game.home} score={snapshot.homeScore} side="home" possession={homePossession} />
        </div>
        <p className={styles.clock}>
          <span>{snapshot.period}</span>
          {!final && <strong>{snapshot.clock}</strong>}
        </p>
      </div>

      <div className={styles.comparisons} aria-label="Away and home team comparison">
        {comparisons.map((stat) => <ComparisonRow key={stat.id} stat={stat} />)}
      </div>

      {football && (
        <footer className={styles.footer}>
          <div>
            <p>Down &amp; distance</p>
            <strong>{touchdown ? "Touchdown" : footballDown(snapshot)}</strong>
          </div>
          <div>
            <p>Field position</p>
            <strong>{touchdown ? "End zone" : snapshot.fieldPosition}</strong>
          </div>
        </footer>
      )}

      {leaders && (
        <footer className={`${styles.footer} ${styles.leaders}`}>
          <p>Leading scorers</p>
          {leaders.map((leader, side) => (
            <div key={side}>
              <strong>{leader.name}</strong>
              <span>{leader.points} pts</span>
            </div>
          ))}
        </footer>
      )}
    </section>
  );
}
