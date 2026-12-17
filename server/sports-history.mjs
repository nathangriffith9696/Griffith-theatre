import { nbaScoreStory } from '../lib/nba-score-story.ts';

const historyWindowMs = 30 * 60_000;
const maxObservations = 720;
const inactiveRetentionMs = 24 * 60 * 60_000;
const footballPlayHoldMs = 1250;
const selectable = ({ game, status }) => status === 'active' ||
  (status === 'upcoming' && game.league === 'NBA' && /^\d{10}$/.test(game.id));

export function createSportsHistory() {
  const games = new Map();
  const leagues = {};
  const activeByLeague = new Map();
  let pinned = new Set();
  let scoreFeedVersion = 0;
  let watchedProjection;

  function markLeague(league, status, checkedAt, { scoreSource, primaryError, liveGames } = {}) {
    leagues[league] = { status, ...(checkedAt === undefined ? {} : { checkedAt }),
      ...(scoreSource ? { scoreSource } : {}), ...(primaryError ? { primaryError } : {}),
      ...(liveGames === undefined ? {} : { liveGames }) };
  }

  function setActive(league, updates) {
    activeByLeague.set(league, new Set(updates.filter(({ status }) => status !== 'final').map(({ game }) => game.id)));
  }

  function ingest(updates, now = Date.now(), provider) {
    for (const [id, entry] of games) {
      if (!pinned.has(id) && now - entry.lastSeen > inactiveRetentionMs) games.delete(id);
    }
    for (const update of updates) {
      // Treat matchup metadata as public for selection, including while its score is held.
      const game = { ...update.game, openingScore: [0, 0] };
      const normalized = { ...update, game };
      const signature = JSON.stringify(normalized);
      const entry = games.get(game.id) ?? { history: [], margin: [] };
      entry.lastSeen = now;
      if (provider && (game.league === 'NBA' || game.league === 'NFL')) {
        const source = update.scoreSource ?? provider;
        if (entry.scoreFeed?.source !== source) {
          entry.scoreFeed = { source, version: ++scoreFeedVersion, scores: [] };
        }
        const { awayScore, homeScore } = update;
        const scores = entry.scoreFeed.scores;
        const previousScore = scores.at(-1);
        if (update.status !== 'upcoming' && Number.isInteger(awayScore) && Number.isInteger(homeScore)) {
          const changed = !previousScore || previousScore.away !== awayScore || previousScore.home !== homeScore;
          if (changed) {
            const corrected = Boolean(update.correction || (previousScore &&
              (awayScore < previousScore.away || homeScore < previousScore.home)));
            if (corrected) {
              if (update.correction && previousScore) previousScore.corrected = true;
              for (const score of scores) {
                if (score.away > awayScore || score.home > homeScore) score.corrected = true;
              }
            }
            scores.push({ away: awayScore, home: homeScore, at: now, corrected });
            if (scores.length > maxObservations) scores.shift();
          }
        }
      }
      if (signature === entry.signature) continue;
      entry.signature = signature;
      entry.update = normalized;
      const previous = entry.history.at(-1);
      // Multiple confirmed football situations can share one provider receipt.
      // Keep their real receipt time for spoilers, and give each marker time to settle.
      const showAt = previous && (previous.showAt > previous.receivedAt ||
        (previous.receivedAt === now && previous.update.football && normalized.football))
        ? Math.max(now, previous.showAt + footballPlayHoldMs) : now;
      if (update.scoreSource) {
        const scoreSignature = JSON.stringify([update.scoreSource, update.awayScore, update.homeScore, update.period, update.stats]);
        if (entry.scoreSignature !== scoreSignature) {
          entry.scoreSignature = scoreSignature;
          entry.scoreUpdatedAt = update.status === 'upcoming' ? undefined : now;
        }
      }
      entry.history.push({ receivedAt: now, showAt, update: normalized, scoreUpdatedAt: entry.scoreUpdatedAt });
      if (game.league === 'NBA' && update.status === 'active') {
        const scores = entry.nbaScores ??= [];
        const previous = scores.at(-1);
        const { status, awayScore, homeScore, correction } = update;
        if (correction || !previous || previous.awayScore !== awayScore || previous.homeScore !== homeScore) {
          // Preserve compact score evidence for a long viewing session after full snapshots expire.
          scores.push({ receivedAt: now, status, awayScore, homeScore, correction });
          if (scores.length > maxObservations) scores.shift();
        }
      }
      if (game.sport === 'basketball' && update.status !== 'upcoming' &&
        update.awayScore !== null && update.homeScore !== null) {
        const value = update.homeScore - update.awayScore;
        if (!entry.margin.length) entry.marginStartPeriod = update.period;
        if (entry.margin.at(-1)?.value !== value) entry.margin.push({ at: now, value });
      }

      const cutoff = now - historyWindowMs;
      while (entry.history.length > 1 && (entry.history[1].receivedAt <= cutoff || entry.history.length > maxObservations)) {
        entry.history.shift();
      }
      games.set(game.id, entry);
    }
  }

  function project({ watchedId, delay = 0, now = Date.now(), pinnedIds = [], storyId, storyTunedAt, storyTuneDelay } = {}) {
    if (watchedProjection?.id !== watchedId) watchedProjection = undefined;
    pinned = new Set([watchedId, ...pinnedIds]);
    const choices = [];
    const visible = Object.create(null);
    for (const [id, entry] of games) {
      const heldFor = id === watchedId ? delay * 1000 : 0;
      const prior = id === watchedId ? watchedProjection : undefined;
      // A longer delay holds the displayed frame until the new cutoff catches up.
      const cutoff = Math.max(now - heldFor, prior?.observation.showAt ?? -Infinity);
      const observation = cutoff > now - heldFor ? prior.observation
        : entry.history.findLast(({ showAt }) => showAt <= cutoff);
      const releasedAt = observation === undefined ? null
        : observation === prior?.observation ? prior.releasedAt
        : prior && heldFor < prior.heldFor ? now : observation.showAt + heldFor;
      if (id === watchedId && observation) watchedProjection = { id, observation, releasedAt, heldFor };
      const update = observation?.update ?? null;
      const game = entry.update.game;
      const listed = activeByLeague.get(game.league)?.has(id);
      const stale = leagues[game.league]?.status === 'unavailable' ||
        (entry.update.status !== 'final' && (listed === false ||
          (listed !== undefined && now - entry.lastSeen > 120_000)));
      if (id === watchedId
        ? selectable(update ?? entry.history[0].update)
        : selectable(entry.update) && listed !== false) choices.push(game);

      const margin = entry.margin.filter(({ at }) => at <= cutoff);
      let story;
      if (id === storyId && storyTunedAt !== undefined && update?.game.league === 'NBA') {
        // Keep only the first score the viewer could see when tuning in and newer releases.
        // The latest eligible score is the same one used by the scoreboard.
        const tuneCutoff = storyTunedAt - (storyTuneDelay ?? heldFor / 1000) * 1000;
        const scores = entry.nbaScores ?? [];
        const baseline = scores.findLastIndex(({ receivedAt }) => receivedAt <= tuneCutoff);
        const releasedScores = scores.slice(Math.max(0, baseline)).filter(({ receivedAt }) => receivedAt <= cutoff);
        story = nbaScoreStory(update, releasedScores);
      }
      visible[id] = {
        game, update, stale,
        receivedAt: observation?.receivedAt ?? null,
        releasedAt,
        ...(observation?.scoreUpdatedAt === undefined ? {} : { scoreUpdatedAt: observation.scoreUpdatedAt }),
        margin,
        ...(story ? { nbaScoreStory: story } : {}),
        ...(margin.length ? { marginStartPeriod: entry.marginStartPeriod } : {}),
      };
    }
    return { leagues: { ...leagues }, choices, games: visible };
  }

  return { ingest, markLeague, setActive, project, scoreFeed: id => games.get(id)?.scoreFeed };
}
