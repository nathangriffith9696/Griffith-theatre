import assert from 'node:assert/strict';
import test from 'node:test';
import { createController } from '../server/controller.mjs';
import { getGame, simulateGame } from '../lib/sports.ts';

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
