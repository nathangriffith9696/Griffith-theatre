import { scheduledKickoff } from './sports-kickoff.mjs';
import { abbreviationLogo, providerTeam } from '../lib/sports-branding.ts';

const apiRoot = 'https://api.balldontlie.io';
const leagues = {
  NFL: { path: '/nfl/v1/games', prefix: 'nfl', sport: 'football' },
  NBA: { path: '/v1/games', prefix: 'nba', sport: 'basketball' },
};
const leagueNames = Object.keys(leagues);
// Two requests every 31 seconds stays below the documented five per minute
// even when both leagues share a single rate-limit bucket.
const pollInterval = 31_000;
const requestTimeout = 8000;
const maxBackoff = 10 * 60_000;
const easternDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
});
const dateOnly = (time) => new Date(time).toISOString().slice(0, 10);

function lookupDates(now) {
  const parts = Object.fromEntries(easternDate.formatToParts(now).map(part => [part.type, part.value]));
  const today = parts.year + '-' + parts.month + '-' + parts.day;
  const yesterday = dateOnly(Date.parse(today) - 86_400_000);
  return [...new Set([yesterday, today, dateOnly(now)])];
}

function number(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function text(value, maximum) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, maximum) : '';
}

function normalizeTeam(league, candidate, side) {
  if (!candidate || typeof candidate !== 'object') return null;
  const code = text(candidate.abbreviation, 12).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (!code) return null;

  const id = leagues[league].prefix + '-' + code.toLowerCase();
  const identified = providerTeam(league, candidate.id, code);
  if (identified) return identified;

  const city = text(candidate.city ?? candidate.location, 64);
  const name = text(candidate.name, 64) || code;
  const fullName = text(candidate.full_name, 100) || [city, name].filter(Boolean).join(' ');
  const primary = side === 'away' ? '#26375b' : '#3f294c';
  const accent = side === 'away' ? '#adc8ff' : '#e3baff';
  return {
    id, league, city, name, fullName, code, primary, secondary: '#293443',
    accent, color: accent, text: '#ffffff', logo: abbreviationLogo({ code, primary, text: '#ffffff' }),
  };
}

function gameStatus(candidate, label) {
  if (candidate.postponed === true) return null;
  const state = candidate.status_state;
  if (state === 'final') return 'final';
  if (state === 'in_progress') return 'active';
  if (state === 'scheduled') return 'upcoming';
  if (state && state !== 'unknown') return null;
  if (/\b(?:postponed|suspended|cancelled|canceled|abandoned|delayed)\b/i.test(label)) return null;
  if (/^final\b/i.test(label)) return 'final';
  if (/\b(?:halftime|half\s*time|intermission|overtime|in[ -]progress|live)\b/i.test(label) ||
    /\b(?:q[1-4]|[1-4]q|[1-4](?:st|nd|rd|th)\s+(?:quarter|qtr)|\d*ot\d*)\b/i.test(label) ||
    /(?:^end\b|^\d{1,2}:[0-5]\d\b).*\b[1-4](?:st|nd|rd|th)\b/i.test(label)) return 'active';
  if (/\b(?:a\.?m\.?|p\.?m\.?)\b/i.test(label) || /^\d{4}-\d{2}-\d{2}/.test(label) ||
    /^scheduled$/i.test(label)) return 'upcoming';
  return number(candidate.period) > 0 ? 'active' : null;
}

function gamePeriod(candidate, label) {
  if (/\bhalf\s*time\b/i.test(label)) return 'Halftime';
  if (/\bintermission\b/i.test(label)) return 'Intermission';
  const period = number(candidate.period);
  const namedQuarter = label.match(/\b(?:q([1-4])|([1-4])q|([1-4])(?:st|nd|rd|th))\b/i);
  const quarter = namedQuarter?.slice(1).find(Boolean);
  const overtime = label.match(/\b(?:(\d*)ot(\d*)|overtime)\b/i);
  const end = /^end\b/i.test(label) ? 'End ' : '';
  if (period >= 5 || overtime) {
    const round = Number(overtime?.[1] || overtime?.[2]) || Math.max(1, (period ?? 5) - 4);
    return end + (round > 1 ? round + 'OT' : 'OT');
  }
  if (period > 0 || quarter) return end + 'Q' + (quarter ?? period);
  return null;
}

function gameClock(candidate, label, period) {
  if (/^(?:Halftime|Intermission|End )/.test(period ?? '')) return null;
  const time = text(candidate.time, 24);
  const reported = time.match(/^(?:(?:Q[1-4]|(?:\d+)?OT\d*)\s+)?(\d{1,2}:[0-5]\d(?:\.\d+)?)$/i);
  if (reported) return reported[1];
  // NFL Games may report the clock and period together in its human-readable
  // status. Do not parse any clock from a scheduled start time.
  return period && !/\b(?:am|pm)\b/i.test(label)
    ? label.match(/\b\d{1,2}:[0-5]\d(?:\.\d+)?\b/)?.[0] ?? null
    : null;
}

function periodStats(league, candidate) {
  const stats = [];
  function append(label, awayKey, homeKey) {
    const away = number(candidate[awayKey]);
    const home = number(candidate[homeKey]);
    if (away !== null && home !== null) stats.push({ label, away, home });
    else if (league === 'NBA' && (away !== null || home !== null)) stats.push({ label, away: away ?? '–', home: home ?? '–' });
  }
  for (let quarter = 1; quarter <= 4; quarter++) {
    const prefix = league === 'NFL' ? 'team_' : '';
    append('Q' + quarter + ' points', 'visitor_' + prefix + 'q' + quarter, 'home_' + prefix + 'q' + quarter);
  }
  if (league === 'NFL') append('Overtime points', 'visitor_team_ot', 'home_team_ot');
  else {
    for (let overtime = 1; overtime <= 3; overtime++) {
      append('OT ' + overtime + ' points', 'visitor_ot' + overtime, 'home_ot' + overtime);
    }
    append('Timeouts remaining', 'visitor_timeouts_remaining', 'home_timeouts_remaining');
  }
  return stats;
}

export function normalizeBallDontLieGame(league, candidate) {
  if (!Object.hasOwn(leagues, league) || !candidate || typeof candidate !== 'object' || !number(candidate.id)) return null;
  const label = text(candidate.status, 80);
  const status = gameStatus(candidate, label);
  if (!status) return null;
  const away = normalizeTeam(league, candidate.visitor_team, 'away');
  const home = normalizeTeam(league, candidate.home_team, 'home');
  if (!away || !home) return null;

  const kickoffAt = scheduledKickoff(league === 'NFL' ? candidate.date : candidate.datetime);
  const game = {
    id: 'bdl-' + leagues[league].prefix + '-' + candidate.id,
    sport: leagues[league].sport,
    league, away, home,
    ...(kickoffAt === undefined ? {} : { kickoffAt }),
    // Game metadata is sent separately from the delayed score and must never
    // contain a current score, including when a new display connects.
    openingScore: [0, 0],
  };
  const period = status === 'active' ? gamePeriod(candidate, label) : null;
  const clock = status === 'active' ? gameClock(candidate, label, period) : null;
  const stats = status === 'upcoming' ? [] : periodStats(league, candidate);
  const summary = status === 'final' ? text(candidate.summary, 500) : '';
  return {
    game, status, period, clock,
    awayScore: status === 'upcoming' ? null : number(candidate.visitor_team_score),
    homeScore: status === 'upcoming' ? null : number(candidate.home_team_score),
    ...(stats.length ? { stats } : {}),
    ...(summary ? { play: summary } : {}),
  };
}

function retryAfter(value, now) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : 0;
}

export function createLiveSportsProvider({ key, fetchImpl = fetch, now = Date.now } = {}) {
  const apiKey = typeof key === 'string' ? key.trim() : '';
  const schedules = new Map(leagueNames.map(league => [league, { next: 0, failures: 0 }]));
  let batch;
  const reportedUnconfigured = new Set();
  let rateLimitedUntil = 0;

  async function fetchLeague(league, startedAt, signal) {
    const schedule = schedules.get(league);
    schedule.next = startedAt + pollInterval;
    const url = new URL(leagues[league].path, apiRoot);
    url.searchParams.set('per_page', '100');
    lookupDates(startedAt).forEach(date => url.searchParams.append('dates[]', date));
    let httpStatus;
    let wait = 0;

    try {
      const response = await fetchImpl(url, {
        headers: { Authorization: apiKey, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(requestTimeout)]),
      });
      httpStatus = response.status;
      if (!response.ok) {
        wait = retryAfter(response.headers.get('retry-after'), now());
        throw new Error('Provider HTTP error');
      }
      const payload = await response.json();
      if (!Array.isArray(payload?.data) || payload.meta?.next_cursor != null) {
        throw new Error('Incomplete provider response');
      }
      if (signal.aborted) return null;
      const checkedAt = now();
      const updates = payload.data.map(value => normalizeBallDontLieGame(league, value)).filter(Boolean);
      schedule.failures = 0;
      return { league, status: 'ok', updates, checkedAt };
    } catch {
      if (signal.aborted) return null;
      const checkedAt = now();
      schedule.failures = Math.min(8, schedule.failures + 1);
      const backoff = Math.min(maxBackoff, pollInterval * 2 ** schedule.failures);
      const authBackoff = httpStatus === 401 || httpStatus === 403 ? 5 * 60_000 : 0;
      schedule.next = checkedAt + Math.max(wait, backoff, authBackoff);
      if (httpStatus === 429) rateLimitedUntil = Math.max(rateLimitedUntil, schedule.next);
      // Keep the API key, URL, headers and raw error body out of published status.
      return { league, status: 'unavailable', updates: [], checkedAt };
    }
  }

  async function poll(onResult = () => {}, requested = leagueNames) {
    const checkedAt = now();
    const available = leagueNames.filter(league => requested.includes(league));
    if (!apiKey) {
      const results = available.filter(league => !reportedUnconfigured.has(league))
        .map(league => ({ league, status: 'unconfigured', updates: [], checkedAt }));
      results.forEach(({ league }) => reportedUnconfigured.add(league));
      results.forEach(result => onResult(result));
      return results;
    }

    if (batch || checkedAt < rateLimitedUntil) return [];
    const due = available.filter(league => schedules.get(league).next <= checkedAt);
    if (!due.length) return [];
    const abort = new AbortController();
    batch = abort;
    try {
      const results = await Promise.all(due.map(async league => {
        const result = await fetchLeague(league, checkedAt, abort.signal);
        if (result && !abort.signal.aborted) onResult(result);
        return result;
      }));
      return abort.signal.aborted ? [] : results.filter(Boolean);
    } finally {
      if (batch === abort) batch = undefined;
    }
  }

  function stop() {
    batch?.abort();
    batch = undefined;
    reportedUnconfigured.clear();
  }

  return { poll, stop };
}
