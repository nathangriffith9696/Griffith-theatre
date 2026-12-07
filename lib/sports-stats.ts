import type { Game, simulateGame } from "./sports";

type Snapshot = ReturnType<typeof simulateGame>;
type Pair<T> = readonly [T, T];
type Side = 0 | 1;

export type StatComparison = {
  id: string;
  label: string;
  values: Pair<{ value: number; text: string }>;
};

function compare(id: string, label: string, away: number, home: number, awayText = String(away), homeText = String(home)): StatComparison {
  return { id, label, values: [{ value: away, text: awayText }, { value: home, text: homeText }] };
}

function comparisonPercent(id: string, label: string, away: number, home: number) {
  return compare(id, label, away, home, `${away.toFixed(1)}%`, `${home.toFixed(1)}%`);
}

function seed(code: string) {
  return Array.from(code).reduce((value, character) => (value * 31 + character.charCodeAt(0)) % 113, 0);
}

function minutesAndSeconds(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function footballNumbers(teamSeed: number, score: number, seconds: number) {
  const passing = 122 + teamSeed % 33 + score * 2 + Math.floor(seconds / 12);
  const rushing = 58 + teamSeed % 23 + score + Math.floor(seconds / 22);
  const attempts = 7 + teamSeed % 3 + Math.floor(seconds / 150);
  return {
    passing,
    rushing,
    firstDowns: Math.floor((passing + rushing) / (15 + teamSeed % 5)),
    turnovers: teamSeed % 2 + Math.floor(seconds / 570),
    thirdDowns: Math.floor(attempts * (0.36 + teamSeed % 8 / 30)),
    attempts,
  };
}

function footballStats(awaySeed: number, homeSeed: number, snapshot: Snapshot, seconds: number): StatComparison[] {
  const away = footballNumbers(awaySeed, snapshot.awayScore, seconds);
  const home = footballNumbers(homeSeed, snapshot.homeScore, seconds);
  const gameSeconds = Math.min(3600, 2172 + seconds);
  const awayPossession = Math.floor(gameSeconds * (0.47 + (awaySeed % 7 - homeSeed % 7) / 100));
  const homePossession = gameSeconds - awayPossession;

  return [
    compare("total-yards", "Total yards", away.passing + away.rushing, home.passing + home.rushing),
    compare("passing-yards", "Passing yards", away.passing, home.passing),
    compare("rushing-yards", "Rushing yards", away.rushing, home.rushing),
    compare("first-downs", "First downs", away.firstDowns, home.firstDowns),
    compare("turnovers", "Turnovers", away.turnovers, home.turnovers),
    compare(
      "third-down-efficiency", "Third-down efficiency", away.thirdDowns / away.attempts, home.thirdDowns / home.attempts,
      `${away.thirdDowns}/${away.attempts}`, `${home.thirdDowns}/${home.attempts}`,
    ),
    compare(
      "time-of-possession", "Time of possession", awayPossession, homePossession,
      minutesAndSeconds(awayPossession), minutesAndSeconds(homePossession),
    ),
  ];
}

const leadingScorers: Record<string, string> = {
  BOS: "J. Tatum",
  CLE: "D. Mitchell",
  CHI: "C. White",
  NYK: "J. Brunson",
};

function basketballNumbers(teamSeed: number, score: number, seconds: number) {
  const threeMade = Math.floor(score / 13) + teamSeed % 4 + 2;
  const freeMade = Math.floor(score * 0.19);
  const freeThrows = freeMade + (score - freeMade - threeMade) % 2;
  const fieldMade = (score - freeThrows - threeMade) / 2;
  return {
    fieldPercent: 100 * fieldMade / Math.max(1, Math.round(fieldMade / (0.43 + teamSeed % 9 / 100))),
    threePercent: 100 * threeMade / Math.max(1, Math.round(threeMade / (0.28 + teamSeed % 13 / 100))),
    freePercent: 100 * freeThrows / Math.max(1, Math.round(freeThrows / (0.68 + teamSeed % 20 / 100))),
    rebounds: 23 + teamSeed % 9 + Math.floor(seconds / 36),
    assists: Math.floor(fieldMade / 1.35) - teamSeed % 4,
    steals: 3 + teamSeed % 5 + Math.floor(seconds / 146),
    turnovers: 7 + teamSeed % 4 + Math.floor(seconds / 85),
  };
}

function basketballStats(awaySeed: number, homeSeed: number, snapshot: Snapshot, seconds: number): StatComparison[] {
  const away = basketballNumbers(awaySeed, snapshot.awayScore, seconds);
  const home = basketballNumbers(homeSeed, snapshot.homeScore, seconds);
  return [
    comparisonPercent("field-goal-percentage", "Field goal %", away.fieldPercent, home.fieldPercent),
    comparisonPercent("three-point-percentage", "Three-point %", away.threePercent, home.threePercent),
    comparisonPercent("free-throw-percentage", "Free throw %", away.freePercent, home.freePercent),
    compare("rebounds", "Rebounds", away.rebounds, home.rebounds),
    compare("assists", "Assists", away.assists, home.assists),
    compare("steals", "Steals", away.steals, home.steals),
    compare("turnovers", "Turnovers", away.turnovers, home.turnovers),
  ];
}

export function simulateTeamStats(game: Game, snapshot: Snapshot) {
  const seconds = Math.floor(snapshot.elapsedMs / 1000);
  const awaySeed = seed(game.away.code);
  const homeSeed = seed(game.home.code);
  const football = game.sport === "football";
  const comparisons = football
    ? footballStats(awaySeed, homeSeed, snapshot, seconds)
    : basketballStats(awaySeed, homeSeed, snapshot, seconds);

  function scorer(side: Side) {
    const team = side === 0 ? game.away : game.home;
    const score = side === 0 ? snapshot.awayScore : snapshot.homeScore;
    const teamSeed = side === 0 ? awaySeed : homeSeed;
    return {
      name: leadingScorers[team.code] ?? `No. ${10 + teamSeed % 34}`,
      points: Math.round(score * (0.26 + teamSeed % 8 / 100)),
    };
  }

  return { comparisons, leaders: football ? null : [scorer(0), scorer(1)] as const };
}
