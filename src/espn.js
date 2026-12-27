// Scores, tables, squads and player stats from ESPN's public JSON feeds.
// They need no key but are undocumented, so all access goes through here.
import { cache, SECOND, MINUTE, HOUR, DAY } from './cache.js';
import { getJson } from './http.js';
import { COMPETITIONS } from './competitions.js';
import * as N from './normalize.js';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const TABLES = 'https://site.api.espn.com/apis/v2/sports/soccer';
const WEB = 'https://site.web.api.espn.com/apis/common/v3';

const easternDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' });

/** ESPN files matches under US Eastern dates. List those covering a time range. */
export function easternDays(from, to) {
  const days = new Set();
  for (let t = from.getTime(); t < to.getTime(); t += 6 * HOUR) days.add(easternDay.format(t));
  days.add(easternDay.format(to.getTime() - 1));
  return [...days].map((d) => d.replaceAll('-', ''));
}

/** Poll quickly while something is being played, slowly when nothing is. */
export function scoresTtl(matches, now = Date.now()) {
  const active = matches.some((m) => {
    const start = Date.parse(m.date);
    return m.state === 'in' || (m.state === 'pre' && start < now + 5 * MINUTE && start > now - 4 * HOUR);
  });
  if (active) return 12 * SECOND;
  const next = Math.min(...matches.filter((m) => m.state === 'pre').map((m) => Date.parse(m.date)).filter((t) => t > now));
  if (next === Infinity && matches.every((m) => Date.parse(m.date) < now - DAY)) return 30 * MINUTE;
  return 2 * MINUTE;
}

const day = (d) => cache.get(`day:${d}`, scoresTtl, async () =>
  (await getJson(`${SITE}/all/scoreboard?dates=${d}&limit=500`)).events.map(N.match));

export async function matchesBetween(from, to) {
  const lists = await Promise.all(easternDays(from, to).map(day));
  const seen = new Map();
  for (const m of lists.flat()) {
    const t = Date.parse(m.date);
    if (t >= from.getTime() && t < to.getTime()) seen.set(m.id, m);
  }
  return [...seen.values()].sort((a, b) =>
    a.competition.rank - b.competition.rank || a.competition.name.localeCompare(b.competition.name)
    || a.date.localeCompare(b.date));
}

export const month = (slug, yyyymm) => cache.get(`month:${slug}:${yyyymm}`, scoresTtl, async () =>
  (await getJson(`${SITE}/${slug}/scoreboard?dates=${yyyymm}&limit=500`)).events.map(N.match));

export const matchDetail = (id) => cache.get(`match:${id}`, (m) => scoresTtl([m]), async () =>
  N.matchDetail(await getJson(`${SITE}/all/summary?event=${id}`)));

export const standings = (slug, season) => cache.get(`table:${slug}:${season || ''}`, season ? HOUR : MINUTE, async () =>
  N.standings(await getJson(`${TABLES}/${slug}/standings${season ? `?season=${season}` : ''}`)));

export const leaders = (slug, season) => cache.get(`leaders:${slug}:${season || ''}`, season ? HOUR : 5 * MINUTE, async () =>
  N.leaders(await getJson(`${SITE}/${slug}/statistics${season ? `?season=${season}` : ''}`)));

export const news = (slug) => cache.get(`news:${slug}`, 5 * MINUTE, async () =>
  (await getJson(`${SITE}/${slug}/news?limit=12`)).articles.map(N.article).filter((a) => a.url));

export const race = (slug) => cache.get(`race:${slug}`, 10 * MINUTE, async () => {
  const [table, board] = await Promise.all([standings(slug), getJson(`${SITE}/${slug}/scoreboard`)]);
  const season = board.leagues[0].season;
  const years = [];
  const last = Math.min(new Date().getUTCFullYear(), new Date(season.endDate).getUTCFullYear());
  for (let y = new Date(season.startDate).getUTCFullYear(); y <= last; y++) years.push(y);
  const lists = await Promise.all(years.map((y) =>
    getJson(`${SITE}/${slug}/scoreboard?dates=${y}&limit=1000`, { timeout: 30_000 })));
  const matches = new Map(lists.flatMap((l) => l.events)
    .filter((e) => e.season?.year === season.year).map((e) => [e.id, N.match(e)]));
  return N.pointsRace([...matches.values()], table.groups.length === 1 ? table.groups[0].rows : []);
});

const teamInfo = (id) => cache.get(`team:${id}`, 5 * MINUTE, async () =>
  (await getJson(`${SITE}/all/teams/${id}`)).team);

export async function teamSummary(id) {
  const t = await teamInfo(id);
  const next = t.nextEvent?.[0];
  return { ...N.team(t), standing: t.standingSummary || null, next: next ? N.match(next) : null };
}

export const teamDetail = (id) => cache.get(`team-detail:${id}`, 2 * MINUTE, async () => {
  const t = await teamInfo(id);
  const slug = t.defaultLeague?.slug;
  const [roster, results, fixtures] = await Promise.all([
    slug ? getJson(`${SITE}/${slug}/teams/${id}/roster`).catch(() => null) : null,
    getJson(`${SITE}/all/teams/${id}/schedule`).catch(() => null),
    getJson(`${SITE}/all/teams/${id}/schedule?fixture=true`).catch(() => null),
  ]);
  const list = (d) => (d?.events || []).map(N.match);
  return {
    ...N.team(t),
    nickname: t.nickname && t.nickname !== t.displayName ? t.nickname : null,
    standing: t.standingSummary || null,
    record: t.record?.items?.[0]?.summary || roster?.team?.recordSummary || null,
    league: slug ? { slug, name: t.defaultLeague.name, known: COMPETITIONS.some((c) => c.slug === slug) } : null,
    venue: t.venue?.fullName || t.franchise?.venue?.fullName || null,
    squad: (roster?.athletes || []).map(N.squadPlayer),
    results: list(results).filter((m) => m.state !== 'pre').sort((a, b) => b.date.localeCompare(a.date)),
    fixtures: list(fixtures).filter((m) => m.state === 'pre' || m.state === 'in').sort((a, b) => a.date.localeCompare(b.date)),
  };
});

export const player = (id) => cache.get(`player:${id}`, 10 * MINUTE, async () => {
  const base = `${WEB}/sports/soccer/all/athletes/${id}`;
  const [profile, overview, bio] = await Promise.all([
    getJson(base), getJson(`${base}/overview`).catch(() => null), getJson(`${base}/bio`).catch(() => null)]);
  return N.player(profile, overview, bio);
});

export const search = (q) => cache.get(`search:${q.toLowerCase()}`, HOUR, async () => {
  const find = (type) => getJson(`${WEB}/search?${new URLSearchParams({ query: q, limit: 8, type, sport: 'soccer' })}`);
  const [players, teams] = await Promise.all([find('player'), find('team')]);
  const text = q.toLowerCase();
  return {
    competitions: COMPETITIONS.filter((c) => `${c.name} ${c.area}`.toLowerCase().includes(text)).slice(0, 4),
    teams: (teams.items || []).slice(0, 6).map((t) => ({ ...N.team({ ...t, logo: t.logos?.[0]?.href }), label: t.label || null })),
    players: (players.items || []).filter((p) => !p.isRetired).slice(0, 8).map((p) => ({
      id: String(p.id), name: p.displayName, position: p.position?.displayName || null,
      team: p.teamRelationships?.[0]?.displayName || null, flag: N.crest(p.flag?.href),
    })),
  };
});
