// Past players from Wikidata: search, the greats list, and full careers.
// ESPN only knows players of roughly the last fifteen years.
import { cache, HOUR, DAY } from './cache.js';
import { getJson, HttpError, wikidata } from './http.js';

const FOOTBALLER = 'Q937857';
const LABELS = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,es,pt,fr,de,it,nl". }';

export const GREATS = `Q12897 Q17515 Q17163 Q1835 Q529207 Q39444 Q4457 Q164546 Q482931 Q4261 Q162043 Q164521 Q171583 Q180642
  Q167828 Q43744 Q483629 Q173972 Q169098 Q483027 Q189984 Q67964 Q20110 Q43926 Q68060 Q624 Q102027 Q45901 Q46347 Q185389
  Q170328 Q10520 Q45613 Q10524 Q266613 Q459830 Q41533 Q483583 Q83456 Q17500 Q43729 Q11584 Q17158 Q11576 Q47526 Q102331
  Q178649 Q483577 Q429039 Q178683 Q531814 Q131261 Q80471 Q43682 Q483145 Q187125 Q173139 Q48892 Q1255625 Q170376 Q192965
  Q182314 Q41244 Q46896 Q333448 Q228616 Q222086 Q109868 Q36386`.split(/\s+/);

const sparql = async (query) => (await wikidata(() => getJson('https://query.wikidata.org/sparql', {
  method: 'POST', body: new URLSearchParams({ query }), timeout: 30_000,
  headers: { accept: 'application/sparql-results+json' } }))).results.bindings;

const val = (b, k) => b[k]?.value || null;
const qid = (uri) => uri?.split('/').pop();
const day = (s) => s?.slice(0, 10) || null;
const year = (s) => (/^\d{4}/.test(s || '') ? Number(s.slice(0, 4)) : null);
const image = (u, w) => (u ? `${u.replace('http:', 'https:')}?width=${w}` : null);
export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function parsePeople(rows) {
  const people = new Map();
  for (const b of rows) {
    const id = qid(val(b, 'p'));
    const p = people.get(id) || {
      id, name: val(b, 'pLabel'), born: day(val(b, 'born')), died: day(val(b, 'died')), ended: Boolean(b.ended),
      photo: image(val(b, 'img'), 240), fame: Number(val(b, 'links')) || 0, countries: [],
    };
    const c = val(b, 'countryLabel');
    if (c && !p.countries.includes(c)) p.countries.push(c);
    people.set(id, p);
  }
  return [...people.values()].sort((a, b) => b.fame - a.fame);
}

async function people(ids) {
  if (!ids.length) return [];
  return parsePeople(await sparql(`SELECT ?p ?pLabel ?born ?died ?ended ?img ?links ?countryLabel WHERE {
    VALUES ?p { ${ids.map((i) => `wd:${i}`).join(' ')} } ?p p:P106/ps:P106 wd:${FOOTBALLER}; wikibase:sitelinks ?links .
    OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P570 ?died } OPTIONAL { ?p wdt:P2032 ?ended } OPTIONAL { ?p wdt:P18 ?img }
    OPTIONAL { ?p wdt:P1532 ?sport } OPTIONAL { ?p wdt:P27 ?citizen } BIND(COALESCE(?sport, ?citizen) AS ?country)
    ${LABELS} }`));
}

export const greats = () => cache.get('greats', DAY, async () => ({ players: await people(GREATS) }));

/** Died, career marked as over, or too old to be playing. */
export const isPast = (p, now = new Date()) => Boolean(p.died || p.ended || (p.born && now.getFullYear() - year(p.born) >= 42));

const findIds = async (name, limit) => (await wikidata(() => getJson(`https://www.wikidata.org/w/api.php?${new URLSearchParams({
  action: 'query', list: 'search', srsearch: `${name.replace(/[^\p{L}\p{N}' -]/gu, ' ')} haswbstatement:P106=${FOOTBALLER}`,
  srlimit: limit, format: 'json' })}`))).query.search.map((r) => r.title).filter((t) => /^Q\d+$/.test(t));

export const searchPast = (q) => cache.get(`past:${fold(q)}`, DAY, async () => {
  const words = fold(q).split(' ');
  const hit = (p) => words.every((w) => fold(p.name).split(' ').some((n) => n.startsWith(w)));
  return (await people(await findIds(q, 20))).filter((p) => isPast(p) && hit(p)).slice(0, 6);
});

/** "France national under-21 association football team" becomes "France under-21". */
export function nationalTeam(label) {
  const m = /^(.+?) (?:men's |women's )?(B )?national (?:(?:men's|women's) )?(?:(under-\d+|Olympic|amateur) )?.*team/i.exec(label);
  return m ? [m[1], m[2] && 'B', m[3]].filter(Boolean).join(' ') : null;
}

const FOOTBALL_AWARD = /foot|ballon|player|golden|boot|fifa|uefa|scorer|world cup|hall of fame|goal|pichichi|\bteam\b/i;

export function parseCareer(id, rows) {
  const all = (k) => rows.filter((b) => val(b, 'k') === k);
  const labels = (k) => [...new Set(all(k).map((b) => val(b, 'vLabel')))];
  const one = (k) => val(all(k)[0] || {}, 'v');
  const spells = [...new Map(all('team').map((b) => [val(b, 's'), b])).values()].map((b) => {
    const label = val(b, 'vLabel');
    const country = nationalTeam(label);
    return {
      team: country || label, national: Boolean(country), youth: /under-|\bB$|amateur/i.test(country || ''),
      from: year(val(b, 'a')), to: year(val(b, 'b')),
      played: b.n ? Number(val(b, 'n')) : null, goals: b.g ? Number(val(b, 'g')) : null,
    };
  }).filter((s) => !/^Q\d+$/.test(s.team)).sort((a, b) => (a.from ?? 9999) - (b.from ?? 9999) || (a.to ?? 9999) - (b.to ?? 9999));
  const awards = new Map();
  for (const b of all('award')) {
    const name = val(b, 'vLabel');
    if (!FOOTBALL_AWARD.test(name) || /citizen/i.test(name)) continue;
    awards.set(name, new Set([...(awards.get(name) || []), year(val(b, 'a'))].filter(Boolean)));
  }
  const height = Number(one('height'));
  return {
    id, name: one('name') || one('nameAny') || 'Name not recorded',
    born: day(one('born')), died: day(one('died')),
    countries: labels('sportCountry').length ? labels('sportCountry') : labels('country'),
    positions: labels('position').slice(0, 3),
    height: height ? `${Math.round(height < 3 ? height * 100 : height)} cm` : null,
    photo: image(one('image'), 480),
    wikipedia: one('article'),
    clubs: spells.filter((s) => !s.national), national: spells.filter((s) => s.national),
    awards: [...awards].map(([name, years]) => ({ name, years: [...years].sort() }))
      .sort((a, b) => b.years.length - a.years.length || a.name.localeCompare(b.name)),
  };
}

const career = (id) => cache.get(`career:${id}`, DAY, async () => {
  const kind = (k, prop) => `{ ?p wdt:${prop} ?v BIND("${k}" AS ?k) }`;
  const rows = await sparql(`SELECT ?k ?s ?v ?vLabel ?a ?b ?n ?g WHERE { VALUES ?p { wd:${id} } ?p p:P106/ps:P106 wd:${FOOTBALLER} . {
    ${[kind('born', 'P569'), kind('died', 'P570'), kind('sportCountry', 'P1532'), kind('country', 'P27'), kind('position', 'P413'),
    kind('height', 'P2048'), kind('image', 'P18')].join(' UNION ')}
    UNION { ?p rdfs:label ?v FILTER(LANG(?v) = "en") BIND("name" AS ?k) }
    UNION { ?p rdfs:label ?v FILTER(LANG(?v) = "mul") BIND("nameAny" AS ?k) }
    UNION { ?v schema:about ?p; schema:isPartOf <https://en.wikipedia.org/> BIND("article" AS ?k) }
    UNION { ?p p:P166 ?s . ?s ps:P166 ?v OPTIONAL { ?s pq:P585 ?a } BIND("award" AS ?k) }
    UNION { ?p p:P54 ?s . ?s ps:P54 ?v; wikibase:rank ?r FILTER(?r != wikibase:DeprecatedRank)
      OPTIONAL { ?s pq:P580 ?a } OPTIONAL { ?s pq:P582 ?b } OPTIONAL { ?s pq:P1350 ?n } OPTIONAL { ?s pq:P1351 ?g } BIND("team" AS ?k) }
    } ${LABELS} }`);
  if (!rows.length) throw new HttpError(404, 'Player not found.');
  return parseCareer(id, rows);
});

const summary = (article) => cache.get(`wiki:${article}`, DAY, async () => {
  const title = article.split('/wiki/')[1];
  return (await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${title}`)).extract || null;
}).catch(() => null);

export async function legend(id) {
  const c = await career(id);
  return { ...c, about: c.wikipedia ? await summary(c.wikipedia) : null };
}

/** ESPN gives birthdays as day/month/year. */
export const isoBirthday = (s) => {
  const m = /^(\d+)\/(\d+)\/(\d{4})$/.exec(s || '');
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : day(s);
};

/** The career of a player ESPN knows, matched on name and exact birthday. */
export const careerOf = (player) => cache.get(`career-of:${player.id}`, DAY, async () => {
  const born = isoBirthday(player.born);
  if (!born) return null;
  const found = (await people(await findIds(player.name, 10))).find((p) => p.born === born);
  return found ? career(found.id) : null;
});
