import { movieCatalog } from '../lib/entertainment.ts';
import { cinemaLobbyRefreshInterval } from '../lib/cinema.ts';

const demo = movieCatalog.map(movie => ({ ...movie, source: 'demo' }));
const api = 'https://api.themoviedb.org/3';
const lobbyPaths = [
  '/movie/popular?language=en-US',
  ...[['1970-01-01', '1999-12-31'], ['2000-01-01', '2019-12-31']].map(([start, end]) =>
    '/discover/movie?language=en-US&sort_by=popularity.desc&include_adult=false&vote_count.gte=300' +
    '&primary_release_date.gte=' + start + '&primary_release_date.lte=' + end),
];

function movieFromApi(row, size = 'w780') {
  if (!Number.isSafeInteger(row?.id) || row.id < 1 || typeof row.title !== 'string' || !row.title.trim()) return null;
  const year = /^\d{4}-/.test(row.release_date ?? '') ? Number(row.release_date.slice(0, 4)) : null;
  const poster = /^\/[a-zA-Z0-9_.-]+\.jpg$/i.test(row.poster_path ?? '')
    ? `https://image.tmdb.org/t/p/${size}${row.poster_path}` : undefined;
  return {
    id: 'tmdb-' + row.id, title: row.title.trim().slice(0, 160), year,
    duration: Number.isInteger(row.runtime) && row.runtime > 0 && row.runtime <= 1440 ? row.runtime * 60 : null,
    poster, source: 'tmdb',
  };
}

export function createCinemaCatalog({ token, fetchImpl = fetch } = {}) {
  const key = token?.trim();
  const cache = new Map();
  const requests = new Map();
  const selected = new Map();

  async function fetchCached(path) {
    const cached = cache.get(path);
    if (cached && Date.now() - cached.at < cinemaLobbyRefreshInterval) return cached.value;
    if (requests.has(path)) return requests.get(path);
    const pending = (async () => {
      const response = await fetchImpl(api + path, {
        headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
        redirect: 'error', signal: AbortSignal.timeout(6500),
      });
      if (!response.ok) throw new Error('TMDB request unsuccessful');
      const value = await response.json();
      if (cache.size >= 160) cache.delete(cache.keys().next().value);
      cache.set(path, { at: Date.now(), value });
      return value;
    })();
    requests.set(path, pending);
    try { return await pending; } finally { requests.delete(path); }
  }

  async function lobbyMovies() {
    const groups = await Promise.allSettled(lobbyPaths.map(async path => {
      const data = await fetchCached(path);
      if (!Array.isArray(data.results)) throw new Error('Invalid catalog response');
      return data.results.filter(row => row?.adult !== true)
        .map(row => movieFromApi(row)).filter(movie => movie?.poster);
    }));
    const movies = new Map();
    for (const group of groups) {
      if (group.status !== 'fulfilled') continue;
      let added = 0;
      for (const movie of group.value) {
        if (movies.has(movie.id)) continue;
        movies.set(movie.id, movie);
        if (++added === 18) break;
      }
    }
    return [...movies.values()];
  }

  const findMovie = id => selected.get(id) ?? demo.find(movie => movie.id === id);
  async function handle(request, response) {
    const url = new URL(request.url, 'http://localhost');
    if (!url.pathname.startsWith('/api/cinema/')) return false;
    function reply(code, body) {
      response.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(body));
      return true;
    }
    if (request.method !== 'GET') return reply(405, { error: 'Method not allowed.' });
    const detail = /^\/api\/cinema\/movie\/(tmdb-(\d{1,10}))$/.exec(url.pathname);
    if (detail) {
      if (!key) return reply(503, { error: 'TMDB is not configured.' });
      try {
        const movie = movieFromApi(await fetchCached('/movie/' + detail[2] + '?language=en-US'));
        if (!movie || movie.id !== detail[1]) return reply(404, { error: 'Movie not found.' });
        if (selected.size >= 160) selected.delete(selected.keys().next().value);
        selected.set(movie.id, movie);
        return reply(200, { movie });
      } catch {
        return reply(503, { error: 'Movie details are temporarily unavailable. Try again or choose a demo title.' });
      }
    }
    const lobby = url.pathname === '/api/cinema/lobby';
    if (!lobby && url.pathname !== '/api/cinema/search') return reply(404, { error: 'Cinema route not found.' });
    const query = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
    const matches = demo.filter(movie => lobby || (movie.title + ' ' + movie.year).toLowerCase().includes(query.toLowerCase()));
    if (!key) return reply(200, { movies: matches, status: 'demo' });
    if (lobby) {
      const movies = await lobbyMovies();
      return reply(200, {
        movies: movies.length < 2 ? [...movies, ...demo] : movies,
        status: movies.length ? 'tmdb' : 'unavailable',
      });
    }
    if (!lobby && query.length < 2) return reply(200, { movies: [], status: 'tmdb' });
    try {
      const path = '/search/movie?language=en-US&include_adult=false&query=' + encodeURIComponent(query);
      const data = await fetchCached(path);
      if (!Array.isArray(data.results)) throw new Error('Invalid catalog response');
      const movies = data.results.filter(row => row?.adult !== true)
        .map(row => movieFromApi(row, 'w185')).filter(Boolean).slice(0, 18);
      return reply(200, { movies, status: 'tmdb' });
    } catch {
      return reply(200, { movies: matches, status: 'unavailable' });
    }
  }

  return { findMovie, handle };
}
