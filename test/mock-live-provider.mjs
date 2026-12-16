// Loaded only by the isolated production subprocess in live-sports tests.
const realFetch = globalThis.fetch;
const testKey = 'fixture-only-sports-key';
const scenario = process.env.GRIFFITH_SPORTS_TEST_FEED;

const nba = [
  {
    id: 220,
    status: 'Halftime',
    period: 2,
    time: '',
    visitor_team: { id: 2, abbreviation: 'BOS', name: 'Celtics', full_name: 'Boston Celtics', city: 'Boston' },
    home_team: { id: 6, abbreviation: 'CLE', name: 'Cavaliers', full_name: 'Cleveland Cavaliers', city: 'Cleveland' },
    visitor_team_score: 55,
    home_team_score: 51,
  },
  {
    id: 221,
    status: 'OT1',
    period: 5,
    time: '02:30',
    visitor_team: { id: 5, abbreviation: 'CHI', name: 'Bulls', full_name: 'Chicago Bulls', city: 'Chicago' },
    home_team: { id: 20, abbreviation: 'NYK', name: 'Knicks', full_name: 'New York Knicks', city: 'New York' },
    visitor_team_score: 108,
    home_team_score: 110,
  },
];

const nfl = [{
  id: 110,
  date: '2026-09-13T17:00:00Z',
  status_state: 'in_progress',
  status: '3rd Qtr',
  period: 3,
  time: '5:35',
  visitor_team: { id: 9, abbreviation: 'CIN', name: 'Bengals', full_name: 'Cincinnati Bengals', location: 'Cincinnati' },
  home_team: { id: 8, abbreviation: 'CLE', name: 'Browns', full_name: 'Cleveland Browns', location: 'Cleveland' },
  visitor_team_score: 14,
  home_team_score: 10,
}];

if (process.env.GRIFFITH_NFLMETA_GAME === 'active') {
  nfl.push({
    ...nfl[0], id: 111, home_team: { id: 6, abbreviation: 'BAL' },
    visitor_team: { id: 7, abbreviation: 'PIT' }, home_team_score: 20,
  });
}

const nbaId = id => `002260${String(id).padStart(4, '0')}`;
const cavsId = nbaId(220);
const kickoff = '2026-12-15T00:00:00Z';
let playCalls = 0;
let boxCalls = 0;
function officialGame(data) {
  const team = side => ({
    teamTricode: data[side + '_team'].abbreviation,
    score: data[side + '_team_score'],
    periods: [1, 2, 3].flatMap(period => Number.isInteger(data[side + '_q' + period])
      ? [{ period, score: data[side + '_q' + period] }] : []),
  });
  return {
    gameId: nbaId(data.id), gameStatus: 2, gameStatusText: data.status,
    period: data.period, gameTimeUTC: kickoff, homeTeam: team('home'), awayTeam: team('visitor'),
  };
}
function officialScoreboard() {
  if (scenario === 'empty') return [];
  if (scenario === 'quarter') return [officialGame({
    ...nba[0], status: '3rd Qtr', period: 3, visitor_team_score: 75, home_team_score: 82,
    visitor_q1: 25, home_q1: 33, visitor_q2: 30, home_q2: 35, visitor_q3: 20, home_q3: 14,
  })];
  if (scenario === 'nba-reconnect') return [officialGame({ ...nba[1], status: '1st Qtr', period: 1 }),
    officialGame({ ...nba[0], status: '1st Qtr', period: 1, home_team_score: 51 + Math.min(playCalls, 3) })];
  return nba.map(officialGame);
}

function nbaResponse(url) {
  if (url.pathname.endsWith('/scoreboard/todaysScoreboard_00.json')) {
    return Response.json({ scoreboard: { games: officialScoreboard() } });
  }
  if (scenario === 'nba-reconnect' && url.pathname.endsWith(`/boxscore/boxscore_${cavsId}.json`)) {
    const game = officialGame(nba[0]);
    game.homeTeam.players = [{ personId: 45, name: 'Donovan Mitchell', statistics: { points: ++boxCalls } }];
    game.awayTeam.players = [];
    return Response.json({ game });
  }
  if (scenario === 'nba-reconnect' && url.pathname.endsWith(`/playbyplay/playbyplay_${cavsId}.json`)) {
    playCalls++;
    if (playCalls === 2) return Response.json({}, { status: 503 });
    const shot = (actionNumber, x) => ({
      actionNumber, actionType: '2pt', isFieldGoal: 1, teamTricode: 'CLE',
      personId: 45, playerName: 'Donovan Mitchell', shotResult: 'Made', side: 'right', x, y: 40,
    });
    const actions = playCalls === 1 ? [shot(1, 90)] : [shot(1, 90), shot(2, 85)];
    return Response.json({ game: { gameId: cavsId, actions } });
  }
  return new Response(null, { status: 404 });
}

if (!['empty', 'partial', 'mixed', 'quarter', 'nba-reconnect'].includes(scenario)) throw new Error('Select a test feed scenario.');

globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === 'cdn.nba.com') return Promise.resolve(nbaResponse(url));
  if (url.hostname !== 'api.balldontlie.io') return realFetch(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  if (headers.get('authorization') !== testKey) return Promise.resolve(Response.json({ error: 'fixture authentication failed' }, { status: 401 }));
  if (url.pathname === '/nfl/v1/games' && scenario === 'partial') {
    return Promise.resolve(Response.json({ error: 'fixture outage' }, { status: 503 }));
  }
  if (url.pathname !== '/nfl/v1/games') {
    return Promise.resolve(Response.json({ error: 'unexpected endpoint in Games fixture' }, { status: 404 }));
  }
  const data = scenario === 'mixed' ? nfl : [];
  return Promise.resolve(Response.json({ data, meta: { next_cursor: null } }));
};
