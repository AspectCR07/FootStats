import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../src/normalize.js';

const event = (o = {}) => ({
  id: 1, uid: 's:600~l:700~e:1', date: '2026-12-26T15:00Z',
  competitions: [{
    status: { clock: 1980, displayClock: "33'", type: { name: 'STATUS_FIRST_HALF', state: 'in', shortDetail: "33'" } },
    competitors: [
      { homeAway: 'away', score: '0', team: { id: 20, displayName: 'Away' } },
      { homeAway: 'home', score: '1', team: { id: 10, displayName: 'Home', color: 'e20520' } },
    ],
    details: [{ scoringPlay: true, clock: { value: 913, displayValue: "16'" }, team: { id: 10 }, athletesInvolved: [{ shortName: 'A. Scorer' }] }],
    ...o,
  }],
});

test('a live match keeps home and away straight whatever order they arrive in', () => {
  const m = N.match(event());
  assert.deepEqual([m.home.name, m.home.score, m.away.name, m.away.score], ['Home', 1, 'Away', 0]);
  assert.equal(m.competition.slug, 'eng.1');
  assert.deepEqual([m.state, m.minute, m.home.color], ['in', 33, '#e20520']);
  assert.deepEqual([m.events[0].side, m.events[0].player, m.events[0].minute], ['home', 'A. Scorer', 16]);
});

test('scheduled matches have no score; cancelled ones are off, not finished', () => {
  const status = (name, state) => ({ status: { type: { name, state, description: 'Canceled' } } });
  assert.equal(N.match(event(status('STATUS_SCHEDULED', 'pre'))).home.score, null);
  const off = N.match(event(status('STATUS_CANCELED', 'post')));
  assert.deepEqual([off.state, off.home.score, off.label], ['off', null, 'Canceled']);
});

test('event types cover the variants ESPN sends', () => {
  const type = (t, scoringPlay = false) => N.eventType({ type: { type: t }, scoringPlay });
  assert.equal(type('goal---header', true), 'goal');
  assert.equal(type('penalty---scored', true), 'penalty');
  assert.equal(type('penalty---saved'), 'penalty-missed');
  assert.equal(type('own-goal', true), 'own-goal');
  assert.equal(type('start-delay'), 'other');
  assert.equal(type('halftime'), 'period');
});

const played = (id, h, hs, as, a) => ({ id, date: `2026-08-0${id}`, state: 'post', home: { id: h, score: hs }, away: { id: a, score: as } });
const row = (id, points, n) => ({ team: { id }, points, played: n });

test('the points race adds up and reports season totals', () => {
  const r = N.pointsRace([played(1, 'a', 2, 0, 'b'), played(2, 'b', 1, 1, 'a')], [row('a', 4, 2), row('b', 1, 2)]);
  assert.deepEqual(r.series.map((s) => s.points), [[0, 3, 4], [0, 0, 1]]);
  assert.deepEqual([r.summary.goals, r.summary.homeWins, r.summary.draws], [4, 1, 1]);
  assert.equal(r.summary.cleanSheets[0].team.id, 'a');
});

test('the points race is withheld when it disagrees with the official table', () => {
  const r = N.pointsRace([played(1, 'a', 2, 0, 'b')], [row('a', 1, 1), row('b', 0, 1)]);
  assert.deepEqual(r.series, []);
  assert.equal(r.summary.played, 1);
});

test('player details are shown in metric with readable years', () => {
  assert.equal(N.metricHeight(`5' 10"`), '178 cm');
  assert.equal(N.metricWeight('141 lbs'), '64 kg');
  assert.equal(N.years('2018-CURRENT, 2022-2022, 2023-2026'), '2018 to now, 2022, 2023 to 2026');
});
