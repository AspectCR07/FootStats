import test from 'node:test';
import assert from 'node:assert/strict';
import { createCache } from '../src/cache.js';
import { easternDays, scoresTtl } from '../src/espn.js';
import { politely } from '../src/http.js';
import { pair, parseCoaches, similarity } from '../src/coaches.js';

test('cache shares one load between callers and serves stale data when a refresh fails', async () => {
  let t = 0, calls = 0;
  const c = createCache({ now: () => t });
  const load = async () => { calls++; return 'fresh'; };
  assert.deepEqual(await Promise.all([c.get('k', 100, load), c.get('k', 100, load)]), ['fresh', 'fresh']);
  assert.equal(calls, 1);
  t = 200;
  const fail = async () => { throw new Error('down'); };
  assert.equal(await c.get('k', 100, fail), 'fresh');
  t += 7 * 3600e3;
  await assert.rejects(c.get('k', 100, fail), /down/);
});

test('cache drops the oldest entry when full', async () => {
  const c = createCache({ max: 2 });
  for (const k of ['a', 'b', 'c']) await c.get(k, 1000, async () => k);
  assert.equal(c.size(), 2);
});

test('a local day in India or California covers the right Eastern dates', () => {
  assert.deepEqual(easternDays(new Date('2026-12-26T18:30Z'), new Date('2026-12-27T18:30Z')), ['20261226', '20261227']);
  assert.deepEqual(easternDays(new Date('2026-12-27T08:00Z'), new Date('2026-12-28T08:00Z')), ['20261227', '20261228']);
  assert.deepEqual(easternDays(new Date('2026-12-27T05:00Z'), new Date('2026-12-28T05:00Z')), ['20261227']);
});

test('scores refresh fast during play and slowly otherwise', () => {
  const now = Date.parse('2026-12-27T12:00Z');
  const m = (state, date) => [{ state, date }];
  assert.equal(scoresTtl(m('in', '2026-12-27T11:30Z'), now), 12_000);
  assert.equal(scoresTtl(m('pre', '2026-12-27T12:03Z'), now), 12_000);
  assert.equal(scoresTtl(m('pre', '2026-12-27T19:00Z'), now), 120_000);
  assert.equal(scoresTtl(m('post', '2026-12-20T19:00Z'), now), 1_800_000);
});

test('club names from two sources are paired', () => {
  const teams = ['Bayern Munich', 'FC Cologne', 'Internazionale', 'Manchester City', 'Manchester United'].map((name, i) => ({ id: `${i}`, name }));
  const clubs = ['Manchester United F.C.', 'Inter Milan', '1. FC Köln', 'FC Bayern Munich', 'Manchester City F.C.'].map((n) => ({ id: n, names: [n] }));
  assert.deepEqual([...pair(teams, clubs)].sort().map(([, c]) => c.id),
    ['FC Bayern Munich', '1. FC Köln', 'Inter Milan', 'Manchester City F.C.', 'Manchester United F.C.']);
  assert.ok(similarity('Real Madrid', 'Real Sociedad') < 0.5);
});

test('coach records prefer the preferred entry, then the latest, and skip vacancies', () => {
  const b = (club, coach, start, rank = 'NormalRank') => ({
    club: { value: `x/${club}` }, clubLabel: { value: club }, coach: { value: `x/${coach}` },
    coachLabel: { value: coach }, start: { value: `${start}T00:00:00Z` }, rank: { value: `o#${rank}` } });
  const r = parseCoaches([b('A', 'Old', '2020-07-01'), b('A', 'New', '2025-01-01'), b('B', 'Pref', '2024-02-03', 'PreferredRank'),
    b('B', 'Later', '2026-02-03'), b('C', 'position not filled', '2026-01-02')]);
  assert.deepEqual(r.map((c) => [c.coach.name, c.coach.since]), [['New', '2025'], ['Pref', '2024-02-03']]);
});

test('polite requests are limited, retried once, and never retried when missing', async () => {
  const run = politely(2, 1);
  let now = 0, most = 0;
  const job = async () => { most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 5)); now--; return 'ok'; };
  assert.equal((await Promise.all(Array.from({ length: 7 }, () => run(job)))).length, 7);
  assert.equal(most, 2);
  let tries = 0;
  assert.equal(await run(async () => { if (++tries < 2) throw new Error('busy'); return 'done'; }), 'done');
  tries = 0;
  await assert.rejects(run(async () => { tries++; throw Object.assign(new Error('none'), { status: 404 }); }));
  assert.equal(tries, 1);
  assert.equal(await run(job), 'ok');
});
