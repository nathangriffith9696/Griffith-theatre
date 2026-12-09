import { useId, type CSSProperties, type SVGProps } from "react";
import { BroadcastScorebar, type BroadcastProps } from "./sports-broadcast";
import type { TeamBrand } from "../lib/sports-branding";
import style from "./sports-basketball.module.css";

const COURT_LENGTH = 94;
const COURT_WIDTH = 50;
const LANE_LENGTH = 19;
const RIM_X = 5.25;
const CENTER_Y = COURT_WIDTH / 2;
const RIM_RADIUS = .75;
const RESTRICTED_RADIUS = 4;
const FREE_THROW_RADIUS = 6;

const woodTones = ["#d6a374", "#dcb085", "#c69463", "#e0b184", "#d1a075", "#cf996b", "#e4b98b", "#d9a879", "#ca996e", "#d7a878"];
const woodJoins = [4.3, 11.6, 2.2, 8.1, 5.4, 15.1, 3.7, 10.2, 7.6, 12.4];

function Hardwood({ id }: { id: string }) {
  return <>
    <pattern id={`${id}-wood`} width="18" height="5" patternUnits="userSpaceOnUse">
      {woodTones.map((tone, index) => <g key={tone} transform={`translate(0 ${index * .5})`}>
        <rect width="18" height=".5" fill={tone} />
        <path d={`M0 .14 Q${woodJoins[index]} -.03 18 .16 M3 .38 Q10 .26 16 .36`} fill="none" stroke="#784e34" strokeOpacity=".13" strokeWidth=".033" />
        <path d={`M0 0 H18 M${woodJoins[index]} 0 V.5`} fill="none" stroke="#603927" strokeOpacity=".68" strokeWidth=".035" />
      </g>)}
    </pattern>
    <radialGradient id={`${id}-finish`} cx="47%" cy="45%" r="73%">
      <stop stopColor="#ffedbc" stopOpacity=".32" />
      <stop offset=".67" stopColor="#ffe8be" stopOpacity=".06" />
      <stop offset="1" stopColor="#543221" stopOpacity=".27" />
    </radialGradient>
    <pattern id={`${id}-net`} width=".22" height=".22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <path d="M0 .11H.22 M.11 0V.22" stroke="#fff2dc" strokeWidth=".035" strokeOpacity=".8" />
    </pattern>
  </>;
}

function CourtEnd({ team, college, right, id }: { team: TeamBrand; college: boolean; right?: boolean; id: string }) {
  const laneWidth = college ? 12 : 16;
  const laneTop = CENTER_Y - laneWidth / 2;
  const corner = college ? 3.34375 : 3;
  const threeRadius = college ? 22 + 1.75 / 12 : 23.75;
  const cornerJoin = RIM_X + Math.sqrt(threeRadius ** 2 - (CENTER_Y - corner) ** 2);
  const arc = `M0 ${corner}H${cornerJoin}A${threeRadius} ${threeRadius} 0 0 1 ${cornerJoin} ${COURT_WIDTH - corner}H0`;
  const laneTicks = [7, 8, 11, 14, 17];
  const labelX = right ? COURT_LENGTH + 1.65 : -1.65;
  const direction = right ? 90 : -90;

  return <>
    <g transform={right ? `translate(${COURT_LENGTH} 0) scale(-1 1)` : undefined}>
      <rect x="-2.75" y="-2.75" width="2.75" height="55.5" fill={team.primary} />
      <path d="M-2.59 -2.4V52.4" stroke={team.accent} strokeWidth=".17" />
      <rect width={LANE_LENGTH} x="0" y={laneTop} height={laneWidth} fill={team.primary} fillOpacity=".86" />
      <rect width={LANE_LENGTH} x="0" y={laneTop} height={laneWidth} className={style.laneLines} />
      <path d={`M${LANE_LENGTH} ${CENTER_Y - FREE_THROW_RADIUS}a${FREE_THROW_RADIUS} ${FREE_THROW_RADIUS} 0 0 1 0 ${2 * FREE_THROW_RADIUS}`} className={style.lines} />
      <path d={`M${LANE_LENGTH} ${CENTER_Y - FREE_THROW_RADIUS}a${FREE_THROW_RADIUS} ${FREE_THROW_RADIUS} 0 0 0 0 ${2 * FREE_THROW_RADIUS}`} strokeDasharray=".52 .44" className={style.laneLines} />
      <path d={`M4 ${CENTER_Y - RESTRICTED_RADIUS}H${RIM_X}a${RESTRICTED_RADIUS} ${RESTRICTED_RADIUS} 0 0 1 0 ${2 * RESTRICTED_RADIUS}H4`} className={style.laneLines} />
      <path d={arc} className={style.lines} />
      {laneTicks.map((mark) => (
        <path key={mark} d={`M${mark} ${laneTop}v-.58 M${mark} ${laneTop + laneWidth}v.58`} className={style.lines} />
      ))}
      <path d="M.05 5.4v2.2 M.05 42.4v2.2" className={style.lines} />
      <path d="M4 22V28" stroke="#fff8e6" strokeWidth=".24" />
      <path d="M4 25H4.5" stroke="#fe6f39" strokeWidth=".25" />
      <circle cx={RIM_X} cy={CENTER_Y} r={RIM_RADIUS} fill={`url(#${id}-net)`} stroke="#f06832" strokeWidth=".22" />
    </g>
    <text className={style.endLabel} fill={team.text} x={labelX} y={CENTER_Y} dominantBaseline="middle" transform={`rotate(${direction} ${labelX} ${CENTER_Y})`}>{team.fullName.toUpperCase()}</text>
  </>;
}

type Point = { x: number; y: number };

function Ball({ point }: { point: Point }) {
  return <g className={style.ball} style={{ transform: `translate(${point.x}px, ${point.y}px)` }}>
    <ellipse className={style.ballShadow} cx=".2" cy=".24" rx=".91" ry=".63" />
    <circle className={style.ballLeather} r=".77" />
    <path className={style.ballSeams}
      d="M-.56 -.51Q.01 -.18 .55 .53 M-.71 .24Q-.22 .47 .11 -.75 M-.33 .69Q-.05 .18 .73 -.17" />
  </g>;
}

export function BasketballCourt({ game, children, ...svg }: SVGProps<SVGSVGElement> & { game: BroadcastProps["game"] }) {
  const id = `hardwood-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const college = /NCAA|College/i.test(game.league);
  return (
    <svg className={style.court} viewBox="-3 -3 100 56" {...svg}>
      <defs><Hardwood id={id} /></defs>
      <rect x="-2.75" y="-2.75" width="99.5" height="55.5" fill={game.home.primary} stroke={game.home.accent} strokeWidth=".16" />
      <rect x="0" y="-2.75" width="47" height="2.75" fill={game.away.primary} />
      <rect x="47" y="50" width="47" height="2.75" fill={game.away.primary} />
      <path d="M0 -2.4H94 M0 52.4H94" stroke={game.home.accent} strokeWidth=".17" />
      <rect width={COURT_LENGTH} height={COURT_WIDTH} fill={`url(#${id}-wood)`} />
      <rect width={COURT_LENGTH} height={COURT_WIDTH} fill={`url(#${id}-finish)`} />
      <path d="M47 0V50" className={style.lines} />
      <circle cx="47" cy="25" r="6" fill="#f2cba5" stroke={game.home.primary} strokeWidth=".2" />
      <image href={game.home.alternateLogo ?? game.home.logo} x="42" y="20.1" width="10" height="9.8" />
      <CourtEnd team={game.away} college={college} id={id} />
      <CourtEnd team={game.home} college={college} id={id} right />
      <rect width={COURT_LENGTH} height={COURT_WIDTH} className={style.courtBoundary} />
      {children}
    </svg>
  );
}

export function SportsBasketball(props: BroadcastProps) {
  const { game, snapshot, elapsedMs } = props;
  const college = /NCAA|College/i.test(game.league);
  const { basketballPlay: play, basketballEvent: event, playElapsedMs, shotClock } = snapshot;
  const offense = play.side === 0 ? game.away : game.home;
  const right = play.side === 0;
  const point = {
    x: Math.max(1, Math.min(COURT_LENGTH - 1, play.x * COURT_LENGTH / 100)),
    y: Math.max(1, Math.min(COURT_WIDTH - 1, play.y * COURT_WIDTH / 100)),
  };
  const rim = { x: right ? COURT_LENGTH - RIM_X : RIM_X, y: CENTER_Y };
  const isShot = event !== "move";
  const active = snapshot.period !== "Final" && elapsedMs >= 0;
  const flight = Math.max(0, Math.min(1, (playElapsedMs - 160) / 960));
  const bounced = event === "missed" ? Math.max(0, Math.min(1, (playElapsedMs - 1120) / 520)) : 0;
  const airborne = Math.sin(Math.PI * flight);
  const ball = isShot ? {
    x: point.x + (rim.x - point.x) * flight + (right ? -1 : 1) * 4.5 * bounced,
    y: point.y + (rim.y - point.y) * flight - airborne * 2.8 + 3.1 * bounced,
  } : { x: point.x, y: point.y + Math.sin(playElapsedMs / 135) * .4 };
  const result = event === "three" ? "THREE POINTER" : event === "made" ? "BASKET GOOD" : "SHOT MISSED";
  const showResult = active && isShot && playElapsedMs >= 1120 && playElapsedMs < 3700;
  const caption = active ? snapshot.play : elapsedMs < 0 ? `Broadcast delay · ${Math.ceil(-elapsedMs / 1000)}s` : "Final score";

  return (
    <section className={style.broadcast} data-sports-role="basketball" style={{
      "--court-room": game.home.secondary,
      "--court-accent": "var(--sport-accent)",
      "--court-possession": offense.primary,
      "--court-possession-text": offense.text,
    } as CSSProperties}>
      <figure className={style.courtPanel}>
        <div className={style.session}>{game.league}</div>
        <div className={style.source}>Simulated data</div>
        <BasketballCourt game={game}
          role="img" aria-label={`${college ? "NCAA" : "NBA"} basketball play visualization. ${active ? `${offense.fullName} attack ${right ? "right" : "left"}. ` : ""}${caption}.`}
          data-testid="basketball-court" data-court-rules={college ? "ncaa" : "nba"}
          data-possession={active ? offense.code : undefined} data-shot-clock={active ? shotClock ?? undefined : undefined}
          data-shot-event={active ? event : undefined}>
          {active && isShot && <>
            <circle cx={point.x} cy={point.y} r="1.045" className={style.shotDot} />
            <path d={`M${point.x} ${point.y} Q${(point.x + rim.x) / 2} ${(point.y + rim.y) / 2 - 5.6} ${rim.x} ${rim.y}`} className={style.trail} />
            {showResult && event !== "missed" && <circle className={style.basketPulse} cx={rim.x} cy={rim.y}
              r={RIM_RADIUS + Math.min(3.5, (playElapsedMs - 1120) / 480)} fill="none" stroke={offense.accent} strokeWidth=".35"
              opacity={Math.max(0, 1 - (playElapsedMs - 1120) / 1500)} />}
          </>}
          {active && <Ball point={ball} />}
        </BasketballCourt>
        <figcaption className={style.play}>
          {active && <span className={style.direction}>{right ? `${offense.code} →` : `← ${offense.code}`}</span>}
          <span>{caption}</span>
        </figcaption>
        {showResult && <div className={style.result} aria-hidden="true"><strong>{result}</strong></div>}
      </figure>
      <BroadcastScorebar {...props} />
    </section>
  );
}
