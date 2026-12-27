// Current head coaches from Wikidata. ESPN's own coach field is years out of
// date (it still has Arsène Wenger at Arsenal), so it is not used.
import { cache, HOUR } from './cache.js';
import { getJson, wikidata } from './http.js';
import { standings } from './espn.js';

const DROP = /^(fc|afc|cf|ac|as|sc|ssc|rc|rcd|cd|ca|sv|sk|fk|if|bk|cp|sl|ud|ss|us|sd|tsg|vfb|vfl|fsv|ogc|club|de|del|la|the|and|calcio|futbol|football|sad|spor|kulubu|\d+|f|c|a|s)$/;
const ALIASES = {
  'internazionale': 'inter milan', 'psv eindhoven': 'psv', 'sporting cp': 'sporting lisbon',
  'athletic club': 'athletic bilbao', 'fc cologne': '1. FC Köln', 'hamburg sv': 'Hamburger SV', '1. fc union berlin': 'union berlin', 'lafc': 'los angeles fc',
};

export function tokens(name) {
  const plain = (ALIASES[name.toLowerCase()] || name).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/ı/g, 'i').replace(/&/g, ' ')
    .replace(/\b([a-z])\.(?=[a-z]\b|\s|$)/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
  const kept = plain.filter((w) => !DROP.test(w));
  return new Set(kept.length ? kept : plain);
}

/** 0 to 1: how much of the two names overlap. */
export function similarity(a, b) {
  const x = tokens(a), y = tokens(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / (x.size + y.size - shared);
}

/** Pair each team with its best club, strongest matches first, each used once. */
export function pair(teams, clubs) {
  const options = teams.flatMap((team) => clubs.map((club) => ({
    team, club, score: Math.max(...club.names.map((n) => similarity(team.name, n))),
  }))).filter((o) => o.score >= 0.5).sort((a, b) => b.score - a.score);
  const result = new Map(), used = new Set();
  for (const o of options) {
    if (result.has(o.team.id) || used.has(o.club.id)) continue;
    result.set(o.team.id, o.club);
    used.add(o.club.id);
  }
  return result;
}

// Entries with no start date are skipped: in practice they are years old. An end
// date of "unknown" on a preferred entry means the contract is open.
const query = (league) => `SELECT ?club ?clubLabel ?alt ?rank ?coach ?coachLabel ?start ?img ?natLabel ?dob ?founded WHERE {
  ?club wdt:P118 wd:${league}; p:P286 ?s . ?s ps:P286 ?coach; wikibase:rank ?rank .
  ?s pq:P580 ?start .
  FILTER(?rank != wikibase:DeprecatedRank)
  OPTIONAL { ?s pq:P582 ?end }
  FILTER(!BOUND(?end) || ?end > NOW() || (!isLiteral(?end) && ?rank = wikibase:PreferredRank))
  OPTIONAL { ?coach wdt:P18 ?img }
  OPTIONAL { ?coach wdt:P27 ?nat } OPTIONAL { ?coach wdt:P569 ?dob }
  OPTIONAL { ?club wdt:P571 ?founded }
  OPTIONAL { ?club wdt:P1448|wdt:P1813 ?alt }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,es,de,it,fr,pt,nl,tr". } }`;

export function parseCoaches(bindings) {
  const clubs = new Map();
  for (const b of bindings) {
    const v = (k) => b[k]?.value || null;
    const club = clubs.get(v('club')) || { id: v('club'), names: new Set(), coaches: new Map(), founded: Number(v('founded')?.slice(0, 4)) || null };
    clubs.set(club.id, club);
    club.names.add(v('clubLabel'));
    if (v('alt')) club.names.add(v('alt'));
    if (/^position not filled|^vacan|^Q\d+$/i.test(v('coachLabel'))) continue;
    // Wikidata stores "some time in 2025" as 1 January, so keep only the year.
    const since = v('start')?.slice(0, 10).replace(/-01-01$/, '') || null;
    const coach = club.coaches.get(v('coach')) || {
      id: v('coach').split('/').pop(), name: v('coachLabel'), since, preferred: /Preferred/.test(v('rank') || ''),
      born: v('dob')?.slice(0, 10) || null, countries: new Set(),
      photo: v('img') ? `${v('img').replace('http:', 'https:')}?width=240` : null,
    };
    if (v('natLabel')) coach.countries.add(v('natLabel').replace('Kingdom of Denmark', 'Denmark').replace('Kingdom of the Netherlands', 'Netherlands'));
    club.coaches.set(v('coach'), coach);
  }
  return [...clubs.values()].filter((c) => c.coaches.size).map((c) => {
    const [{ preferred, ...coach }] = [...c.coaches.values()]
      .sort((a, b) => b.preferred - a.preferred || (b.since || '').localeCompare(a.since || ''));
    return { id: c.id, names: [...c.names], founded: c.founded, coach: { ...coach, countries: [...coach.countries] } };
  });
}

export const coaches = (competition) => cache.get(`coaches:${competition.slug}`, 6 * HOUR, async () => {
  const body = new URLSearchParams({ query: query(competition.wikidata) });
  const [data, table] = await Promise.all([
    wikidata(() => getJson('https://query.wikidata.org/sparql', {
      method: 'POST', body, timeout: 40_000, headers: { accept: 'application/sparql-results+json' } })),
    standings(competition.slug),
  ]);
  const teams = table.groups.flatMap((g) => g.rows.map((r) => r.team));
  const found = pair(teams, parseCoaches(data.results.bindings));
  return teams.map((team) => ({ team, coach: found.get(team.id)?.coach || null, founded: found.get(team.id)?.founded || null }))
    .sort((a, b) => a.team.name.localeCompare(b.team.name));
});
