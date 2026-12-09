import { createSportsHistory } from './sports-history.mjs';
import { replayFrames } from './sports-replay.mjs';

/** Historical observations live only on the server. State packets carry the released projection. */
export function createSportsRuntime(provider, publish, clock = Date.now) {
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

  function setSource(source, now) {
    if (source === activeSource) return;
    generation++;
    if (activeSource === 'live') provider?.stop?.();
    activeSource = source;
    history = createSportsHistory();
    lastPoll = -Infinity;
    cursor = 0;
    replayTime = 0;
    lastTick = now;
    replayPlaying = false;
    replaySpeed = 1;
    if (source === 'replay') advanceReplay(now);
    if (source === 'live') {
      const status = provider ? 'loading' : 'unconfigured';
      for (const league of ['NFL', 'NBA']) history.markLeague(league, status);
    }
    clearInterval(timer);
    if (source === 'live' || source === 'replay') {
      timer = setInterval(tick, 250);
      timer.unref();
    }
  }

  function advanceReplay(now) {
    while (cursor < replayFrames.length && replayFrames[cursor].at <= replayTime) {
      history.ingest(replayFrames[cursor].updates, now);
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
      const receive = ({ league, status, updates, checkedAt }) => {
        if (requestedGeneration !== generation || delivered.has(league)) return;
        delivered.add(league);
        history.markLeague(league, status, checkedAt);
        if (status === 'ok') {
          history.ingest(updates, checkedAt ?? clock());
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
    if (activeSource === 'live') void poll(now);
    publish(now);
  }

  function project(sports, delay, now) {
    const watchedId = sports.follow ? sports.gameId ?? sports.watchedId : sports.watchedId;
    return history.project({ watchedId, delay, now, pinnedIds: [sports.gameId, ...Object.values(sports.assignments).map(({ gameId }) => gameId)] });
  }

  return {
    setSource, project, replay,
    replaySettings: () => ({ playing: replayPlaying, speed: replaySpeed }),
    close: () => setSource(undefined, clock()),
  };
}
