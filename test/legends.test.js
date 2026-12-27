import test from 'node:test';
import assert from 'node:assert/strict';
import { fold, GREATS, isoBirthday, isPast, nationalTeam, parseCareer } from '../src/legends.js';

test('national teams are told apart from clubs', () => {
  assert.equal(nationalTeam("Brazil men's national football team"), 'Brazil');
  assert.equal(nationalTeam('France national under-21 association football team'), 'France under-21');
  assert.equal(nationalTeam('France B national football team'), 'France B');
  assert.equal(nationalTeam('United States women\'s national soccer team'), 'United States');
  assert.equal(nationalTeam('Santos F.C.'), null);
  assert.equal(nationalTeam('Club Nacional de Football'), null);
});

test('past players are recognised', () => {
  const now = new Date('2026-12-27');
  assert.equal(isPast({ died: '2022-12-29' }, now), true);
  assert.equal(isPast({ born: '1972-06-23' }, now), true);
  assert.equal(isPast({ born: '2001-09-05' }, now), false);
  assert.equal(isPast({ born: '1993-01-01', ended: true }, now), true);
});

test('careers are ordered, deduplicated and keep missing numbers blank', () => {
  const v = (value) => ({ value });
  const team = (s, name, a, n) => ({ k: v('team'), s: v(s), v: v(name), vLabel: v(name), a: v(`${a}-01-01`), ...(n && { n: v(n) }) });
  const c = parseCareer('Q1', [team('2', 'Juventus FC', 1996, '151'), team('2', 'Juventus FC', 1996, '151'), team('1', 'AS Cannes', 1989),
    { k: v('height'), v: v('1.85') }, { k: v('name'), v: v('Zizou') },
    { k: v('award'), v: v('a'), vLabel: v("Ballon d'Or"), a: v('1998-01-01') }, { k: v('award'), v: v('b'), vLabel: v('Order of Rio Branco') }]);
  assert.deepEqual(c.clubs.map((s) => [s.team, s.from, s.played]), [['AS Cannes', 1989, null], ['Juventus FC', 1996, 151]]);
  assert.deepEqual([c.name, c.height, c.awards], ['Zizou', '185 cm', [{ name: "Ballon d'Or", years: [1998] }]]);
});

test('helpers', () => {
  assert.equal(fold('Pelé'), 'pele');
  assert.equal(isoBirthday('5/9/2001'), '2001-09-05');
  assert.equal(new Set(GREATS).size, GREATS.length);
});
