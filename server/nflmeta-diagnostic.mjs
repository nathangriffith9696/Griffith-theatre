import { normalizeFootballPosition } from './sports-events.mjs';

const api = 'https://nflmeta.org/api/v1/';
const pageSize = 12;
const markers = new Set(['game', 'end_game', 'end_quarter', 'quarter_end', 'two_minute_warning',
  'official_timeout', 'timeout', 'coin_toss', 'period_end']);
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const isPlay = row => integer(row?.play_number, 0, Number.MAX_SAFE_INTEGER) &&
  typeof row.play_type === 'string' && !markers.has(row.play_type);

export async function validateNflMetaKey(key, gameId, fetchImpl = fetch) {
  // The documented Free endpoint charges one row per game returned and zero
  // rows for an empty result. Narrow to the configured game when available.
  const url = new URL('live-scores?phase=in', api);
  if (integer(gameId, 1, 2147483647)) url.searchParams.set('game_id', String(gameId));
  const unavailable = { status: 503, error: 'NFLMeta is temporarily unavailable. Try again later.' };
  try {
    const response = await fetchImpl(url, {
      headers: { 'X-NFLMeta-Key': key }, signal: AbortSignal.timeout(8000), redirect: 'error',
    });
    if (response.ok && Array.isArray((await response.json()).data)) return;
    if (!response.ok) await response.body?.cancel().catch(() => {});
    if (response.status === 401 || response.status === 403) {
      return { status: 422, error: 'NFLMeta rejected this API key.' };
    }
    if (response.status === 402) {
      return { status: 422, error: 'NFLMeta says this key needs activation. Check your NFLMeta account.' };
    }
    if (response.status === 429) {
      return { status: 429, error: 'NFLMeta request or quota limit reached. Try again after it resets.' };
    }
  } catch {
    return unavailable;
  }
  return unavailable;
}

export function createNflMetaDiagnostic(gameId, { mode = 'live' } = {}) {
  const plays = new Map();
  let firstResponse = true;
  let batches = 0;
  let batchedPlays = 0;
  let initialPlays = 0;
  let possibleCoverageGaps = 0;

  function observe({ timeline, scoreboard, receivedAt, delaySeconds, snapTimes = {} }) {
    const rows = timeline.data.filter(row => row.game_id === gameId && isPlay(row))
      .sort((a, b) => a.play_number - b.play_number);
    const previousPlays = new Set(plays.keys());
    const added = new Set();
    for (const row of rows) {
      const number = row.play_number;
      const signature = JSON.stringify([row.play_type, row.description, row.quarter, row.game_clock,
        row.posteam_abbr, row.down, row.yards_to_go, row.yardline_100, row.goal_to_go]);
      const prior = plays.get(number);
      if (!prior) {
        added.add(number);
        plays.set(number, { number, playType: row.play_type, firstSeenAt: receivedAt, signature,
          corrections: 0, firstSpotAt: null, firstDisplayableAt: null, spot: null, nextSnapAt: null });
      } else if (prior.signature !== signature) {
        Object.assign(prior, { signature, playType: row.play_type, corrections: prior.corrections + 1 });
      }
    }
    if (firstResponse && rows.length) initialPlays = added.size;
    if (!firstResponse && added.size > 1) {
      batches++;
      batchedPlays += added.size;
    }
    if (!firstResponse && timeline.meta?.has_more !== false && rows.length &&
        !rows.some(row => previousPlays.has(row.play_number))) possibleCoverageGaps++;
    if (rows.length) firstResponse = false;

    const score = scoreboard?.data?.find(row => row.game_id === gameId);
    const sync = score?.play_sync;
    const current = plays.get(sync?.last_play_number);
    const situation = score?.situation;
    const away = situation?.possession_abbr === score?.away_team?.abbr;
    const home = situation?.possession_abbr === score?.home_team?.abbr;
    const spot = scoreboard?.meta?.available === true && scoreboard.meta.stale === false &&
      score?.phase === 'in' && sync?.status === 'matched' && current &&
      rows.some(row => row.play_number === current.number) && (away || home) &&
      situation?.field_position_source === 'situation_text' &&
      integer(situation.yardline_100, 0, 100) && integer(situation.distance, 1, situation.yardline_100) &&
      integer(situation.down, 1, 4) ? {
        possession: situation.possession_abbr, yardsFromGoal: situation.yardline_100,
        yardsToGo: situation.distance, down: situation.down,
      } : null;
    const ordered = [...plays.values()].sort((a, b) => a.number - b.number);
    const displayable = current === ordered.at(-1) ? spot : null;
    if (spot) {
      if (current.spot && JSON.stringify(current.spot) !== JSON.stringify(spot)) current.corrections++;
      current.spot = spot;
      current.firstSpotAt ??= receivedAt;
      if (displayable) current.firstDisplayableAt ??= receivedAt;
    }

    // NFLMeta has a game clock but no UTC snap timestamp. An independently
    // timestamped snap can prove readiness. A play already observed can disprove it.
    let next;
    for (let index = ordered.length - 1; index >= 0; index--) {
      const play = ordered[index];
      const snapAt = next && snapTimes[next.number];
      if (Number.isFinite(snapAt)) play.nextSnapAt = snapAt;
      play.nextSnapSeenAt = next?.firstSeenAt ?? null;
      if (!['no_play', 'penalty', 'replay_review'].includes(play.playType)) next = play;
    }

    const report = ordered.map(({ signature, ...play }) => {
      const eligibleAt = play.firstDisplayableAt === null ? null : play.firstDisplayableAt + delaySeconds * 1000;
      const nextDelayedSnap = play.nextSnapAt === null ? null : play.nextSnapAt + delaySeconds * 1000;
      const readyBeforeNextSnap = eligibleAt === null ? null
        : nextDelayedSnap !== null ? eligibleAt < nextDelayedSnap
        : mode === 'live' && play.nextSnapSeenAt !== null && play.firstDisplayableAt >= play.nextSnapSeenAt ? false : null;
      return { ...play, eligibleAt, readyBeforeNextSnap };
    });
    return {
      spot, displayable,
      report: { source: mode, gameId, initialPlays, batches, batchedPlays, possibleCoverageGaps,
        missingSpots: report.filter(play => play.firstSpotAt === null).length,
        corrections: report.reduce((total, play) => total + play.corrections, 0), plays: report },
    };
  }

  return { observe };
}

export function diagnosticFootball(spot, game) {
  if (!spot) return undefined;
  // The existing field fixes the away end at 0 and the home end at 100.
  const away = spot.possession === game.away.code;
  if (!away && spot.possession !== game.home.code) return undefined;
  return normalizeFootballPosition({
    possession: away ? 'away' : 'home', direction: away ? 1 : -1,
    yard: away ? 100 - spot.yardsFromGoal : spot.yardsFromGoal,
    down: spot.down, distance: spot.yardsToGo, goalToGo: spot.yardsToGo === spot.yardsFromGoal,
  });
}

export function createNflMetaWatcher({
  key, gameId, watchedId, fetchImpl = fetch, clock = Date.now, log = console.info,
} = {}) {
  if (!key?.trim() || !integer(gameId, 1, 2147483647) || !/^bdl-nfl-\d+$/.test(watchedId ?? '')) return null;
  const diagnostic = createNflMetaDiagnostic(gameId);
  let next = 0;
  let pending = false;
  let polls = 0;
  let priorReport = '';
  let controller;

  async function get(path, signal) {
    const result = await fetchImpl(new URL(path, api), {
      headers: { 'X-NFLMeta-Key': key.trim() }, signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      redirect: 'error',
    });
    if (!result.ok) {
      if ([401, 402, 403, 429].includes(result.status)) next = Infinity;
      throw new Error(`HTTP ${result.status}`);
    }
    const remaining = result.headers.get('X-Monthly-Row-Remaining');
    if (remaining !== null && Number(remaining) < pageSize + 1) next = Infinity;
    const data = await result.json();
    if (!Array.isArray(data.data)) throw new Error('invalid response');
    return data;
  }

  async function poll(game, delaySeconds, publish) {
    if (game?.id !== watchedId || pending || clock() < next || polls >= 1000) return;
    pending = true;
    polls++;
    next = clock() + 10_000;
    controller = new AbortController();
    const { signal } = controller;
    try {
      const scoreboard = await get(`live-scores?game_id=${gameId}`, signal);
      const score = scoreboard.data.find(row => row.game_id === gameId);
      const recommended = scoreboard.meta?.recommended_poll_seconds;
      if (Number.isFinite(recommended) && recommended > 10 && next !== Infinity) next = clock() + recommended * 1000;
      if (score?.away_team?.abbr !== game.away.code || score?.home_team?.abbr !== game.home.code) return;
      if (score.phase === 'post') {
        next = Infinity;
        if (!signal.aborted && scoreboard.meta?.stale === false) publish(score, undefined, clock());
        return;
      }
      if (score.phase !== 'in' || !scoreboard.meta?.available || scoreboard.meta.stale || next === Infinity) return;
      const timeline = await get(`plays?game_id=${gameId}&order=desc&limit=${pageSize}&skip_markers=true`, signal);
      if (signal.aborted) return;
      const receivedAt = clock();
      const result = diagnostic.observe({ scoreboard, timeline, receivedAt, delaySeconds });
      const report = JSON.stringify(result.report);
      if (report !== priorReport) {
        log(`[NFLMeta diagnostic] ${report}`);
        priorReport = report;
      }
      // The timeline may be ahead of the separately fetched scoreboard.
      publish(score, diagnosticFootball(result.displayable, game), receivedAt);
    } catch (error) {
      if (!signal.aborted) log(`[NFLMeta diagnostic] poll unavailable: ${/^HTTP \d+$/.test(error.message) ? error.message : 'request failed'}`);
    } finally {
      pending = false;
    }
  }

  return { watchedId, poll, stop: () => controller?.abort() };
}
