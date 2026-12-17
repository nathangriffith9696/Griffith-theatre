import { randomInt, randomUUID } from 'node:crypto';
import { boardColors, initialState, modes, pieceColors, screens } from '../lib/theatre.ts';
import { movieCatalog, musicTracks } from '../lib/entertainment.ts';
import { replaySpeeds } from '../lib/live-sports.ts';
import { createSportsRuntime } from './sports-runtime.mjs';
import { getGame } from '../lib/sports.ts';
import { isSportsThemeChoice, isTeamId, TEAMS } from '../lib/sports-branding.ts';
import { mediaItem } from './media.mjs';

const presentations = ['full', 'subtle', 'focus'];
const rotations = [0, 90, 180, 270];
const views = ['visual', 'score', 'stats', 'league'];
const own = (object, key) => Object.hasOwn(object, key);
const isObject = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const elapsed = (item, now) => item.offset + (item.playing ? (now - item.startedAt) / 1000 : 0);
const text = (value, limit) => typeof value === 'string' && value.trim().length <= limit ? value.trim() : '';

class InvalidCommand extends Error {}

function requireValue(condition, message) {
  if (!condition) throw new InvalidCommand(message);
}

function nextNewYear(now, timeZone) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone, calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
  });
  const fields = (time) => Object.fromEntries(format.formatToParts(time).map(({ type, value }) => [type, Number(value)]));
  const year = fields(now).year + 1;
  const desired = Date.UTC(year, 0, 1);
  let target = desired;
  for (let attempt = 0; attempt < 2; attempt++) {
    const local = fields(target);
    const represented = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
    target += desired - represented;
  }
  return target;
}

function updateSettings(settings, command) {
  if (own(command, 'rotation')) {
    const rotation = command.rotation;
    requireValue(isObject(rotation) && screens.includes(rotation.screen) && rotations.includes(rotation.degrees), 'Choose a screen and a supported rotation.');
    settings.rotation[rotation.screen] = rotation.degrees;
  }
  if (own(command, 'presentation')) {
    requireValue(presentations.includes(command.presentation), 'Choose a presentation mode.');
    settings.presentation = command.presentation;
  }
  if (own(command, 'broadcastDelay')) {
    requireValue(!own(command, 'adjustBroadcastDelay'), 'Choose either a new delay or a five-second adjustment.');
    requireValue(Number.isFinite(command.broadcastDelay) && command.broadcastDelay >= 0 && command.broadcastDelay <= 180, 'Enter a broadcast delay from 0 to 180 seconds.');
    settings.broadcastDelay = command.broadcastDelay;
  }
  if (own(command, 'adjustBroadcastDelay')) {
    const adjustment = command.adjustBroadcastDelay;
    requireValue(adjustment === 5 || adjustment === -5, 'Adjust the broadcast delay by five seconds.');
    settings.broadcastDelay = Math.max(0, Math.min(180, settings.broadcastDelay + adjustment));
  }
  if (own(command, 'favoriteTeams')) {
    const favorites = command.favoriteTeams;
    requireValue(Array.isArray(favorites) && favorites.length <= TEAMS.length && favorites.every(isTeamId), 'Choose favorite teams from the sports catalog.');
    settings.favoriteTeams = [...new Set(favorites)];
  }
  if (own(command, 'favoriteTeam')) {
    const favorite = command.favoriteTeam;
    requireValue(isObject(favorite) && isTeamId(favorite.id) && typeof favorite.enabled === 'boolean',
      'Choose a favorite team from the sports catalog.');
    const favorites = new Set(settings.favoriteTeams);
    if (favorite.enabled) favorites.add(favorite.id);
    else favorites.delete(favorite.id);
    settings.favoriteTeams = [...favorites];
  }
  if (own(command, 'sportsTheme')) {
    const sportsTheme = command.sportsTheme;
    requireValue(isObject(sportsTheme) && screens.includes(sportsTheme.screen) &&
      isSportsThemeChoice(sportsTheme.theme), 'Choose a display and a sports theme.');
    settings.sportsThemes[sportsTheme.screen] = sportsTheme.theme;
  }
}

function updateSports(sports, command, now) {
  const tableGame = () => sports.follow ? sports.gameId : sports.assignments.table.gameId;
  const previousTableGame = tableGame();
  const isGame = (id) => id === null || (sports.source === 'simulation'
    ? Boolean(getGame(id))
    : sports.feed.choices.some((game) => game.id === id));
  if (own(command, 'watchedId')) {
    requireValue(isGame(command.watchedId), 'Choose an available matchup for the main TV.');
    sports.watchedId = command.watchedId;
  }
  if (own(command, 'follow')) {
    requireValue(typeof command.follow === 'boolean', 'Choose Follow Game or Custom.');
    if (sports.source !== 'simulation' && sports.follow && !command.follow && !own(command, 'watchedId')) {
      sports.watchedId = sports.gameId ?? sports.watchedId;
    }
    sports.follow = command.follow;
  }
  if (own(command, 'gameId')) {
    requireValue(isGame(command.gameId), 'Choose an available matchup.');
    if (sports.gameId !== command.gameId) sports.startedAt = now;
    sports.gameId = command.gameId;
  }
  if (own(command, 'assignment')) {
    const assignment = command.assignment;
    requireValue(isObject(assignment) && screens.includes(assignment.screen), 'Choose a display.');
    const { screen } = assignment;
    const current = sports.assignments[screen];
    const gameId = own(assignment, 'gameId') ? assignment.gameId : current.gameId;
    const view = own(assignment, 'view') ? assignment.view : current.view;
    requireValue(views.includes(view) && (!own(assignment, 'gameId') || isGame(gameId)), 'Choose a view and an available matchup.');
    if (!Object.values(sports.assignments).some((current) => current.gameId) && gameId && !sports.gameId) sports.startedAt = now;
    sports.assignments[screen] = { gameId, view };
  }
  const nextTableGame = tableGame();
  if (previousTableGame !== nextTableGame) sports.shotFilter = 'all';
  if (own(command, 'shotFilter')) {
    const released = sports.feed.games[nextTableGame];
    requireValue(sports.source !== 'simulation' && released?.game.league === 'NBA', 'Choose an NBA game for the coffee table first.');
    const filter = command.shotFilter;
    const playerId = typeof filter === 'string' && filter.startsWith('player:') ? filter.slice(7) : null;
    const update = released.update;
    const playerAvailable = playerId && (
      update?.nbaBox?.away.players.some(({ id }) => id === playerId) ||
      update?.nbaBox?.home.players.some(({ id }) => id === playerId) ||
      update?.shots?.some((shot) => shot.playerId === playerId)
    );
    requireValue(['all', 'away', 'home'].includes(filter) || playerAvailable, 'Choose a team or a player shown for this game.');
    sports.shotFilter = filter;
  }
}

function updateCinema(cinema, command, now, findMovie) {
  const movieId = own(command, 'movieId') ? command.movieId : cinema.movieId;
  if (movieId === null && own(command, 'movieId')) {
    Object.assign(cinema, initialState(now).cinema);
    return;
  }
  const changedMovie = movieId !== cinema.movieId;
  const movie = changedMovie ? findMovie(movieId) : cinema.movie;
  requireValue(movie, 'Choose an available movie.');
  if (own(command, 'playing')) requireValue(typeof command.playing === 'boolean', 'Choose whether playback is active.');
  if (own(command, 'runtime')) {
    requireValue(Number.isInteger(command.runtime) && command.runtime > 0 && command.runtime <= 86400, 'Enter a runtime between one second and 24 hours.');
  }
  const runtime = command.runtime ?? (changedMovie ? movie.duration : cinema.runtime);
  const current = changedMovie ? 0 : Math.min(cinema.runtime ?? Infinity, elapsed(cinema, now));
  const offset = own(command, 'offset') ? command.offset : current;
  requireValue(Number.isFinite(offset) && offset >= 0, 'Enter a valid playback position.');
  const playing = command.playing ?? (!changedMovie && cinema.playing && current < (cinema.runtime ?? Infinity));
  requireValue(!playing || runtime !== null, 'Set the movie runtime before starting.');
  cinema.movieId = movieId;
  cinema.movie = movie;
  cinema.runtime = runtime;
  cinema.hasStarted = playing || (!changedMovie && cinema.hasStarted);
  cinema.offset = Math.min(offset, runtime ?? Infinity);
  cinema.playing = playing && cinema.offset < runtime;
  cinema.startedAt = now;
}

function updateGame(game, command, now) {
  if (command.action === 'start') {
    const names = Array.isArray(command.names) ? command.names.map((name) => text(name, 24)) : [];
    requireValue(names.length >= 2 && names.length <= 6 && names.every(Boolean) &&
      new Set(names.map((name) => name.toLowerCase())).size === names.length, 'Enter 2 to 6 distinct player names, up to 24 characters each.');
    Object.assign(game, initialState(now).game, { players: names.map((name) => ({ name, position: 0 })) });
    return;
  }
  requireValue(command.action === 'draw' && game.players.length && game.winner === null, 'Start a board game before drawing a card.');
  const color = pieceColors[randomInt(pieceColors.length)];
  const player = game.players[game.turn];
  const next = boardColors.findIndex((tile, index) => index >= player.position && tile === color);
  player.position = next === -1 ? boardColors.length : next + 1;
  game.lastDraw = color;
  if (player.position === boardColors.length) game.winner = game.turn;
  else game.turn = (game.turn + 1) % game.players.length;
}

function pauseMusic(music, now) {
  if (!music.playing) return;
  music.offset = elapsed(music, now);
  music.playing = false;
  music.pausedAt = now;
}

function updateMusic(music, command, now) {
  switch (command.action) {
    case 'play':
      if (!music.playing) {
        music.playing = true;
        music.startedAt = now;
      }
      break;
    case 'pause':
      pauseMusic(music, now);
      break;
    case 'next':
      music.trackIndex = (music.trackIndex + 1) % musicTracks.length;
      music.startedAt = now;
      music.offset = 0;
      if (!music.playing) music.pausedAt = now;
      break;
    case 'remove':
      requireValue(typeof command.id === 'string', 'Choose a request to remove.');
      music.requests = music.requests.filter(({ id }) => id !== command.id);
      break;
    default:
      throw new InvalidCommand('Choose a music action.');
  }
}

function updateAlbum(ambient, command) {
  const album = text(command.album, 80);
  requireValue(album, 'Enter an album name of up to 80 characters.');
  switch (command.action) {
    case 'create':
      if (!ambient.albums.includes(album)) ambient.albums.push(album);
      ambient.album = album;
      break;
    case 'select':
      requireValue(ambient.albums.includes(album), 'Choose an existing album.');
      ambient.album = album;
      break;
    case 'delete':
      requireValue(!ambient.items.some((item) => item.album === album), 'Move or delete the media before deleting its album.');
      ambient.albums = ambient.albums.filter((name) => name !== album);
      if (!ambient.albums.length) ambient.albums.push('Family');
      if (!ambient.albums.includes(ambient.album)) ambient.album = ambient.albums[0];
      break;
    default:
      throw new InvalidCommand('Choose an album action.');
  }
}

export function createController(store, onState, timeZone = 'America/New_York', { liveProvider, nflMeta, findCinemaMovie = id => { const movie = movieCatalog.find(({ id: candidate }) => candidate === id); return movie && { ...movie, source: 'demo' }; } } = {}) {
  // Validate the configured time zone before opening a listener.
  new Intl.DateTimeFormat('en-US', { timeZone });
  let state = initialState();
  const saved = store.get('settings');
  if (saved) {
    state.settings = {
      ...state.settings, ...saved,
      rotation: { ...state.settings.rotation, ...saved.rotation },
      favoriteTeams: Array.isArray(saved.favoriteTeams)
        ? saved.favoriteTeams.filter(isTeamId)
        : state.settings.favoriteTeams,
      sportsThemes: Object.fromEntries(screens.map((screen) => [
        screen, isSportsThemeChoice(saved.sportsThemes?.[screen]) ? saved.sportsThemes[screen] : 'auto',
      ])),
    };
  }
  const ambient = store.get('ambient');
  if (ambient) state.ambient = { ...state.ambient, ...ambient };
  let musicTimer;
  const lastRequests = new Map();

  const runtime = createSportsRuntime(liveProvider, refreshSports, Date.now, nflMeta);
  let lastFeed = '';

  function refreshSports(now) {
    if (state.mode !== 'sports' || state.sports.source === 'simulation') return;
    const feed = runtime.project(state.sports, state.settings.broadcastDelay, now);
    const replay = runtime.replaySettings();
    const signature = JSON.stringify(feed);
    if (signature !== lastFeed || replay.playing !== state.sports.replay.playing) {
      commit({ ...state, sports: { ...state.sports, feed, replay } }, now);
    }
  }

  function snapshot() {
    return { state, serverNow: Date.now() };
  }

  function scheduleMusic() {
    clearTimeout(musicTimer);
    if (state.mode !== 'music' || !state.music.playing) return;

    const remaining = musicTracks[state.music.trackIndex].duration - elapsed(state.music, Date.now());
    musicTimer = setTimeout(() => {
      const next = structuredClone(state);
      const music = next.music;
      const now = Date.now();
      const totalDuration = musicTracks.reduce((duration, track) => duration + track.duration, 0);
      let position = elapsed(music, now) % totalDuration;
      while (position >= musicTracks[music.trackIndex].duration) {
        position -= musicTracks[music.trackIndex].duration;
        music.trackIndex = (music.trackIndex + 1) % musicTracks.length;
      }
      music.offset = position;
      music.startedAt = now;
      commit(next);
    }, Math.max(25, Math.ceil(remaining * 1000)));
    musicTimer.unref();
  }

  function commit(next, now = Date.now()) {
    const source = next.mode === 'sports' ? next.sports.source : undefined;
    runtime.setSource(source, now);
    if (source === 'live' || source === 'replay') {
      next.sports.feed = runtime.project(next.sports, next.settings.broadcastDelay, now);
      next.sports.replay = runtime.replaySettings();
      lastFeed = JSON.stringify(next.sports.feed);
    }
    next.revision = state.revision + 1;
    state = next;
    onState(snapshot());
    scheduleMusic();
  }

  function persistAmbient(next) {
    const { album, albums } = next.ambient;
    store.set('ambient', { album, albums });
  }

  function refreshMedia({ from, to } = {}) {
    const next = structuredClone(state);
    next.ambient.items = store.listMedia().map(mediaItem);
    const albums = next.ambient.albums.filter((name) => name !== from);
    if (to) albums.push(to);
    next.ambient.albums = [...new Set([...albums, ...next.ambient.items.map((item) => item.album)])];
    if (from && next.ambient.album === from) next.ambient.album = to;
    persistAmbient(next);
    commit(next);
  }

  function handle(command, client = 'local', now = Date.now()) {
    try {
      requireValue(isObject(command), 'Unknown theatre command.');
      const next = structuredClone(state);

      switch (command.type) {
        case 'mode':
          requireValue(modes.includes(command.mode), 'Choose a theatre mode.');
          if (next.mode === command.mode) return { ok: true };
          if (next.mode === 'music') pauseMusic(next.music, now);
          next.mode = command.mode;
          if (next.mode === 'cinema') next.cinema = initialState(now).cinema;
          if (next.mode === 'sports') {
            next.sports = initialState(now).sports;
            if (liveProvider && (liveProvider.configured?.() ?? true)) next.sports.source = 'live';
          }
          if (next.mode === 'events' && (!next.events.targetAt || next.events.targetAt <= now)) {
            next.events = { targetAt: nextNewYear(now, timeZone), test: false };
          }
          break;
        case 'settings':
          updateSettings(next.settings, command);
          store.set('settings', next.settings);
          break;
        case 'sports': {
          requireValue(next.mode === 'sports', 'Activate Game Day first.');
          if (own(command, 'source')) {
            requireValue(['simulation', 'live', 'replay'].includes(command.source), 'Choose a Game Day source.');
            if (next.sports.source !== command.source) {
              requireValue(Object.keys(command).every((key) => key === 'type' || key === 'source'), 'Choose the source before assigning games.');
              next.sports = initialState(now).sports;
              next.sports.source = command.source;
              break;
            }
          }
          if (own(command, 'replay')) {
            const replay = command.replay;
            requireValue(next.sports.source === 'replay' && isObject(replay) &&
              ['play', 'pause', 'next', 'speed'].includes(replay.action) &&
              (replay.action !== 'speed' || replaySpeeds.includes(replay.speed)), 'Choose a supported replay action.');
          }
          updateSports(next.sports, command, now);
          if (command.replay) runtime.replay(command.replay.action, command.replay.speed, now);
          break;
        }
        case 'cinema':
          requireValue(next.mode === 'cinema', 'Activate Cinema first.');
          updateCinema(next.cinema, command, now, findCinemaMovie);
          break;
        case 'game':
          updateGame(next.game, command, now);
          break;
        case 'music':
          updateMusic(next.music, command, now);
          break;
        case 'ambient':
          updateAlbum(next.ambient, command);
          persistAmbient(next);
          break;
        case 'events':
          if (command.action === 'cancel') next.events = { targetAt: null, test: false };
          else if (command.action === 'new-year') next.events = { targetAt: nextNewYear(now, timeZone), test: false };
          else {
            const seconds = command.seconds ?? 10;
            requireValue(command.action === 'test' && Number.isFinite(seconds) && seconds >= 1 && seconds <= 300, 'Choose a test countdown of 1 to 300 seconds.');
            next.events = { targetAt: now + seconds * 1000, test: true };
          }
          break;
        case 'request': {
          const song = text(command.song, 100);
          const guest = text(command.guest, 40);
          requireValue(song && guest, 'Enter a song and guest name.');
          requireValue(next.music.requests.length < 50, 'The request queue is full.');
          for (const [address, at] of lastRequests) {
            if (now - at >= 2000) lastRequests.delete(address);
          }
          requireValue(!lastRequests.has(client), 'Wait a moment before requesting another song.');
          next.music.requests.push({ id: randomUUID(), song, guest, at: now });
          lastRequests.set(client, now);
          break;
        }
        default:
          throw new InvalidCommand('Unknown theatre command.');
      }
      commit(next, now);
      return { ok: true };
    } catch (error) {
      if (error instanceof InvalidCommand) return { ok: false, error: error.message };
      console.error('Theatre command failed', error.code ?? error.name);
      return { ok: false, error: 'The command could not be completed.' };
    }
  }

  state.ambient.items = store.listMedia().map(mediaItem);
  state.ambient.albums = [...new Set([...state.ambient.albums, ...state.ambient.items.map((item) => item.album)])];
  function refreshCinemaCatalog() {
    const next = structuredClone(state);
    next.cinema.catalogVersion++;
    commit(next);
  }

  return { snapshot, handle, tvSyncContext: runtime.syncContext, refreshMedia, refreshCinemaCatalog, refreshLiveProvider: runtime.providerChanged, close: () => { clearTimeout(musicTimer); runtime.close(); } };
}
