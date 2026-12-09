import { memo, useId, type CSSProperties, type SVGProps } from "react";
import { BroadcastScorebar, type BroadcastProps } from "./sports-broadcast";
import styles from "./sports-football.module.css";

const fieldWidth = 1200;
const fieldHeight = 1600 / 3;
const midfield = fieldWidth / 2;
const center = fieldHeight / 2;
const numberedYards = [10, 20, 30, 40, 50, 60, 70, 80, 90];

function fieldX(yard: number) {
  return 100 + Math.min(100, Math.max(0, yard)) * 10;
}

function jerseyNumber(yard: number) {
  return Math.min(yard, 100 - yard);
}

function grassBlades(offset: number) {
  let path = "";
  for (let blade = 0; blade < 180; blade += 1) {
    const x = (blade * 67 + Math.floor(blade / 16) * 13 + offset) % 97;
    const y = (blade * 37 + Math.floor(blade / 8) * 7 + offset) % 71;
    const width = 1 + blade % 3;
    const height = 1 + blade % 2;
    path += `M${x} ${y}l${width} -${height}`;
  }
  return path;
}

const blades = [grassBlades(0), grassBlades(13)];

const YardMarks = memo(function YardMarks({ college }: { college: boolean }) {
  const hashOffset = college ? 200 / 3 : 185 / 6;
  const minorMarks = Array.from({ length: 99 }, (_, index) => index + 1).filter((yard) => yard % 5 > 0);
  const stripeMarks = Array.from({ length: 19 }, (_, index) => (index + 1) * 5);
  return (
    <g aria-hidden="true" className={styles.paint}>
      <path d={stripeMarks.map((yard) => `M${fieldX(yard)} 0V${fieldHeight}`).join("")} strokeWidth="2.3" />
      <path
        d={minorMarks.flatMap((yard) => {
          const x = fieldX(yard);
          return [10, center - hashOffset - 5, center + hashOffset - 5, fieldHeight - 20].map((y) => `M${x} ${y}v10`);
        }).join("")}
        strokeWidth="1.8"
      />
      <path d={`M100 0v${fieldHeight}M1100 0v${fieldHeight}`} strokeWidth="4" />
      {numberedYards.map((yard) => {
        const x = fieldX(yard);
        const downhill = yard < 50 ? -1 : 1;
        return (
          <g key={yard}>
            {[77, fieldHeight - 77].map((y, index) => (
              <g key={y} transform={`translate(${x} ${y}) rotate(${index === 0 ? 180 : 0})`}>
                <text x="-15" y="0" textAnchor="middle" dominantBaseline="central">{Math.floor(jerseyNumber(yard) / 10)}</text>
                <text x="15" y="0" textAnchor="middle" dominantBaseline="central">0</text>
                {yard !== 50 && (
                  <path transform={`translate(${(index === 0 ? -downhill : downhill) * 43} 0) scale(${index === 0 ? -downhill : downhill} 1)`} d="M-3 -5L5 0-3 5Z" />
                )}
              </g>
            ))}
          </g>
        );
      })}
    </g>
  );
});

type Team = BroadcastProps["game"]["home"];

function EndZone({ team, left }: { team: Team; left?: boolean }) {
  const edge = left ? 0 : 1100;
  return (
    <g aria-hidden="true">
      <rect x={edge} width="100" height={fieldHeight} fill={left || team.id !== "nfl-cle" ? team.primary : team.secondary} />
      <rect x={edge + 6} y="6" width="88" height={fieldHeight - 12} fill="none" stroke={team.secondary} strokeWidth="4" opacity=".82" />
      <path d={`M${edge + (left ? 12 : 88)} 8V${fieldHeight - 8}`} stroke={team.accent} strokeWidth="2.5" opacity=".74" />
      <g transform={`translate(${edge + 50} ${center}) rotate(${left ? -90 : 90})`}>
        <text textAnchor="middle" dominantBaseline="central" x="0" y="0" className={styles.endZoneName} fill={!left && team.id === "nfl-cle" ? "#fff" : team.text}>
          {team.name.toUpperCase()}
        </text>
      </g>
    </g>
  );
}

type FootballActionProps = Pick<BroadcastProps["snapshot"], "footballEvent" | "driveHistory" | "playElapsedMs" | "redZone" | "goalToGo" | "possession"> & {
  footballPlay: { yard: number; firstDown: number; side: 0 | 1 };
  period: string | null;
  direction?: 1 | -1;
};

export function FootballAction({ footballPlay, footballEvent, driveHistory, playElapsedMs, redZone, goalToGo, period, possession, direction = footballPlay.side === 0 ? 1 : -1 }: FootballActionProps) {
  const x = fieldX(footballPlay.yard);
  const firstDown = fieldX(footballPlay.firstDown);
  const goalX = direction === 1 ? 1100 : 100;
  const prior = driveHistory.at(-2);
  const activeEvent = period !== "Final" && footballEvent !== "drive" && playElapsedMs < 4700;
  const appear = Math.max(0, Math.min(1, playElapsedMs / 1300));
  const pulse = Math.pow(1 - appear, 0.72);
  const color = possession.accent;
  const path = driveHistory.map((yard, i) => `${i === 0 ? "M" : "L"}${fieldX(yard)} ${center}`).join(" ");
  const eventLabel = footballEvent === "touchdown" ? "Touchdown" : footballEvent === "field-goal" ? "Field goal" : "Turnover";

  return (
    <g aria-hidden="true" data-football-yard={footballPlay.yard} data-first-down-yard={footballPlay.firstDown} data-possession-direction={direction === 1 ? "right" : "left"}>
      {redZone && (
        <g className={styles.redZone}>
          <rect x={direction === 1 ? fieldX(80) : fieldX(0)} width="200" height={fieldHeight} />
          <path d={`M${fieldX(direction === 1 ? 80 : 20)} 0V${fieldHeight}`} />
        </g>
      )}
      {driveHistory.length > 1 && <path className={styles.drive} d={path} />}
      {prior !== undefined && (
        <path
          className={styles.driveRecent}
          key={`${prior}-${footballPlay.yard}-${footballPlay.side}`}
          d={`M${fieldX(prior)} ${center}H${x}`}
          pathLength="1"
        />
      )}
      <g className={styles.lineToGain} data-football-line="first-down" style={{ "--field-x": `${firstDown}px` } as CSSProperties}>
        {footballPlay.yard !== footballPlay.firstDown && <path d={`M0 0V${fieldHeight}`} strokeDasharray={goalToGo ? "11 7" : undefined} />}
      </g>
      <g className={styles.scrimmage} data-football-line="scrimmage" style={{ "--field-x": `${x}px` } as CSSProperties}>
        <path d={`M0 0V${fieldHeight}`} />
      </g>
      <g className={styles.ballAnchor} data-football-marker="ball" style={{ "--field-x": `${x}px` } as CSSProperties}>
        <g transform={`translate(0 ${center})`}>
          <path d="M30 -8H52v-7L71 0 52 15V8H30z" transform={`scale(${direction} 1)`} className={styles.direction} />
          <circle r="20" fill="#0d151d" fillOpacity=".84" stroke={color} strokeWidth="3" />
          <ellipse rx="12" ry="7" fill="#9a5838" stroke="#f9e9ce" strokeWidth="1.5" transform="rotate(-22)" />
          <path d="M-4 0h8m-6-2v4m2-4v4m2-4v4" stroke="#fff0d7" fill="none" strokeWidth="1.1" transform="rotate(-22)" />
        </g>
      </g>
      {activeEvent && (
        <g className={styles.event} data-football-event={footballEvent} opacity={Math.min(1, (4700 - playElapsedMs) / 450)}>
          {footballEvent === "touchdown" && (
            <>
              <rect x={direction === 1 ? 1100 : 0} y="0" width="100" height={fieldHeight} fill={color} opacity={pulse * 0.6} />
              <circle cx={goalX} cy={center} r={32 + appear * 235} fill="none" stroke={color} strokeWidth="9" opacity={pulse} />
            </>
          )}
          {footballEvent === "field-goal" && (
            <path
              d={`M${x} ${center}Q${(x + goalX) / 2} ${center - 105} ${goalX + direction * 33} ${center - 20}`}
              stroke="#ffe48a"
              fill="none"
              strokeWidth="4"
              strokeDasharray={`${appear} 1`}
              pathLength="1"
              opacity=".95"
            />
          )}
          {footballEvent === "turnover" && (
            <circle cx={x} cy={center} r={22 + appear * 115} fill="none" stroke="#ffb66d" strokeWidth="7" opacity={pulse} />
          )}
          <rect x={midfield - 127} y="17" width="254" height="37" rx="5" fill="#101611" fillOpacity=".94" stroke={color} strokeWidth="2" />
          <text x={midfield} y="36" textAnchor="middle" dominantBaseline="central" className={styles.eventLabel}>
            {eventLabel.toUpperCase()}
          </text>
        </g>
      )}
    </g>
  );
}

export function FootballField({ game, children, ...svg }: SVGProps<SVGSVGElement> & { game: BroadcastProps["game"] }) {
  const id = useId();
  const college = game.league === "NCAA Football";
  return (
    <svg viewBox={`-8 -8 ${fieldWidth + 16} ${fieldHeight + 16}`} className={styles.field} {...svg}>
      <defs>
        <pattern id={`${id}-turf`} width="97" height="71" patternUnits="userSpaceOnUse" viewBox="0 0 97 71">
          <path d={blades[0]} stroke="#b4d5a2" strokeWidth=".9" opacity=".27" />
          <path d={blades[1]} stroke="#141f16" strokeWidth="1.2" opacity=".36" />
        </pattern>
        <radialGradient id={`${id}-light`} cx=".5" cy=".46" r=".72">
          <stop offset="0" stopColor="#dcf1b8" stopOpacity=".1" />
          <stop offset="1" stopColor="#07150b" stopOpacity=".28" />
        </radialGradient>
      </defs>
      <rect x="-8" y="-8" width={fieldWidth + 16} height={fieldHeight + 16} fill="#112817" />
      <rect width={fieldWidth} height={fieldHeight} fill="#3e6937" />
      {Array.from({ length: 10 }, (_, index) => (
        <rect key={index} x={100 + index * 100} width="100" height={fieldHeight} fill={index % 2 === 0 ? "#315f25" : "#40782c"} />
      ))}
      <EndZone team={game.away} left />
      <EndZone team={game.home} />
      <rect width={fieldWidth} height={fieldHeight} fill={`url(#${id}-turf)`} />
      <rect width={fieldWidth} height={fieldHeight} fill={`url(#${id}-light)`} />
      <image href={game.home.alternateLogo ?? game.home.logo} x={midfield - 77} y={center - 77} width="154" height="154" opacity=".79" />
      <YardMarks college={college} />
      <rect width={fieldWidth} height={fieldHeight} fill="none" stroke="#f2f0d9" strokeWidth="3" />
      {children}
    </svg>
  );
}

export function SportsFootball(props: BroadcastProps) {
  const { game, snapshot, presentation } = props;
  const finished = snapshot.period === "Final";
  return (
    <section className={styles.broadcast} aria-label={`${game.away.fullName} at ${game.home.fullName} football`} data-presentation={presentation}>
      <figure className={styles.surface}>
        <FootballField game={game} role="img" aria-label={finished ? "Football field at the end of the game" : `Football field. ${snapshot.possession.city} possession at ${snapshot.fieldPosition}. ${snapshot.play}`}>
          {!finished && <FootballAction {...snapshot} />}
        </FootballField>
      </figure>
      <BroadcastScorebar {...props} />
    </section>
  );
}
