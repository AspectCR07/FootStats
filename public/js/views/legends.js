import { html, get, fullDay } from '../lib.js';
import { empty } from '../parts.js';
import { coachPhoto, playerTabs } from './lists.js';

const span = (s) => (s.from && s.to ? (s.from === s.to ? s.from : `${s.from} to ${s.to}`) : s.from ? `From ${s.from}` : s.to ? `Until ${s.to}` : 'Dates not recorded');
const spells = (list, what) => html`<div class="scroll"><table class="table squad"><thead><tr><th class="name">${what}</th><th>Years</th><th>Played</th><th>Goals</th></tr></thead>
  <tbody>${list.map((s) => html`<tr><th scope="row" class="name">${s.team}</th><td>${span(s)}</td><td>${s.played ?? '–'}</td><td>${s.goals ?? '–'}</td></tr>`)}</tbody></table></div>`;

export function careerTables(c) {
  if (!c.clubs.length && !c.national.length) return '';
  return html`<section class="panel"><h2>Career</h2>${c.clubs.length > 0 && spells(c.clubs, 'Club')}
    ${c.national.length > 0 && html`<h3>National team</h3>${spells([...c.national].sort((a, b) => a.youth - b.youth), 'Team')}`}
    <p class="sub source">From Wikidata. Figures are usually league matches only, and some may be missing or out of date.</p></section>`;
}

export const legendsPage = {
  title: () => 'All-time greats',
  load: () => get('/legends', 3600e3),
  render: ({ players }) => html`<div class="page-head"><div><h1>All-time greats</h1><p>Careers of some of the best to have played. Search above to find other past players.</p></div></div>${playerTabs('legends')}
    ${players.length ? html`<ul class="greats">${players.map((p) => html`<li><a href="/legend/${p.id}">${coachPhoto(p)}<span><b>${p.name}</b><span class="sub">${p.countries[0]}</span>
      <span class="sub">${p.died ? `${p.born?.slice(0, 4)} to ${p.died.slice(0, 4)}` : p.born && `Born ${p.born.slice(0, 4)}`}</span></span></a></li>`)}</ul>` : empty('No players to show', 'Try again in a few minutes.')}`,
};

const date = (d) => (d.endsWith('-01-01') ? d.slice(0, 4) : fullDay(`${d}T12:00`));
export const legend = {
  title: (p) => p.name,
  load: ({ params }) => get(`/legends/${params.id}`, 3600e3),
  render: (p) => html`<header class="club-head player" style="--club:#1b3fae;--on-club:#ffffff">
      ${p.photo && html`<img class="portrait ${p.cutout && 'cutout'}" src="${p.photo}" alt="${p.name}">`}
      <div><h1>${p.name}</h1><p>${[p.positions.join(', ').replace(/^./, (c) => c.toUpperCase()), p.countries.join(', ')].filter(Boolean).join('. ')}</p></div></header>
    <div class="columns"><div>
      ${p.about && html`<section class="panel"><h2>About</h2><p class="season-line">${p.about}</p><p class="sub source">From <a href="${p.wikipedia}" target="_blank" rel="noopener">Wikipedia</a>, under CC BY-SA.</p></section>`}
      ${careerTables(p) || empty('No career record', 'Clubs have not been recorded for this player.')}
    </div><aside>
      <section class="panel"><h2>Profile</h2><dl class="facts">${p.born && html`<div><dt>Born</dt><dd>${date(p.born)}</dd></div>`}${p.died && html`<div><dt>Died</dt><dd>${date(p.died)}</dd></div>`}
        ${p.countries.length > 0 && html`<div><dt>Country</dt><dd>${p.countries.join(', ')}</dd></div>`}${p.height && html`<div><dt>Height</dt><dd>${p.height}</dd></div>`}</dl></section>
      ${p.awards.length > 0 && html`<section class="panel"><h2>Awards</h2><ul class="awards">${p.awards.slice(0, 12).map((a) => html`<li>${a.name}${a.years.length > 0 && html`<span class="sub">${a.years.join(', ')}</span>`}</li>`)}</ul></section>`}
    </aside></div>`,
};
