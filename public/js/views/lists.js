// Competitions, teams, players, coaches and search results.
import { html, get, fullDay, tenure } from '../lib.js';
import { tabs, picker, compLogo, crest, flag, empty } from '../parts.js';
import { competitions, leaderList } from './competition.js';

export const competitionsPage = {
  title: () => 'Competitions',
  load: async () => ({ list: await competitions() }),
  render: ({ list }) => html`<div class="page-head"><h1>Competitions</h1></div>
    <ul class="tiles">${list.map((c) => html`<li><a href="/competition/${c.slug}">${compLogo(c, 44)}<span><b>${c.name}</b><span class="sub">${c.area}</span></span></a></li>`)}</ul>`,
};

async function chosen(query, allowed) {
  const list = (await competitions()).filter(allowed);
  return { list, c: list.find((x) => x.slug === query.get('competition')) || list[0] };
}

export const teamsPage = {
  title: () => 'Teams',
  async load({ query }) {
    const { list, c } = await chosen(query, (x) => x.type !== 'cup');
    const { groups } = await get(`/competitions/${c.slug}/table`, 60e3);
    return { list, c, teams: groups.flatMap((g) => g.rows).sort((a, b) => a.team.name.localeCompare(b.team.name)) };
  },
  render: ({ list, c, teams }) => html`<div class="page-head"><h1>Teams</h1>${picker(list, c.slug)}</div>
    ${teams.length ? html`<ul class="tiles">${teams.map((r) => html`<li><a href="/team/${r.team.id}">${crest(r.team, 44)}<span><b>${r.team.name}</b><span class="sub">${r.played ? `${r.points} points from ${r.played} ${r.played === 1 ? 'match' : 'matches'}` : 'Season not started'}</span></span></a></li>`)}</ul>`
      : empty('No teams listed yet', 'Teams appear once the season is set up.')}`,
};

export const playerTabs = (current) => html`<nav class="tabs" aria-label="Players"><a href="/players" ${current === 'now' && html`aria-current="page"`}>This season</a><a href="/legends" ${current === 'legends' && html`aria-current="page"`}>All-time greats</a></nav>`;

export const playersPage = {
  title: () => 'Players',
  async load({ query }) {
    const { list, c } = await chosen(query, () => true);
    return { list, c, leaders: await get(`/competitions/${c.slug}/leaders`, 300e3) };
  },
  render: ({ list, c, leaders }) => html`<div class="page-head"><div><h1>Players</h1><p>This season's leading scorers and creators. Search above for anyone else, past or present.</p></div>${picker(list, c.slug)}</div>
    ${playerTabs('now')}
    ${leaders.goals.length ? html`<div class="grid2"><section class="panel"><h2>Goals</h2>${leaderList(leaders.goals, 'goals', 25)}</section>
      <section class="panel"><h2>Assists</h2>${leaderList(leaders.assists, 'assists', 25)}</section></div>` : empty('No goals recorded yet', 'Pick another competition above.')}`,
};

export const since = (s) => (s.length === 4 ? `Since ${s}` : `${tenure(s)}, since ${fullDay(`${s}T12:00`)}`);
export const coachPhoto = (c, size = 72) => (c?.photo ? html`<img class="face" src="${c.photo}" alt="" width="${size}" height="${size}" loading="lazy">` : html`<span class="face none" aria-hidden="true">${(c?.name || '?').split(' ').map((w) => w[0]).slice(0, 2)}</span>`);
export const coachesPage = {
  title: () => 'Coaches',
  async load({ query }) {
    const { list, c } = await chosen(query, (x) => x.wikidata);
    const { coaches } = await get(`/competitions/${c.slug}/coaches`, 3600e3);
    const sort = query.get('sort') === 'team' ? 'team' : 'longest';
    const key = (x) => x.coach?.since || '9999';
    return { list, c, sort, coaches: sort === 'team' ? coaches : [...coaches].sort((a, b) => key(a).localeCompare(key(b))) };
  },
  render: ({ list, c, coaches, sort }) => html`<div class="page-head"><h1>Coaches</h1>${picker(list, c.slug)}
      <label class="picker"><span>Order</span><select data-param="sort"><option value="longest">Longest serving first</option><option value="team" ${sort === 'team' && html`selected`}>By team</option></select></label></div>
    <ul class="coaches">${coaches.map(({ team, coach }) => html`<li>${coachPhoto(coach)}<div><b>${coach?.name || 'Not listed'}</b>
      <a href="/team/${team.id}">${crest(team, 20)}${team.name}</a>${coach && html`<span class="sub">${since(coach.since)}</span>`}${coach?.countries.length > 0 && html`<span class="sub">${coach.countries.join(', ')}</span>`}</div></li>`)}</ul>`,
};

const lifespan = (p) => (p.died ? `${p.born?.slice(0, 4) || ''}-${p.died.slice(0, 4)}` : p.born ? `born ${p.born.slice(0, 4)}` : '');
const pastPlayers = (r) => r.past?.length > 0 && html`<h3>Past players</h3><ul>${r.past.map((p) => html`<li><a href="/legend/${p.id}">${coachPhoto(p, 32)}<span>${p.name}<span class="sub">${[p.countries[0], lifespan(p)].filter(Boolean).join(', ')}</span></span></a></li>`)}</ul>`;
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** A famous past player goes first, unless a current one matches too and the past one is not a true great. */
const pastFirst = (r, q) => {
  const exact = (p) => plain(p.name).split(/\s+/).includes(plain(q).split(/\s+/).at(-1));
  const top = r.past?.[0];
  return top?.fame >= 40 && exact(top) && (top.fame >= 100 || !r.players.some(exact));
};
export const results = (r, q = '') => html`${pastFirst(r, q) && pastPlayers(r)}
  ${r.competitions.length > 0 && html`<h3>Competitions</h3><ul>${r.competitions.map((c) => html`<li><a href="/competition/${c.slug}">${compLogo(c, 28)}<span>${c.name}<span class="sub">${c.area}</span></span></a></li>`)}</ul>`}
  ${r.teams.length > 0 && html`<h3>Teams</h3><ul>${r.teams.map((t) => html`<li><a href="/team/${t.id}">${crest(t, 28)}<span>${t.name}</span></a></li>`)}</ul>`}
  ${r.players.length > 0 && html`<h3>Players</h3><ul>${r.players.map((p) => html`<li><a href="/player/${p.id}">${flag(p.flag)}<span>${p.name}<span class="sub">${[p.position, p.team].filter(Boolean).join(', ')}</span></span></a></li>`)}</ul>`}
  ${!pastFirst(r, q) && pastPlayers(r)}`;
export const found = (r) => r.competitions.length + r.teams.length + r.players.length + (r.past?.length || 0);

export const searchNote = (r) => (r.pastPending ? html`<p class="sub">Looking for past players</p>`
  : r.pastFailed ? html`<p class="sub">Past players could not be loaded. Search again in a minute.</p>` : '');
export const searchPage = {
  title: () => 'Search',
  poll: ({ r }) => (r.pastPending ? 1000 : 0),
  async load({ query }) {
    const q = (query.get('q') || '').trim();
    return { q, r: await get(`/search?q=${encodeURIComponent(q)}`, 300e3) };
  },
  render: ({ q, r }) => (q.length < 2 ? empty('Search FootStats', 'Type at least two letters in the search box above.')
    : html`<div class="page-head"><h1>Results for “${q}”</h1></div>${found(r) || r.pastPending || r.pastFailed ? html`<div class="panel results-page">${results(r, q)}${searchNote(r)}</div>` : empty('Nothing found', 'Check the spelling, or try a surname or club name.')}`),
};
