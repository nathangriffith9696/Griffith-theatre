import { createSportsHistory } from './sports-history.mjs';
import { replayFrames } from './sports-replay.mjs';

/** Historical observations live only on the server. State packets carry the released projection. */
export function createSportsRuntime(provider, publish, clock = Date.now, nflMeta) {
  let history = createSportsHistory();
  let activeSource;
  let cursor = 0;
  let replayTime = 0;
  let lastTick = 0;
  let lastPoll = -Infinity;
  let polling = false;
  let timer;
  let generation = 0;
  let replayPlaying = false;
  let replaySpeed = 1;
  let storyGameId;
  let storyDelay;
  let storyTunedAt;
  let diagnosticGame;
  let diagnosticDelay = 0;
  let diagnosticOwnsGame = false;
  let syncGameId;
  let syncGameLeague;
  let syncVersion = 0;
  let nbaScoreProvider;

  function setSource(source, now) {
    if (source === activeSource) return;
    generation++;
    if (activeSource === 'live') provider?.stop?.();
    nflMeta?.stop();
    diagnosticGame = undefined;
    diagnosticOwnsGame = false;
    activeSource = source;
    syncGameId = undefined;
    syncGameLeague = undefined;
    nbaScoreProvider = undefined;
    syncVersion++;
    storyGameId = undefined;
    storyTunedAt = undefined;
    history = createSportsHistory();
    lastPoll = -Infinity;
    cursor = 0;
    replayTime = 0;
    lastTick = now;
    replayPlaying = false;
    replaySpeed = 1;
    if (source === 'replay') advanceReplay(now);
    if (source === 'live') {
      markLiveAvailability();
    }
    clearInterval(timer);
    if (source === 'live' || source === 'replay') {
      timer = setInterval(tick, 250);
      timer.unref();
    }
  }

  function markLiveAvailability() {
    for (const league of ['NFL', 'NBA']) {
      const configured = provider && (provider.configured?.(league) ?? true);
      history.markLeague(league, configured ? 'loading' : 'unconfigured');
    }
  }

  function providerChanged() {
    if (activeSource !== 'live') return;
    generation++;
    syncVersion++;
    lastPoll = -Infinity;
    markLiveAvailability();
    tick();
  }

  function advanceReplay(now) {
    while (cursor < replayFrames.length && replayFrames[cursor].at <= replayTime) {
      history.ingest(replayFrames[cursor].updates, now, 'replay');
      cursor++;
    }
    if (cursor === replayFrames.length) replayPlaying = false;
  }

  function updateReplayClock(now) {
    if (replayPlaying) {
      replayTime += Math.max(0, now - lastTick) * replaySpeed;
      advanceReplay(now);
    }
    lastTick = now;
  }

  function replay(action, speed, now) {
    updateReplayClock(now);
    if (action === 'next' && cursor < replayFrames.length) {
      replayPlaying = false;
      replayTime = replayFrames[cursor].at;
      advanceReplay(now);
    } else if (action === 'play') {
      replayPlaying = cursor < replayFrames.length;
    } else if (action === 'pause') {
      replayPlaying = false;
    } else if (action === 'speed') {
      replaySpeed = speed;
    }
  }

  async function poll(now) {
    if (!provider || polling || now - lastPoll < 5000) return;
    polling = true;
    lastPoll = now;
    const requestedGeneration = generation;
    try {
      const delivered = new Set();
      const receive = ({ league, status, updates, checkedAt, receivedAt, scoreSource, primaryError }) => {
        if (requestedGeneration !== generation || delivered.has(league)) return;
        delivered.add(league);
        history.markLeague(league, status, checkedAt, {
          scoreSource, primaryError,
          liveGames: league === 'NBA' && status === 'ok' ? updates.filter(update => update.status === 'active').length : undefined,
        });
        if (status === 'ok') {
          if (league === 'NBA') nbaScoreProvider = scoreSource;
          history.ingest(updates.filter(({ game }) =>
            !diagnosticOwnsGame || nflMeta.status !== 'tracking' || game.id !== diagnosticGame?.id),
          receivedAt ?? checkedAt ?? clock(), scoreSource ?? 'balldontlie');
          history.setActive(league, updates);
        }
        publish(clock());
      };
      const results = await provider.poll(receive);
      results.forEach(receive);
    } catch {
      if (requestedGeneration !== generation) return;
      for (const league of ['NFL', 'NBA']) history.markLeague(league, 'unavailable', clock());
    } finally {
      polling = false;
      if (requestedGeneration === generation) publish(clock());
    }
  }

  function tick() {
    const now = clock();
    if (activeSource === 'replay') updateReplayClock(now);
    if (activeSource === 'live') {
      void poll(now);
      if (diagnosticGame) {
        const game = diagnosticGame;
        void nflMeta.poll(diagnosticDelay, (score, football, receivedAt) => {
          if (diagnosticGame !== game || activeSource !== 'live') return;
          diagnosticOwnsGame = true;
          const status = score.phase === 'post' ? 'final' : 'active';
          history.ingest([{
            game, status, football,
            clock: status === 'active' ? score.clock : null,
            period: status === 'active' && score.period > 0
              ? (score.period > 4 ? 'OT' : 'Q' + score.period) : null,
            awayScore: score.away_team.score, homeScore: score.home_team.score,
          }], receivedAt, 'nflmeta');
          publish(clock());
        });
      }
    }
    publish(now);
  }

  function project(sports, delay, now) {
    const watchedId = sports.follow ? sports.gameId : sports.watchedId;
    if (watchedId !== syncGameId) {
      syncGameId = watchedId;
      syncVersion++;
    }
    const tableGame = activeSource === 'live' ? (sports.follow ? sports.gameId : sports.assignments.table.gameId) : undefined;
    const tableDelay = tableGame && tableGame === watchedId ? delay : 0;
    if (tableGame !== storyGameId || tableDelay !== storyDelay) {
      storyGameId = tableGame;
      storyDelay = tableDelay;
      storyTunedAt = now;
    }
    const feed = history.project({
      watchedId, delay, now, storyId: storyGameId, storyTunedAt,
      pinnedIds: [sports.gameId, ...Object.values(sports.assignments).map(({ gameId }) => gameId)],
    });
    syncGameLeague = watchedId ? feed.games[watchedId]?.game.league : undefined;
    if (activeSource === 'live') provider?.watch?.(watchedId, watchedId ? feed.games[watchedId]?.game : undefined);
    const selected = activeSource === 'live' && watchedId ? feed.games[watchedId]?.game : undefined;
    const watched = nflMeta && selected?.league === 'NFL' ? selected : undefined;
    if (watched?.id !== diagnosticGame?.id || watched?.kickoffAt !== diagnosticGame?.kickoffAt ||
        watched?.home.code !== diagnosticGame?.home.code || watched?.away.code !== diagnosticGame?.away.code) {
      diagnosticGame = watched;
      diagnosticOwnsGame = false;
      nflMeta?.select(watched);
    }
    diagnosticDelay = delay;
    return watched && nflMeta.status ? { ...feed, nflMetaStatus: nflMeta.status } : feed;
  }

  return {
    setSource, project, replay, providerChanged,
    syncContext() {
      if (!syncGameId) return null;
      const feed = history.scoreFeed(syncGameId);
      const provider = syncGameLeague === 'NBA' ? nbaScoreProvider : undefined;
      const scores = provider && feed?.source !== provider ? [] : feed?.scores ?? [];
      return { gameId: syncGameId, key: syncVersion + ':' + (feed?.version ?? 0) + ':' + (provider ?? ''), scores };
    },
    replaySettings: () => ({ playing: replayPlaying, speed: replaySpeed }),
    close: () => setSource(undefined, clock()),
  };
}
