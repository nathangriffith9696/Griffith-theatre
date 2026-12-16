import { providerTeam } from '../lib/sports-branding.ts';
import { normalizeConfirmedShot } from './sports-events.mjs';

const liveData = 'https://cdn.nba.com/static/json/liveData/';
const isGameId = id => typeof id === 'string' && /^\d{10}$/.test(id);
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

function periodScores(team) {
  const rows = Array.isArray(team?.periods) ? team.periods : [];
  return new Map(rows.filter(row => Number.isSafeInteger(row?.period) && row.period > 0)
    .map(row => [row.period, count(row.score)]));
}

function normalizeGame(row) {
  if (!isGameId(row?.gameId) || ![1, 2, 3].includes(row.gameStatus)) return null;
  const away = providerTeam('NBA', undefined, row.awayTeam?.teamTricode ?? '');
  const home = providerTeam('NBA', undefined, row.homeTeam?.teamTricode ?? '');
  const status = [null, 'upcoming', 'active', 'final'][row.gameStatus];
  if (!away || !home || away.id === home.id) return null;
  const game = { id: row.gameId, sport: 'basketball', league: 'NBA', away, home, openingScore: [0, 0] };
  const period = count(row.period);
  const awayPeriods = periodScores(row.awayTeam);
  const homePeriods = periodScores(row.homeTeam);
  const periods = [...new Set([...awayPeriods.keys(), ...homePeriods.keys()])].sort((a, b) => a - b);
  const stats = periods.map(p => ({
    label: p <= 4 ? `Q${p} points` : `OT ${p - 4} points`,
    away: awayPeriods.get(p) ?? '–', home: homePeriods.get(p) ?? '–',
  }));
  return {
    game, status, clock: null, stats,
    period: status === 'active' && period > 0 ? /^half/i.test(row.gameStatusText ?? '') ? 'Halftime'
      : period < 5 ? 'Q' + period : period === 5 ? 'OT' : (period - 4) + 'OT' : null,
    awayScore: status === 'upcoming' ? null : count(row.awayTeam.score),
    homeScore: status === 'upcoming' ? null : count(row.homeTeam.score),
  };
}

function boxTeam(team) {
  const stats = team.statistics ?? {};
  const players = Array.isArray(team.players) ? team.players : [];
  return {
    players: players.filter(player => Number.isSafeInteger(player?.personId) && typeof player.name === 'string')
      .map(({ personId, name, statistics = {} }) => ({
        id: String(personId), name, points: count(statistics?.points),
        rebounds: count(statistics?.reboundsTotal), assists: count(statistics?.assists),
        fieldGoalsMade: count(statistics?.fieldGoalsMade), fieldGoalsAttempted: count(statistics?.fieldGoalsAttempted),
      })),
    rebounds: count(stats.reboundsTotal), turnovers: count(stats.turnoversTotal),
    threesMade: count(stats.threePointersMade), threesAttempted: count(stats.threePointersAttempted),
  };
}

function normalizeShots(actions, game) {
  const shots = new Map();
  for (const action of actions) {
    const points = action?.actionType === '2pt' ? 2 : action?.actionType === '3pt' ? 3 : null;
    const side = action?.teamTricode === game.home.code ? 'home' : action?.teamTricode === game.away.code ? 'away' : null;
    if (!points || !side || action.isFieldGoal !== 1 || !Number.isSafeInteger(action.actionNumber) ||
        !Number.isSafeInteger(action.personId) || !['Made', 'Missed'].includes(action.shotResult)) continue;
    if (!(action.side === 'left' && action.x <= 50) && !(action.side === 'right' && action.x >= 50)) continue;
    const shot = normalizeConfirmedShot(String(action.actionNumber), {
      side, x: action.x, y: action.y, made: action.shotResult === 'Made', points,
      playerId: String(action.personId), playerName: action.playerName,
    });
    if (shot) shots.set(action.actionNumber, shot);
  }
  return [...shots.entries()].sort(([a], [b]) => a - b).map(([, shot]) => shot);
}

export function createNbaLiveProvider({
  fetchImpl = fetch, now = Date.now, playByPlay = false, interval = 10_000,
} = {}) {
  let selected;
  let next = 0;
  let batch;
  let failures = 0;

  function watch(id) {
    const gameId = isGameId(id) ? id : undefined;
    if (gameId === selected?.id) return;
    selected?.request?.abort();
    selected = gameId ? { id: gameId } : undefined;
    next = 0;
  }

  async function get(path, signal) {
    const response = await fetchImpl(new URL(path, liveData), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]), redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('NBA feed unavailable');
    }
    return response.json();
  }

  async function details(watched, current) {
    const request = new AbortController();
    watched.request = request;
    const { signal } = request;
    const id = watched.id;
    const [box, plays] = await Promise.allSettled([
      get(`boxscore/boxscore_${id}.json`, signal),
      playByPlay ? get(`playbyplay/playbyplay_${id}.json`, signal) : undefined,
    ]);
    if (signal.aborted || selected !== watched) return;
    const detail = box.value?.game;
    const normalized = detail?.gameId === id ? normalizeGame(detail) : null;
    const sameTeams = normalized && normalized.game.away.id === current.game.away.id &&
      normalized.game.home.id === current.game.home.id;
    if (sameTeams) {
      watched.box = { away: boxTeam(detail.awayTeam), home: boxTeam(detail.homeTeam) };
    }
    if (plays.value?.game?.gameId === id && Array.isArray(plays.value.game.actions)) {
      watched.shots = normalizeShots(plays.value.game.actions, current.game);
    }
    return { ...current, ...(watched.box ? { nbaBox: watched.box } : {}),
      ...(watched.shots ? { shots: watched.shots } : {}) };
  }

  async function poll(receive) {
    if (batch || now() < next) return;
    const request = new AbortController();
    batch = request;
    next = now() + interval;
    try {
      const payload = await get('scoreboard/todaysScoreboard_00.json', request.signal);
      if (request.signal.aborted) return;
      if (!Array.isArray(payload.scoreboard?.games)) throw new Error('Invalid NBA scoreboard');
      const updates = payload.scoreboard.games.map(normalizeGame).filter(Boolean);
      const watched = selected;
      const index = watched ? updates.findIndex(({ game }) => game.id === watched.id) : -1;
      if (index >= 0 && updates[index].status !== 'upcoming') {
        const update = await details(watched, updates[index]);
        if (update) updates[index] = update;
      }
      failures = 0;
      if (!request.signal.aborted) receive({ league: 'NBA', status: 'ok', updates, checkedAt: now() });
    } catch {
      if (request.signal.aborted) return;
      failures++;
      next = now() + Math.min(120_000, interval * 2 ** Math.min(failures, 4));
      receive({ league: 'NBA', status: 'unavailable', updates: [], checkedAt: now() });
    } finally {
      if (batch === request) batch = undefined;
    }
  }

  function stop() {
    batch?.abort();
    batch = undefined;
    watch(undefined);
    next = 0;
    failures = 0;
  }

  return { poll, watch, stop };
}
