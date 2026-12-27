import { html, get, optional, clubStyle, fullDay } from '../lib.js';
import { crest, flag } from '../parts.js';
import { careerTables } from './legends.js';

export async function load({ params }) {
  const p = await get(`/players/${params.id}`, 300e3);
  const extra = p.photo ? null : await optional(get(`/players/${params.id}/photo`, 3600e3));
  return { p, photo: p.photo || extra?.photo || null, cutout: Boolean(extra?.cutout) };
}
// The career lookup can take a few seconds, so it fills in after the page shows.
export async function after(root, { p }) {
  const slot = root.querySelector('[data-career]');
  const found = (await optional(get(`/players/${p.id}/career`, 3600e3)))?.career;
  const markup = found && String(careerTables(found));
  if (markup) {
    slot.innerHTML = markup;
    slot.hidden = false;
  }
}
export const title = ({ p }) => p.name;

// ESPN sends day/month/year here.
const born = (s) => { const m = /^(\d+)\/(\d+)\/(\d{4})$/.exec(s || ''); const d = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(s); return Number.isNaN(+d) ? null : fullDay(d); };

export function render({ p, photo, cutout }) {
  const total = (k) => p.seasons.reduce((s, x) => s + (x[k] || 0), 0);
  return html`<header class="club-head player" style="${clubStyle(p.team)}">
      ${photo ? html`<img class="portrait ${cutout && 'cutout'}" src="${photo}" alt="${p.name}">` : p.number && html`<span class="shirt-number" aria-hidden="true">${p.number}</span>`}
      <div><h1>${p.name}</h1><p>${[p.position, p.number && `number ${p.number}`].filter(Boolean).join(', ')}</p>${p.team && html`<p><a class="team-link" href="/team/${p.team.id}">${crest(p.team, 28)}${p.team.name}</a></p>`}</div></header>
    <div class="columns"><div>
      <section class="panel"><h2>This season</h2>${p.seasons.length ? html`<div class="scroll"><table class="table squad">
        <thead><tr><th class="name">Competition</th><th>Starts</th><th>Goals</th><th>Assists</th><th class="opt">Shots</th><th class="opt">On target</th><th class="opt">Yellow</th><th class="opt">Red</th></tr></thead>
        <tbody>${p.seasons.map((s) => html`<tr><th scope="row" class="name">${s.slug ? html`<a href="/competition/${s.slug}">${s.competition}</a>` : s.competition}</th><td>${s.starts}</td><td>${s.goals}</td><td>${s.assists}</td><td class="opt">${s.shots}</td><td class="opt">${s.onTarget}</td><td class="opt">${s.yellow}</td><td class="opt">${s.red}</td></tr>`)}</tbody>
        ${p.seasons.length > 1 && html`<tfoot><tr><th scope="row" class="name">Total</th>${['starts', 'goals', 'assists'].map((k) => html`<td>${total(k)}</td>`)}${['shots', 'onTarget', 'yellow', 'red'].map((k) => html`<td class="opt">${total(k)}</td>`)}</tr></tfoot>`}</table></div>` : html`<p>No appearances recorded this season.</p>`}</section>
      ${p.recent.length > 0 && html`<section class="panel"><h2>Latest appearances</h2><div class="scroll"><table class="table squad"><thead><tr><th class="name">Opponent</th><th>Result</th><th class="opt">Role</th><th>Goals</th><th>Assists</th><th class="opt">Shots</th></tr></thead>
        <tbody>${p.recent.map((g) => html`<tr><th scope="row" class="name"><a href="/match/${g.id}">${crest({ logo: g.opponentLogo, name: g.opponent })}<span>${g.opponent}<span class="sub">${g.home ? 'Home' : 'Away'}, ${fullDay(g.date)}</span></span></a></th><td>${g.result} ${g.score}</td><td class="opt">${g.role}</td><td>${g.goals}</td><td>${g.assists}</td><td class="opt">${g.shots}</td></tr>`)}</tbody></table></div></section>`}
      <div data-career hidden></div>
    </div><aside>
      <section class="panel"><h2>Profile</h2><dl class="facts">${p.country && html`<div><dt>Country</dt><dd>${flag(p.flag)} ${p.country}</dd></div>`}${p.age && html`<div><dt>Age</dt><dd>${p.age}</dd></div>`}${born(p.born) && html`<div><dt>Born</dt><dd>${born(p.born)}</dd></div>`}${p.height && html`<div><dt>Height</dt><dd>${p.height}</dd></div>`}${p.weight && html`<div><dt>Weight</dt><dd>${p.weight}</dd></div>`}</dl></section>
      ${p.history.length > 0 && html`<section class="panel"><h2>Teams</h2><ul class="mine-list">${p.history.map((t) => html`<li>${crest(t, 32)}<div><a href="/team/${t.id}">${t.name}</a><span class="sub">${t.seasons}</span></div></li>`)}</ul></section>`}
    </aside></div>`;
}
