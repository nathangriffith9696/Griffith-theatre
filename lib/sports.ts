export type Sport = "football" | "basketball";

type Team = {
  city: string;
  name: string;
  code: string;
  color: string;
};

export type Game = {
  id: string;
  sport: Sport;
  league: string;
  away: Team;
  home: Team;
  openingScore: readonly [number, number];
};

export const GAMES: readonly Game[] = [
  {
    id: "cin-cle",
    sport: "football",
    league: "Pro football",
    away: { city: "Cincinnati", name: "Bengals", code: "CIN", color: "#ff6430" },
    home: { city: "Cleveland", name: "Browns", code: "CLE", color: "#d47148" },
    openingScore: [14, 10],
  },
  {
    id: "det-gb",
    sport: "football",
    league: "Pro football",
    away: { city: "Detroit", name: "Lions", code: "DET", color: "#49a5e0" },
    home: { city: "Green Bay", name: "Packers", code: "GB", color: "#e1b634" },
    openingScore: [17, 21],
  },
  {
    id: "bos-cle",
    sport: "basketball",
    league: "Pro basketball",
    away: { city: "Boston", name: "Celtics", code: "BOS", color: "#36b881" },
    home: { city: "Cleveland", name: "Cavaliers", code: "CLE", color: "#f4bd68" },
    openingScore: [72, 74],
  },
  {
    id: "chi-nyk",
    sport: "basketball",
    league: "Pro basketball",
    away: { city: "Chicago", name: "Bulls", code: "CHI", color: "#ef556e" },
    home: { city: "New York", name: "Knicks", code: "NYK", color: "#609bff" },
    openingScore: [68, 65],
  },
];

export function getGame(id: string | null | undefined): Game | undefined {
  return GAMES.find((game) => game.id === id);
}

const FOOTBALL_PLAYS = [
  { yard: 24, firstDown: 34, side: 0, down: 1, message: "Drive starts at the 24" },
  { yard: 30, firstDown: 34, side: 0, down: 2, message: "Outside run for six yards" },
  { yard: 37, firstDown: 47, side: 0, down: 1, message: "Completion moves the chains" },
  { yard: 53, firstDown: 63, side: 0, down: 1, message: "First down near midfield" },
  { yard: 57, firstDown: 63, side: 0, down: 2, message: "Quick pass for four yards" },
  { yard: 72, firstDown: 82, side: 0, down: 1, message: "Receiver finds a seam" },
  { yard: 87, firstDown: 97, side: 0, down: 1, message: "Offense enters the red zone" },
  { yard: 100, firstDown: 100, side: 0, down: 1, message: "Touchdown" },
  { yard: 75, firstDown: 65, side: 1, down: 1, message: "Home team takes possession" },
  { yard: 71, firstDown: 65, side: 1, down: 2, message: "Hand-off for four yards" },
  { yard: 62, firstDown: 52, side: 1, down: 1, message: "Catch and run for a first down" },
  { yard: 48, firstDown: 38, side: 1, down: 1, message: "Pass complete across midfield" },
  { yard: 38, firstDown: 28, side: 1, down: 1, message: "Ten-yard gain on the ground" },
  { yard: 19, firstDown: 9, side: 1, down: 1, message: "Completion inside the 20" },
  { yard: 12, firstDown: 9, side: 1, down: 2, message: "Run into the secondary" },
  { yard: 12, firstDown: 9, side: 1, down: 3, message: "Pass falls incomplete" },
  { yard: 12, firstDown: 9, side: 1, down: 4, message: "Field goal is good" },
] as const;

const BASKETBALL_PLAYS = [
  { x: 47, y: 52, side: 0, points: 0, message: "Away team brings it up" },
  { x: 65, y: 36, side: 0, points: 0, message: "Screen at the top of the key" },
  { x: 88, y: 53, side: 0, points: 2, message: "Layup off the glass" },
  { x: 51, y: 47, side: 1, points: 0, message: "Home team pushes in transition" },
  { x: 34, y: 20, side: 1, points: 0, message: "Kick-out to the wing" },
  { x: 17, y: 14, side: 1, points: 3, message: "Three-pointer from the corner" },
  { x: 53, y: 67, side: 0, points: 0, message: "Away team calls a set" },
  { x: 76, y: 65, side: 0, points: 2, message: "Midrange jumper drops" },
  { x: 53, y: 52, side: 1, points: 0, message: "Home team resets the offense" },
  { x: 25, y: 37, side: 1, points: 0, message: "Contested shot misses" },
] as const;

export function simulateGame(game: Game, elapsedMs: number) {
  const football = game.sport === "football";
  const interval = football ? 18 : 9;
  const periodLength = football ? 900 : 720;
  const initialClock = football ? 528 : 322;
  const elapsed = Math.max(0, Math.min(initialClock + periodLength, Math.floor(elapsedMs / 1000)));
  const step = Math.floor(elapsed / interval);
  const cycleLength = football ? FOOTBALL_PLAYS.length : BASKETBALL_PLAYS.length;
  const cycle = Math.floor(step / cycleLength);
  const playIndex = step % cycleLength;
  const footballPlay = FOOTBALL_PLAYS[playIndex % FOOTBALL_PLAYS.length];
  const basketballPlay = BASKETBALL_PLAYS[playIndex % BASKETBALL_PLAYS.length];
  const regulationRemaining = Math.max(0, initialClock + periodLength - elapsed);
  const clock = elapsed < initialClock ? initialClock - elapsed : regulationRemaining;
  const clockText = `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, "0")}`;
  const awayScore = football
    ? game.openingScore[0] + cycle * 7 + (playIndex >= 7 ? 7 : 0)
    : game.openingScore[0] + cycle * 4 + (playIndex >= 2 ? 2 : 0) + (playIndex >= 7 ? 2 : 0);
  const homeScore = football
    ? game.openingScore[1] + cycle * 3 + (playIndex >= 16 ? 3 : 0)
    : game.openingScore[1] + cycle * 3 + (playIndex >= 5 ? 3 : 0);

  return {
    awayScore,
    homeScore,
    period: regulationRemaining === 0 ? "Final" : elapsed < initialClock ? "Q3" : "Q4",
    clock: clockText,
    progress: 1 - regulationRemaining / (periodLength * 4),
    play: football ? footballPlay.message : basketballPlay.message,
    possession: (football ? footballPlay.side : basketballPlay.side) === 0 ? game.away : game.home,
    footballPlay,
    basketballPlay,
  };
}
