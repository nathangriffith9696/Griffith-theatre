import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import test from 'node:test';
import { createController } from '../server/controller.mjs';
import { getGame, simulateGame } from '../lib/sports.ts';
import { leagues, resolveTheme, TEAMS } from '../lib/sports-branding.ts';
import { initialState } from '../lib/theatre.ts';

function controller(timeZone) {
  const database = new Map();
  const store = {
    get: (key) => database.get(key),
    set: (key, value) => database.set(key, structuredClone(value)),
    listMedia: () => [],
  };
  const outcomes = [];
  return { database, outcomes, ...createController(store, (packet) => outcomes.push(packet), timeZone) };
}

test('New Year targets midnight in the configured time zone', (context) => {
  const theatre = controller('America/New_York');
  context.after(theatre.close);
  const beforeMidnight = Date.parse('2026-01-01T04:59:59Z');
  assert.deepEqual(theatre.handle({ type: 'mode', mode: 'events' }, 'local', beforeMidnight), { ok: true });
  assert.equal(theatre.snapshot().state.events.targetAt, Date.parse('2026-01-01T05:00:00Z'));
  const afterMidnight = Date.parse('2026-01-01T05:00:01Z');
  assert.deepEqual(theatre.handle({ type: 'events', action: 'new-year' }, 'local', afterMidnight), { ok: true });
  assert.equal(theatre.snapshot().state.events.targetAt, Date.parse('2027-01-01T05:00:00Z'));
});

test('invalid settings updates leave the saved state and broadcasts intact', (context) => {
  const theatre = controller();
  context.after(theatre.close);
  assert.deepEqual(theatre.handle({ type: 'settings', presentation: 'subtle' }), { ok: true });
  const saved = theatre.database.get('settings');
  const outcome = theatre.handle({ type: 'settings', rotation: { screen: 'left', degrees: 90 }, broadcastDelay: -5 });
  assert.equal(outcome.ok, false);
  assert.equal(theatre.outcomes.length, 1);
  assert.deepEqual(theatre.database.get('settings'), saved);
  assert.deepEqual(theatre.snapshot().state.settings, saved);
});

test('relative broadcast delays accumulate across clients and stop at both limits', (context) => {
  const theatre = controller();
  context.after(theatre.close);
  const adjust = (seconds, client) => theatre.handle({ type: 'settings', adjustBroadcastDelay: seconds }, client);
  assert.deepEqual(adjust(-5, 'phone'), { ok: true });
  assert.deepEqual(adjust(5, 'phone'), { ok: true });
  assert.deepEqual(adjust(5, 'remote'), { ok: true });
  assert.deepEqual(theatre.handle({ type: 'settings', broadcastDelay: 178 }), { ok: true });
  assert.deepEqual(adjust(5, 'remote'), { ok: true });
  assert.deepEqual(adjust(-5, 'phone'), { ok: true });
  assert.deepEqual(theatre.outcomes.map(({ state }) => state.settings.broadcastDelay), [0, 5, 10, 178, 180, 175]);
  assert.equal(theatre.database.get('settings').broadcastDelay, 175);
});

test('invalid and conflicting relative delays leave settings and broadcasts intact', (context) => {
  const theatre = controller();
  context.after(theatre.close);
  assert.deepEqual(theatre.handle({ type: 'settings', broadcastDelay: 45 }), { ok: true });
  const saved = theatre.database.get('settings');
  for (const command of [
    { adjustBroadcastDelay: 10 },
    { adjustBroadcastDelay: '5' },
    { adjustBroadcastDelay: -5, broadcastDelay: 45 },
  ]) {
    assert.equal(theatre.handle({ type: 'settings', ...command }).ok, false);
  }
  assert.equal(theatre.outcomes.length, 1);
  assert.deepEqual(theatre.database.get('settings'), saved);
  assert.deepEqual(theatre.snapshot().state.settings, saved);
});

test('simulated game clocks and scores are stable during broadcast delay and after the final', () => {
  for (const id of ['cin-cle', 'bos-cle']) {
    const game = getGame(id);
    const beforeStart = simulateGame(game, -12_000);
    assert.deepEqual(beforeStart, simulateGame(game, 0));
    const final = simulateGame(game, 2_000_000);
    assert.equal(final.period, 'Final');
    assert.equal(final.clock, '0:00');
    assert.equal(final.progress, 1);
    assert.deepEqual(final, simulateGame(game, 3_000_000));
    assert.ok(final.awayScore > beforeStart.awayScore);
    assert.ok(final.homeScore > beforeStart.homeScore);
  }
});

function luminance(color) {
  const linear = color.slice(1).match(/../g).map((hex) => {
    const value = Number.parseInt(hex, 16) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
}

test('team logos resolve locally and text has readable contrast across all four leagues', async () => {
  assert.deepEqual([...new Set(TEAMS.map(({ league }) => league))], [...leagues]);
  assert.equal(new Set(TEAMS.map(({ id }) => id)).size, TEAMS.length);
  for (const brand of TEAMS) {
    if (brand.league === 'NBA' || brand.league === 'NFL') assert.equal(brand.logo, `/api/team-logo/${brand.id}.png`);
    for (const logo of [brand.bundledLogo ?? brand.logo, brand.alternateLogo].filter(logo => logo?.startsWith('/sports-teams/'))) {
      assert.ok(logo.startsWith('/sports-teams/'), `${brand.id} logo must be served locally`);
      await access(new URL(`../public${logo}`, import.meta.url));
    }
    const [low, high] = [luminance(brand.text), luminance(brand.primary)].sort((a, b) => a - b);
    assert.ok((high + .05) / (low + .05) >= 4.5, `${brand.id} text contrast`);
  }
});

test('theme selection falls back to home and neutral, and custom has highest priority', () => {
  const { settings } = initialState();
  const rivalry = getGame('cin-cle');
  const ordinary = getGame('det-gb');
  assert.equal(resolveTheme(null, settings, 'left').source, 'neutral');
  assert.equal(resolveTheme(ordinary, settings, 'left').team.id, 'nfl-gb');
  assert.equal(resolveTheme(rivalry, settings, 'left').source, 'favorite');
  settings.favoriteTeams = ['nfl-cin', 'nfl-cle'];
  assert.equal(resolveTheme(rivalry, settings, 'left').team.id, 'nfl-cle');
  settings.sportsThemes.left = 'neutral';
  assert.equal(resolveTheme(rivalry, settings, 'left').team, null);
  assert.equal(resolveTheme(rivalry, settings, 'left').source, 'custom');
  assert.equal(resolveTheme(rivalry, settings, 'right').team.id, 'nfl-cle');
});
