import { html, get, optional, clubStyle } from '../lib.js';
import { crest, flag, tabs, matchList, followButton, formChips, empty } from '../parts.js';
import { coachPhoto, since } from './lists.js';
import { safeUrl } from '../lib.js';

export async function load({ params, query }) {
  const tab = query.get('tab') || 'overview';
  const [t, about] = await Promise.all([get(`/teams/${params.id}`),
    tab === 'overview' ? optional(get(`/teams/${params.id}/about`, 3600e3)) : null]);
  return { t, about, tab };
}
export const title = ({ t }) => t.name;
export const poll = ({ t }) => ([...t.results.slice(0, 1), ...t.fixtures.slice(0, 1)].some((m) => m.state === 'in') ? 30e3 : 0);

const ORDER = ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'];
const place = (p) => (ORDER.indexOf(p) + 1 || 9);

function overview({ t, about }) {
  const done = t.results.filter((m) => m.state === 'post' && m.home.score !== null).slice(0, 5);
  const form = done.map((m) => {
    const home = m.home.id === t.id, us = home ? m.home : m.away, them = home ? m.away : m.home;
    return { id: m.id, home, opponent: them.name, score: `${m.home.score}-${m.away.score}`, result: us.score > them.score ? 'W' : us.score < them.score ? 'L' : 'D' };
  });
  const c = about?.club || {}, coach = about?.coach, founded = about?.founded;
  return html`<div class="columns"><div>
      <section class="group"><h2>Next matches</h2>${t.fixtures.length ? matchList(t.fixtures.slice(0, 5), { date: true }) : html`<p>No matches are scheduled.</p>`}</section>
      <section class="group"><h2>Latest results</h2>${done.length ? matchList(done, { date: true }) : html`<p>No results this season.</p>`}</section>
    </div><aside>
      ${form.length > 0 && html`<section class="panel"><h2>Form</h2>${formChips(form)}<p class="sub">Most recent first</p></section>`}
      ${coach && html`<section class="panel"><h2>Head coach</h2><div class="coach">${coachPhoto(coach)}<div><b>${coach.name}</b><span class="sub">${since(coach.since)}</span></div></div></section>`}
      ${(c.stadium || founded) && html`<section class="panel"><h2>Club</h2><dl class="facts">${founded && html`<div><dt>Founded</dt><dd>${founded}</dd></div>`}${c.stadium && html`<div><dt>Stadium</dt><dd>${c.stadium}</dd></div>`}${c.location && html`<div><dt>Location</dt><dd>${c.location}</dd></div>`}
        ${c.website && html`<div><dt>Website</dt><dd><a href="${safeUrl(c.website)}" target="_blank" rel="noopener">${c.website.replace(/^https?:\/\/(www\.)?/, '')}</a></dd></div>`}</dl>${c.about && html`<p class="about">${c.about}</p>`}</section>`}
    </aside></div>`;
}

const matches = ({ t }) => html`<div class="grid2 wide"><section class="group"><h2>Fixtures</h2>${t.fixtures.length ? matchList(t.fixtures, { date: true }) : html`<p>No matches are scheduled.</p>`}</section>
  <section class="group"><h2>Results</h2>${t.results.length ? matchList(t.results, { date: true }) : html`<p>No results this season.</p>`}</section></div>`;

function squad({ t }) {
  if (!t.squad.length) return empty('No squad listed', 'A squad list is not available for this team.');
  const groups = Map.groupBy ? Map.groupBy(t.squad, (p) => p.position) : t.squad.reduce((m, p) => m.set(p.position, [...(m.get(p.position) || []), p]), new Map());
  return [...groups].sort((a, b) => place(a[0]) - place(b[0])).map(([pos, list]) => html`<section class="panel"><h2>${pos}s</h2><div class="scroll"><table class="table squad">
    <thead><tr><th class="rank"><abbr title="Shirt number">No.</abbr></th><th class="name">Player</th><th class="opt">Age</th><th>Played</th>${pos === 'Goalkeeper' ? html`<th>Saves</th>` : html`<th>Goals</th><th>Assists</th>`}<th class="opt">Yellow</th><th class="opt">Red</th></tr></thead>
    <tbody>${[...list].sort((a, b) => b.played - a.played).map((p) => html`<tr><td class="rank">${p.number}</td><th scope="row" class="name"><a href="/player/${p.id}">${flag(p.flag)}<span>${p.name}</span></a></th><td class="opt">${p.age}</td><td>${p.played}</td>${pos === 'Goalkeeper' ? html`<td>${p.saves}</td>` : html`<td>${p.goals}</td><td>${p.assists}</td>`}<td class="opt">${p.yellow}</td><td class="opt">${p.red}</td></tr>`)}</tbody></table></div></section>`);
}

export function render(d) {
  const { t, tab } = d;
  return html`<header class="club-head" style="${clubStyle(t)}">${crest(t, 96)}<div><h1>${t.name}</h1><p>${t.standing || t.league?.name}${t.record && html`. Won, drawn, lost: ${t.record}`}</p></div>${followButton(t)}</header>
    ${tabs(`/team/${t.id}`, [['overview', 'Overview'], ['matches', 'Matches'], ['squad', 'Squad']], tab)}
    ${tab === 'squad' ? squad(d) : tab === 'matches' ? matches(d) : overview(d)}`;
}
