// Pieces of markup shared by several pages.
import { html, time, shortDay, kits, safeUrl, ago, follows } from './lib.js';

// Large crests sit on club colours and keep their normal version.
const darkCrest = (url, size) => (size <= 44 && url.includes('/500/') ? html`data-dark="${url.replace('/500/', '/500-dark/')}"` : '');
export const crest = (t, size = 24) => (t?.logo
  ? html`<img class="crest" src="${t.logo}" alt="" width="${size}" height="${size}" loading="lazy" ${darkCrest(t.logo, size)} data-abbr="${t.abbr || (t.name || '?').slice(0, 3)}">`
  : html`<span class="crest none" style="width:${size}px;height:${size}px">${(t?.abbr || t?.name || '?').slice(0, 3)}</span>`);
export const flag = (src) => src && html`<img class="flag" src="${src}" alt="" width="20" height="20" loading="lazy">`;
export const compLogo = (c, size = 24) => c.logo && html`<picture class="comp-logo"><img src="${c.logo}" data-dark="${c.logoDark}" alt="" width="${size}" height="${size}" loading="lazy"></picture>`;

const ICONS = {
  goal: html`<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#fff" stroke="#101c3a" stroke-width="1.4"/><path d="M8 4.8l3 2.2-1.1 3.5H6.1L5 7z" fill="#101c3a"/></svg>`,
  yellow: html`<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="2" width="8" height="12" rx="1.5" fill="#f5c400"/></svg>`,
  red: html`<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="2" width="8" height="12" rx="1.5" fill="#d9252a"/></svg>`,
  sub: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 13V4M2 7l3-3 3 3" fill="none" stroke="#12924f" stroke-width="2"/><path d="M11 3v9M8 9l3 3 3-3" fill="none" stroke="#d9252a" stroke-width="2"/></svg>`,
  miss: html`<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#d9252a" stroke-width="1.6"/><path d="M5.5 5.5l5 5m0-5l-5 5" stroke="#d9252a" stroke-width="1.6"/></svg>`,
};
export const icon = (type) => ({ goal: ICONS.goal, penalty: ICONS.goal, 'own-goal': ICONS.goal, yellow: ICONS.yellow,
  red: ICONS.red, sub: ICONS.sub, 'penalty-missed': ICONS.miss })[type] || '';
export const EVENT_NAMES = { goal: 'Goal', penalty: 'Penalty', 'own-goal': 'Own goal', yellow: 'Yellow card', red: 'Red card',
  sub: 'Substitution', 'penalty-missed': 'Penalty missed', var: 'VAR' };

export function statusText(m) {
  if (m.state === 'pre') return m.timeKnown ? time(m.date) : 'Time to be set';
  if (m.state === 'in') return m.halfTime ? 'Half-time' : m.clock || m.label;
  if (m.state === 'off') return m.label;
  return m.label === 'FT' ? 'Full time' : m.label;
}
const shortStatus = (m) => (m.state === 'post' && m.label === 'FT' ? 'FT' : m.halfTime ? 'HT' : m.state === 'pre' && !m.timeKnown ? 'TBC' : statusText(m));

export const matchRow = (m, { date = false } = {}) => html`
  <li class="match ${m.state}"><a href="/match/${m.id}">
    <span class="when">${date && html`<span>${shortDay(m.date)}</span>`}<b>${shortStatus(m)}</b></span>
    <span class="side home ${m.home.winner && 'won'}"><span class="team-name">${m.home.short}</span>${crest(m.home)}</span>
    <span class="score">${m.home.score === null ? html`<span class="versus">v</span>` : html`<b>${m.home.score}</b><b>${m.away.score}</b>`}</span>
    <span class="side away ${m.away.winner && 'won'}">${crest(m.away)}<span class="team-name">${m.away.short}</span></span>
    <span class="note">${m.home.shootout !== null && m.away.shootout !== null ? `${m.home.shootout}-${m.away.shootout} on penalties` : date ? m.competition.name : ''}</span>
  </a></li>`;
export const matchList = (matches, options) => html`<ul class="matches">${matches.map((m) => matchRow(m, options))}</ul>`;

const surname = (name) => name || 'Goal';
/** The match as two club colours, split down the middle. */
export function scoreboard(m, { link = false, heading = 'h2' } = {}) {
  const scorers = (side) => {
    const by = new Map();
    for (const e of m.events.filter((x) => x.side === side && ['goal', 'penalty', 'own-goal', 'red'].includes(x.type) && !x.shootout)) {
      const name = surname(e.player || e.players?.[0]?.name);
      const key = `${name}${e.type === 'red' ? ' red' : ''}`;
      const suffix = e.type === 'penalty' ? ' (pen)' : e.type === 'own-goal' ? ' (og)' : '';
      by.set(key, { name, red: e.type === 'red', times: [...(by.get(key)?.times || []), e.clock + suffix] });
    }
    return html`<ul class="scorers">${[...by.values()].map((s) => html`<li>${s.red && icon('red')}${s.name} ${s.times.join(', ')}</li>`)}</ul>`;
  };
  const half = (side) => {
    const t = m[side];
    const name = html`${crest(t, 72)}<span>${t.name}</span>`;
    return html`<div class="half ${side}">
      <${raw(heading)} class="club">${link || !t.id || t.id.startsWith('-') ? name : html`<a href="/team/${t.id}">${name}</a>`}</${raw(heading)}>
      ${m.state === 'pre' || m.state === 'off' ? '' : html`<span class="big">${t.score}</span>`}
      ${scorers(side)}
    </div>`;
  };
  return html`<div class="board ${m.state}" style="${kits(m.home, m.away).style}">
    ${half('home')}${half('away')}
    <p class="state ${m.state}">${m.state === 'in' && html`<i class="pulse"></i>`}${m.state === 'pre' && `${shortDay(m.date)}, `}${statusText(m)}${m.home.shootout !== null && m.away.shootout !== null && html`<span>${m.home.shootout}-${m.away.shootout} on penalties</span>`}</p>
  </div>`;
}
const raw = (tag) => (tag === 'h1' ? html`h1` : html`h2`);

/** Goals and cards placed along the ninety minutes, home above and away below. */
export function timeline(m) {
  const marks = m.events.filter((e) => e.side && ['goal', 'penalty', 'own-goal', 'red', 'yellow', 'penalty-missed'].includes(e.type) && !e.shootout);
  if (m.state === 'pre' || m.state === 'off') return '';
  const end = Math.max(90, m.minute || 0, ...marks.map((e) => e.minute)) > 95 ? 120 : 90;
  const at = (min) => Math.min(100, (min / end) * 100);
  const done = m.state === 'post' ? 100 : at(m.minute || 0);
  const label = marks.map((e) => `${e.clock} ${EVENT_NAMES[e.type]}, ${m[e.side].name}`).join('. ');
  return html`<div class="timeline" role="img" aria-label="${label || 'No goals or cards yet'}">
    <span class="played" style="width:${done}%"></span>
    ${[0, 45, 90, ...(end === 120 ? [120] : [])].map((t) => html`<span class="tick" style="left:${at(t)}%">${t ? `${t}'` : ''}</span>`)}
    ${marks.map((e) => html`<span class="mark ${e.side} ${e.type}" style="left:${at(e.minute)}%" title="${e.clock} ${EVENT_NAMES[e.type]}">${icon(e.type)}</span>`)}
  </div>`;
}

export function table(rows, { limit, highlight = [], compact = false } = {}) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const zones = [...new Map(shown.filter((r) => r.zone).map((r) => [r.zone.name, r.zone])).values()];
  return html`<div class="scroll"><table class="table ${compact && 'compact'}">
    <thead><tr><th class="rank"><span class="sr">Position</span></th><th class="name">Team</th><th><abbr title="Played">P</abbr></th>
      ${!compact && html`<th class="opt"><abbr title="Won">W</abbr></th><th class="opt"><abbr title="Drawn">D</abbr></th><th class="opt"><abbr title="Lost">L</abbr></th><th class="opt"><abbr title="Goals for">GF</abbr></th><th class="opt"><abbr title="Goals against">GA</abbr></th>`}
      <th><abbr title="Goal difference">GD</abbr></th><th><abbr title="Points">Pts</abbr></th></tr></thead>
    <tbody>${shown.map((r) => html`<tr class="${highlight.includes(r.team.id) && 'mine'}">
      <td class="rank"><span class="${r.zone && 'zone'}" style="${r.zone ? `--zone:${/^#[0-9a-f]{3,8}$/i.test(r.zone.color) ? r.zone.color : '#8899bb'}` : ''}">${r.rank}</span></td>
      <th scope="row" class="name"><a href="/team/${r.team.id}">${crest(r.team)}<span>${compact ? r.team.short : r.team.name}</span></a></th><td>${r.played}</td>
      ${!compact && html`<td class="opt">${r.won}</td><td class="opt">${r.drawn}</td><td class="opt">${r.lost}</td><td class="opt">${r.goalsFor}</td><td class="opt">${r.goalsAgainst}</td>`}
      <td>${r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference}</td><td class="points">${r.points}</td></tr>`)}</tbody></table></div>
    ${!compact && zones.length ? html`<ul class="zones">${zones.map((z) => html`<li style="--zone:${/^#[0-9a-f]{3,8}$/i.test(z.color) ? z.color : '#8899bb'}">${z.name}</li>`)}</ul>` : ''}`;
}

export const newsList = (articles, limit = 6) => html`<ul class="news">${articles.slice(0, limit).map((a) => html`
  <li><a href="${safeUrl(a.url)}" target="_blank" rel="noopener">${a.image && html`<img src="${safeUrl(a.image)}" alt="" loading="lazy">`}
  <span><b>${a.headline}</b><time datetime="${a.published}">${ago(a.published)}</time></span></a></li>`)}</ul>`;

export const tabs = (path, items, current) => html`<nav class="tabs" aria-label="Sections">${items.map(([key, name], i) => html`
  <a href="${path}${i ? `?tab=${key}` : ''}" ${key === current ? html`aria-current="page"` : ''}>${name}</a>`)}</nav>`;

export const picker = (competitions, current, label = 'Competition') => html`<label class="picker"><span>${label}</span>
  <select data-param="competition">${competitions.map((c) => html`<option value="${c.slug}" ${c.slug === current && html`selected`}>${c.name}, ${c.area}</option>`)}</select></label>`;

export const formChips = (games) => html`<ul class="form">${games.map((g) => html`<li><a class="${g.result}" href="/match/${g.id}" title="${g.home ? 'Home' : 'Away'} to ${g.opponent}, ${g.score}">${g.result}<span class="sr"> ${g.home ? 'home to' : 'away at'} ${g.opponent}, ${g.score}</span></a></li>`)}</ul>`;
export const followButton = (t) => html`<button class="button ${follows(t.id) ? 'on' : ''}" data-follow="${t.id}" data-name="${t.name}" aria-pressed="${follows(t.id) ? 'true' : 'false'}">${follows(t.id) ? 'Following' : 'Follow'}</button>`;
export const empty = (title, text) => html`<div class="empty"><h2>${title}</h2><p>${text}</p></div>`;
export const pct = (v, max) => (max ? Math.round((v / max) * 1000) / 10 : 0);
