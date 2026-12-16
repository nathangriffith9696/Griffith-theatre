const waitMs = 15_000;
const tapLifetimeMs = 5 * 60_000;
const validScore = value => Number.isSafeInteger(value) && value >= 0 && value <= 999;
const retry = message => ({ status: 'retry', message });
const tapAgain = 'Tap again when the scoreboard on your TV changes.';

export function createTvSyncSession(getContext, applyDelay, clock = Date.now) {
  let contextKey;
  let tap;
  let samples = [];
  let lastResult = { status: 'idle' };

  function match(scores, away, home) {
    const matching = scores.filter(score => score.away === away && score.home === home);
    if (matching.length > 1 || matching[0]?.corrected) return { ambiguous: true };
    return { observation: matching[0] };
  }

  function resolve(scores, now) {
    if (tap?.deadline !== undefined) {
      const { observation, ambiguous } = match(scores, tap.away, tap.home);
      const latest = scores.at(-1);
      if (observation && observation.at >= tap.at - tapLifetimeMs && observation.at <= tap.deadline) {
        if (!samples.some(sample => sample.observation === observation)) {
          samples.push({ observation, delay: (tap.at - observation.at) / 1000 });
          samples = samples.slice(-3);
        }
        tap = undefined;
        lastResult = { status: 'matched' };
      } else if (ambiguous || observation || now >= tap.deadline ||
          (latest && (latest.away > tap.away || latest.home > tap.home))) {
        tap = undefined;
        lastResult = retry((ambiguous ? 'A score correction made this sample ambiguous. ' :
          'The feed did not report that exact score in time. ') + tapAgain);
      } else {
        lastResult = { status: 'pending' };
      }
    }
    samples = samples.filter(({ observation }) =>
      match(scores, observation.away, observation.home).observation === observation);
    if (lastResult.status !== 'matched') return lastResult;
    if (!samples.length) {
      lastResult = retry('A score correction invalidated the estimate. ' + tapAgain);
      return lastResult;
    }
    const sorted = samples.map(sample => sample.delay).sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    const seconds = Math.round(median * 10) / 10;
    return { status: 'suggested', seconds, delay: Math.max(0, Math.min(180, seconds)),
      sampleCount: samples.length, feedBehind: samples.at(-1).delay < 0 };
  }

  return (request) => {
    const now = clock();
    const context = getContext();
    if (contextKey !== context?.key) {
      const changed = contextKey !== undefined;
      contextKey = context?.key;
      tap = undefined;
      samples = [];
      lastResult = changed ? retry('The watched game or score feed changed. ' + tapAgain) : { status: 'idle' };
    }
    if (!context || context.gameId !== request?.gameId) return retry('Choose the game you’re watching first.');
    switch (request.action) {
      case 'tap':
        if (!Number.isFinite(request.at) || Math.abs(request.at - now) > 10_000) {
          return retry('The remote clock is catching up. ' + tapAgain);
        }
        tap = { at: request.at };
        lastResult = { status: 'enter' };
        return lastResult;
      case 'score':
        if (!tap || tap.deadline !== undefined || now - tap.at > tapLifetimeMs) return retry(tapAgain);
        if (!validScore(request.away) || !validScore(request.home)) return retry('Enter both scores from your TV. ' + tapAgain);
        Object.assign(tap, { away: request.away, home: request.home, deadline: now + waitMs });
        return resolve(context.scores, now);
      case 'status':
        return resolve(context.scores, now);
      case 'apply': {
        const result = resolve(context.scores, now);
        if (result.status !== 'suggested' || result.delay !== request.delay) {
          return result.status === 'suggested' ? result : retry('Take a new sample before applying a delay.');
        }
        return applyDelay(result.delay, now) ? { ...result, applied: true } : retry('Could not apply the delay. ' + tapAgain);
      }
      default:
        return retry(tapAgain);
    }
  };
}
