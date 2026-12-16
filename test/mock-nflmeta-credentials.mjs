import './mock-live-provider.mjs';

const fetchSports = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== 'nflmeta.org') return fetchSports(input, init);
  const key = new Headers(init?.headers).get('X-NFLMeta-Key');
  const error = key === 'fixture-limited' ? 429 : key === 'fixture-outage' ? 503 : key === 'fixture-inactive' ? 402
    : key === 'fixture-nflmeta-key' ? 0 : 401;
  if (error) return Promise.resolve(Response.json({ error: key }, { status: error }));
  const play_number = 10;
  const game_id = 22804;
  const matching = {
    game_id, phase: 'in', kickoff_at: '2026-09-13T17:00:00Z',
    away_team: { abbr: 'CIN', score: 14 }, home_team: { abbr: 'CLE', score: 17 },
  };
  if (url.pathname === '/api/v1/live-scores' && url.searchParams.get('phase') === 'in') {
    const duplicate = game_id => ({
      ...matching, game_id, away_team: { abbr: 'PIT', score: 7 }, home_team: { abbr: 'BAL', score: 28 },
    });
    const data = process.env.GRIFFITH_NFLMETA_GAME === 'active' ? [matching, duplicate(22805), duplicate(22806)] : [];
    return Promise.resolve(Response.json({ data, meta: { available: true, stale: false } }));
  }
  if (url.searchParams.get('game_id') !== '22804') return Promise.resolve(new Response(null, { status: 400 }));
  if (url.pathname === '/api/v1/plays') {
    return Promise.resolve(Response.json({ data: [{ game_id, play_number, play_type: 'rush' }], meta: { has_more: false } }));
  }
  if (url.pathname === '/api/v1/live-scores') {
    return Promise.resolve(Response.json({ data: [{
      ...matching, period: 3, clock: '6:24',
      play_sync: { status: 'matched', last_play_number: play_number },
      situation: { possession_abbr: 'CLE', yardline_100: 76, down: 1, distance: 10, field_position_source: 'situation_text' },
    }], meta: { available: true, stale: false } }));
  }
  return Promise.resolve(new Response(null, { status: 404 }));
};
