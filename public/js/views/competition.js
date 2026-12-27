import { html, get, optional, session, number, isoDay, longDay } from '../lib.js';
import { table, tabs, matchList, compLogo, newsList, empty, crest, pct } from '../parts.js';
import { raceChart } from '../charts.js';

export const competitions = async () => (await get('/competitions', 3600e3)).competitions;

export async function load({ params, query }) {
  const c = (await competitions()).find((x) => x.slug === params.slug);
  if (!c) throw Object.assign(new Error('That competition is not covered by FootStats.'), { status: 404 });
  const cup = c.type === 'cup';
  const tab = query.get('tab') || (cup ? 'matches' : 'table');
  const base = `/competitions/${c.slug}`;
  const season = /^20\d\d$/.test(query.get('season') || '') ? query.get('season') : '';
  const s = season ? `?season=${season}` : '';
  const month = /^20\d{4}$/.test(query.get('month') || '') ? query.get('month') : isoDay(new Date()).slice(0, 7).replace('-', '');
  const d = { c, cup, tab, season, month };
  if (!cup) d.current = await optional(get(`${base}/table`, 30e3));
  if (tab === 'table') d.table = season ? await get(`${base}/table${s}`, 600e3) : d.current || await get(`${base}/table`);
  if (tab === 'matches') d.matches = (await get(`${base}/matches?month=${month}`)).matches;
  if (tab === 'stats') [d.leaders, d.race, d.table] = await Promise.all([
    get(`${base}/leaders${s}`, 300e3), season ? null : optional(get(`${base}/race`, 300e3)),
    season && !cup ? optional(get(`${base}/table${s}`, 600e3)) : d.current]);
  if (tab === 'news') d.news = await get(`/news?competition=${c.slug}`, 300e3);
  return d;
}
export const title = ({ c }) => c.name;
export const poll = (d) => (d.tab === 'matches' && d.matches.some((m) => m.state === 'in') ? 20e3 : d.tab === 'table' && !d.season ? 60e3 : 0);

export const leaderList = (list, what, limit = 10) => html`<ol class="leaders">${list.slice(0, limit).map((p) => html`<li>
  <span class="who">${p.team && crest(p.team)}<span><a href="/player/${p.id}">${p.name}</a><span class="sub">${p.team?.name}${p.played ? `, ${p.played} played` : ''}</span></span></span>
  <span class="meter"><i style="width:${pct(p.value, list[0].value)}%"></i></span><b>${p.value}<span class="sr"> ${what}</span></b></li>`)}</ol>`;

const teamRank = (rows, key, asc = false) => [...rows].sort((a, b) => (asc ? a[key] - b[key] : b[key] - a[key])).slice(0, 5);
const teamList = (rows, value) => html`<ol class="leaders">${rows.map((r) => html`<li><span class="who">${crest(r.team)}<a href="/team/${r.team.id}">${r.team.name}</a></span><span class="meter"><i style="width:${pct(value(r), Math.max(...rows.map(value)))}%"></i></span><b>${value(r)}</b></li>`)}</ol>`;

function stats(d) {
  const { leaders, race } = d;
  const rows = d.table?.groups.flatMap((g) => g.rows).filter((r) => r.played) || [];
  const s = race?.summary;
  return html`
    ${race?.series.length > 0 && html`<section class="panel"><h2>Points by match, top five</h2>${raceChart(race.series)}</section>`}
    ${s && html`<section class="panel"><h2>The season so far</h2><p class="season-line">${number(s.goals)} goals in ${number(s.played)} matches, or ${(s.goals / s.played).toFixed(2)} a match.
      Home teams have won ${Math.round((s.homeWins / s.played) * 100)}%, away teams ${Math.round((s.awayWins / s.played) * 100)}%, and ${Math.round((s.draws / s.played) * 100)}% were drawn.
      ${s.biggest && html`The biggest win is <a href="/match/${s.biggest.id}">${s.biggest.home.short} ${s.biggest.home.score}-${s.biggest.away.score} ${s.biggest.away.short}</a>.`}</p></section>`}
    <div class="grid2">
      <section class="panel"><h2>Goals</h2>${leaders.goals.length ? leaderList(leaders.goals, 'goals') : html`<p>No goals recorded yet.</p>`}</section>
      <section class="panel"><h2>Assists</h2>${leaders.assists.length ? leaderList(leaders.assists, 'assists') : html`<p>No assists recorded yet.</p>`}</section>
      ${rows.length > 0 && html`<section class="panel"><h2>Most wins</h2>${teamList(teamRank(rows, 'won'), (r) => r.won)}</section>
      <section class="panel"><h2>Most goals scored</h2>${teamList(teamRank(rows, 'goalsFor'), (r) => r.goalsFor)}</section>
      <section class="panel"><h2>Fewest goals conceded</h2>${teamList(teamRank(rows, 'goalsAgainst', true), (r) => r.goalsAgainst)}</section>`}
      ${s?.cleanSheets.length > 0 && html`<section class="panel"><h2>Clean sheets</h2>${teamList(s.cleanSheets, (r) => r.value)}</section>`}
    </div>`;
}

function matches(d) {
  const y = +d.month.slice(0, 4), m = +d.month.slice(4) - 1;
  const link = (n) => { const x = new Date(y, m + n, 1); return html`<a class="button" href="/competition/${d.c.slug}?tab=matches&month=${isoDay(x).slice(0, 7).replace('-', '')}">${new Intl.DateTimeFormat(undefined, { month: 'long' }).format(x)}</a>`; };
  const days = new Map();
  for (const x of [...d.matches].sort((a, b) => a.date.localeCompare(b.date))) { const k = longDay(x.date); days.set(k, [...(days.get(k) || []), x]); }
  return html`<div class="month"><h2>${new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date(y, m, 1))}</h2>${link(-1)}${link(1)}</div>
    ${days.size ? [...days].map(([k, list]) => html`<section class="group"><h3>${k}</h3>${matchList(list)}</section>`) : empty('No matches this month', 'Try the month before or after.')}`;
}

export function render(d) {
  const { c, tab } = d;
  const path = `/competition/${c.slug}`;
  const items = [...(d.cup ? [] : [['table', 'Table']]), ['matches', 'Matches'], ['stats', 'Stats'], ['news', 'News']];
  const now = d.current?.season;
  const split = /^\d{4}-\d\d/.test(d.current?.seasonName || '');
  const seasonName = (y) => (split ? `${y}-${String(y + 1).slice(2)}` : y);
  // The World Cup is played every four years.
  const every = c.slug === 'fifa.world' ? 4 : c.slug === 'uefa.nations' ? 2 : 1;
  const nav = (key) => html`${tabs(path, items, key)}`;
  return html`
    <div class="page-head">${compLogo(c, 56)}<div><h1>${c.name}</h1><p>${c.area}</p></div>
      ${now && (tab === 'table' || tab === 'stats') && html`<label class="picker"><span>Season</span><select data-param="season">${Array.from({ length: 6 }, (_, i) => now - i * every).map((y, i) => html`<option value="${i ? y : ''}" ${String(y) === (d.season || String(now)) && html`selected`}>${seasonName(y)}</option>`)}</select></label>`}</div>
    ${nav(tab)}
    ${tab === 'table' && (d.table.groups.some((g) => g.rows.length)
      ? d.table.groups.map((g) => html`<section class="panel">${d.table.groups.length > 1 && html`<h2>${g.name}</h2>`}${table(g.rows, { highlight: session.user?.teams })}</section>`)
      : empty('No table yet', 'The table appears once the season starts.'))}
    ${tab === 'matches' && matches(d)}
    ${tab === 'stats' && stats(d)}
    ${tab === 'news' && (d.news.articles.length ? html`<section class="panel">${newsList(d.news.articles, 12)}</section>` : empty('No news right now', 'Check back later.'))}`;
}
