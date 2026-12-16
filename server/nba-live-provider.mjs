import { providerTeam } from '../lib/sports-branding.ts';
import { normalizeConfirmedShot } from './sports-events.mjs';
import { scheduledKickoff } from './sports-kickoff.mjs';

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
  const kickoffAt = scheduledKickoff(row.gameTimeUTC);
  const game = { id: row.gameId, sport: 'basketball', league: 'NBA', away, home, openingScore: [0, 0],
    ...(kickoffAt === undefined ? {} : { kickoffAt }) };
  const period = count(row.period);
  const awayPeriods = periodScores(row.awayTeam);
  const homePeriods = periodScores(row.homeTeam);
  const periods = [...new Set([...awayPeriods.keys(), ...homePeriods.keys()])].sort((a, b) => a - b);
  const stats = periods.map(p => ({
    label: p <= 4 ? `Q${p} points` : `OT ${p - 4} points`,
    away: awayPeriods.get(p) ?? '–', home: homePeriods.get(p) ?? '–',
  }));
  return {
    game, status, clock: null, stats, scoreSource: 'nba',
    period: status === 'active' && period > 0 ? /^half/i.test(row.gameStatusText ?? '') ? 'Halftime'
      : period < 5 ? 'Q' + period : period === 5 ? 'OT' : (period - 4) + 'OT' : null,
    awayScore: status === 'upcoming' ? null : count(row.awayTeam.score),
    homeScore: status === 'upcoming' ? null : count(row.homeTeam.score),
  };
}

function selectedIndex(updates, selected) {
  if (!selected) return -1;
  const identity = selected.game;
  if (!Number.isFinite(identity?.kickoffAt)) {
    return selected.requiresTipoff ? -1 : updates.findIndex(({ game }) => game.id === selected.id);
  }
  const matches = updates.flatMap(({ game }, index) =>
    game.home.id === identity.home.id && game.away.id === identity.away.id &&
    game.kickoffAt === identity.kickoffAt ? [index] : []);
  return matches.length === 1 ? matches[0] : -1;
}

function keepSelection(update, selected) {
  return { ...update, game: { ...update.game, id: selected.id } };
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
  let failure;

  function watch(id, game) {
    const gameId = isGameId(id) || /^bdl-nba-\d+$/.test(id ?? '') ? id : undefined;
    if (gameId === selected?.id) return;
    selected?.request?.abort();
    selected = gameId ? { id: gameId, game, requiresTipoff: !isGameId(gameId) || !!failure } : undefined;
    next = 0;
  }

  async function get(path, signal) {
    const response = await fetchImpl(new URL(path, liveData), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]), redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw Object.assign(new Error('NBA feed unavailable'), { httpStatus: response.status });
    }
    return response.json();
  }

  async function details(watched, current) {
    const request = new AbortController();
    watched.request = request;
    const { signal } = request;
    const id = current.game.id;
    if (watched.detailId !== id) {
      watched.detailId = id;
      watched.box = undefined;
      watched.shots = undefined;
    }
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
      const receivedAt = now();
      if (request.signal.aborted) return;
      if (!Array.isArray(payload.scoreboard?.games)) throw new Error('Invalid NBA scoreboard');
      const updates = payload.scoreboard.games.map(normalizeGame).filter(Boolean);
      const watched = selected;
      const index = selectedIndex(updates, watched);
      if (index >= 0) {
        const current = updates[index];
        const update = current.status === 'upcoming' ? current : await details(watched, current);
        if (selected === watched) updates[index] = keepSelection(update ?? current, watched);
      }
      failures = 0;
      if (!request.signal.aborted) {
        failure = undefined;
        receive({ league: 'NBA', status: 'ok', scoreSource: 'nba', updates, receivedAt, checkedAt: now() });
      }
    } catch (error) {
      if (request.signal.aborted) return;
      failures++;
      next = now() + Math.min(120_000, interval * 2 ** Math.min(failures, 4));
      const code = error.cause?.code;
      const primaryError = Number.isInteger(error.httpStatus) ? `HTTP ${error.httpStatus}`
        : error.name === 'TimeoutError' ? 'Request timed out'
        : typeof code === 'string' && /^[A-Z_0-9]+$/.test(code) ? `Network error (${code})`
        : 'Invalid response or network error';
      failure = { league: 'NBA', status: 'unavailable', primaryError, updates: [], checkedAt: now() };
      if (selected) selected.requiresTipoff = true;
      receive(failure);
    } finally {
      if (batch === request) batch = undefined;
    }
  }

  function fallback(result) {
    const updates = result.updates.map(update => ({ ...update, scoreSource: 'balldontlie' }));
    const exact = selected && !isGameId(selected.id) ? updates.findIndex(({ game }) => game.id === selected.id) : -1;
    const index = exact >= 0 ? exact : selectedIndex(updates, selected);
    if (index >= 0) updates[index] = keepSelection(updates[index], selected);
    return { ...result, scoreSource: 'balldontlie', primaryError: failure?.primaryError, updates };
  }

  function stop() {
    batch?.abort();
    batch = undefined;
    watch(undefined);
    next = 0;
    failures = 0;
    failure = undefined;
  }

  return { poll, watch, stop, fallback, get failure() { return failure; } };
}
