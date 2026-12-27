import { html, get, kits, longDay, time, fullDay, number } from '../lib.js';
import { scoreboard, timeline, tabs, icon, EVENT_NAMES, crest, formChips, empty, statusText, pct } from '../parts.js';

export async function load({ params, query }) {
  const m = await get(`/matches/${params.id}`);
  return { m, tab: query.get('tab') || 'summary' };
}
export const title = ({ m }) => (m.home.score === null ? `${m.home.short} v ${m.away.short}` : `${m.home.short} ${m.home.score}-${m.away.score} ${m.away.short}`);
export const poll = ({ m }) => {
  if (m.state === 'in') return 15e3;
  const wait = Date.parse(m.date) - Date.now();
  return m.state === 'pre' && wait < 90 * 60e3 ? 45e3 : 0;
};

const person = (p) => (p?.id ? html`<a href="/player/${p.id}">${p.name}</a>` : p?.name);

function summary(m) {
  const shown = m.events.filter((e) => e.type !== 'period' || /half begins|halftime|half ends|match ends|extra|end/i.test(e.text));
  const line = (e) => {
    const [a, b] = e.players;
    if (e.type === 'sub') return html`${person(a)}<span class="sub">${b ? html`for ${person(b)}` : 'Substitution'}</span>`;
    if (e.type === 'var') return html`VAR<span class="sub">${e.text}</span>`;
    return html`<b>${person(a) || EVENT_NAMES[e.type]}</b><span class="sub">${e.type === 'goal' ? (b ? html`Assist: ${person(b)}` : 'Goal') : EVENT_NAMES[e.type]}</span>`;
  };
  return html`<div class="columns">
    <section class="panel"><h2>Match events</h2>
      ${shown.length ? html`<ol class="events">${shown.map((e) => (e.type === 'period' ? html`<li class="period">${e.text}</li>`
        : html`<li class="${e.side}"><span class="min">${e.clock}</span><span class="ico">${icon(e.type)}</span><div>${line(e)}</div></li>`))}</ol>`
        : html`<p>${m.state === 'pre' ? `Kick-off is at ${time(m.date)} on ${longDay(m.date)}. Events appear here once the match starts.` : 'No events have been reported for this match.'}</p>`}
    </section>
    <aside><section class="panel"><h2>Match details</h2><dl class="facts">
      <div><dt>Competition</dt><dd>${m.competition.slug ? html`<a href="/competition/${m.competition.slug}">${m.competition.name}</a>` : m.competition.name}${m.competition.round && html`, ${m.competition.round}`}</dd></div>
      <div><dt>Kick-off</dt><dd>${longDay(m.date)}${m.timeKnown && html`, ${time(m.date)}`}</dd></div>
      ${m.venue && html`<div><dt>Venue</dt><dd>${m.venue}${m.city && !m.venue.includes(m.city) && `, ${m.city}`}</dd></div>`}
      ${m.attendance > 0 && html`<div><dt>Attendance</dt><dd>${number(m.attendance)}</dd></div>`}
    </dl></section>
    ${['home', 'away'].some((s) => m.form[s]?.length) && html`<section class="panel"><h2>Last five matches</h2>${['home', 'away'].map((s) => m.form[s]?.length > 0 && html`<div class="form-row">${crest(m[s])}<span>${m[s].short}</span>${formChips(m.form[s])}</div>`)}</section>`}
    </aside></div>`;
}

function stats(m) {
  if (!m.stats.length) return empty('No stats yet', m.state === 'pre' ? 'Team stats appear here once the match starts.' : 'Team stats are not recorded for this match.');
  return html`<section class="panel narrow" style="${kits(m.home, m.away).style}"><h2 class="versus-head"><span>${crest(m.home)}${m.home.short}</span><span>${m.away.short}${crest(m.away)}</span></h2>
    <ul class="versus-stats">${m.stats.map((s) => { const max = s.home + s.away; return html`<li><b>${s.home}${s.unit}</b><span>${s.label}</span><b>${s.away}${s.unit}</b>
      <i class="share home"><i style="width:${pct(s.home, max)}%"></i></i><i class="share away"><i style="width:${pct(s.away, max)}%"></i></i></li>`; })}</ul></section>`;
}

// Position labels, deepest line first, then left to right.
const depth = (p) => (p === 'G' ? 0 : /^(CD|LB|RB|LWB|RWB|SW-)/.test(p) ? 1 : /^(DM|SW)/.test(p) ? 2 : /^(CM|LM|RM|M)/.test(p) ? 3 : /^AM/.test(p) ? 4 : /^CF/.test(p) ? 5 : 6);
const lateral = (p) => (/-L$/.test(p) ? -1 : /-R$/.test(p) ? 1 : /^L/.test(p) ? -2 : /^R/.test(p) ? 2 : 0);
export function rowsOf(lineup) {
  const shape = [1, ...(lineup.formation || '').split('-').map(Number).filter(Boolean)];
  const sorted = [...lineup.starters].sort((a, b) => depth(a.position) - depth(b.position));
  if (shape.reduce((a, b) => a + b, 0) !== sorted.length) return null;
  return shape.map((n) => sorted.splice(0, n).sort((a, b) => lateral(a.position) - lateral(b.position)));
}

function lineups(m) {
  if (!m.lineups.home?.starters.length && !m.lineups.away?.starters.length) return empty('Lineups are not out yet', 'Teams usually name their lineups about an hour before kick-off.');
  const marks = (p) => html`${Array.from({ length: p.goals }, () => icon('goal'))}${p.yellow > 0 && icon('yellow')}${p.red > 0 && icon('red')}${(p.subbedIn || p.subbedOut) && icon('sub')}`;
  const half = (side) => {
    const rows = m.lineups[side] && rowsOf(m.lineups[side]);
    return rows && html`<div class="pitch-half ${side}">${rows.map((r) => html`<div class="line">${r.map((p) => html`<a href="/player/${p.id}"><span class="shirt">${p.number}</span><span class="nm">${p.short}</span></a>`)}</div>`)}</div>`;
  };
  const drawn = [half('home'), half('away')];
  const list = (players) => html`<ul class="squad-list">${players.map((p) => html`<li><span class="num">${p.number}</span>${person(p)}<span class="marks">${marks(p)}</span></li>`)}</ul>`;
  return html`<div class="lineups" style="${kits(m.home, m.away).style}">
    ${drawn[0] && drawn[1] && html`<div class="pitch" role="group" aria-label="Starting lineups on the pitch">${drawn}</div>`}
    <div class="sheets">${['home', 'away'].map((s) => m.lineups[s] && html`<section class="panel"><h2>${crest(m[s])}${m[s].short}${m.lineups[s].formation && html`<span class="sub">${m.lineups[s].formation}</span>`}</h2>
      ${list(m.lineups[s].starters)}${m.lineups[s].bench.length > 0 && html`<h3>Substitutes</h3>${list(m.lineups[s].bench)}`}</section>`)}</div></div>`;
}

const commentary = (m) => (m.commentary.length
  ? html`<section class="panel narrow"><h2>Commentary</h2><ol class="commentary">${m.commentary.map((c) => html`<li class="${c.type}"><span class="min">${c.clock}</span><span class="ico">${icon(c.type)}</span><p>${c.text}</p></li>`)}</ol></section>`
  : empty('No commentary', m.state === 'pre' ? 'Live commentary starts at kick-off.' : 'Commentary was not provided for this match.'));

const meetings = (m) => (m.meetings.length
  ? html`<section class="panel narrow"><h2>Previous meetings</h2><ul class="matches">${m.meetings.map((x) => html`<li class="match post"><a href="/match/${x.id}"><span class="when"><b>${fullDay(x.date)}</b></span>
    <span class="side home"><span class="team-name">${x.home.short}</span>${crest(x.home)}</span><span class="score"><b>${x.home.score}</b><b>${x.away.score}</b></span><span class="side away">${crest(x.away)}<span class="team-name">${x.away.short}</span></span></a></li>`)}</ul></section>`
  : empty('No recent meetings', 'These teams have not met in the matches on record.'));

const VIEWS = { summary, stats, lineups, commentary, meetings };
export const render = ({ m, tab }) => html`
  <h1 class="sr">${m.home.name} v ${m.away.name}, ${statusText(m)}</h1>
  <section class="featured">${scoreboard(m)}${timeline(m)}</section>
  ${tabs(`/match/${m.id}`, [['summary', 'Summary'], ['stats', 'Stats'], ['lineups', 'Lineups'], ['commentary', 'Commentary'], ['meetings', 'Meetings']], tab)}
  ${(VIEWS[tab] || summary)(m)}`;
