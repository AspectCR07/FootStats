import { html, get, optional, session, isoDay, fromIso, addDays, longDay, shortDay, time } from '../lib.js';
import { scoreboard, timeline, matchList, compLogo, table, newsList, empty, crest } from '../parts.js';

const dayName = (d, today) => {
  const diff = Math.round((d - today) / 864e5);
  return ({ '-1': 'Yesterday', 0: 'Today', 1: 'Tomorrow' })[diff] || new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(d);
};

function pickFeatured(matches) {
  const mine = (m) => [m.home.id, m.away.id].some((id) => session.user?.teams.includes(id));
  const best = (state, latest) => matches.filter((m) => m.state === state && m.competition.slug)
    .sort((a, b) => mine(b) - mine(a) || a.competition.rank - b.competition.rank
      || (latest ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)))[0];
  return best('in') || best('pre') || best('post', true);
}

export async function load({ query }) {
  const today = fromIso(isoDay(new Date()));
  const day = /^\d{4}-\d\d-\d\d$/.test(query.get('date') || '') ? fromIso(query.get('date')) : today;
  const isToday = +day === +today;
  const { matches } = await get(`/matches?from=${day.toISOString()}&to=${addDays(day, 1).toISOString()}`);
  const featured = isToday ? pickFeatured(matches) : null;
  const league = 'eng.1';
  const [standings, news, mine] = await Promise.all([
    optional(get(`/competitions/${league}/table`, 60e3)),
    optional(get('/news', 300e3)),
    session.user?.teams.length ? optional(get('/me/teams', 60e3)) : null,
  ]);
  return { today, day, isToday, matches, featured, standings, league, news, mine: mine?.teams || [] };
}

export const title = () => 'Live scores';
export const poll = (d) => {
  if (!d.isToday && !d.matches.some((m) => m.state === 'in')) return 0;
  const soon = d.matches.some((m) => m.state === 'in' || (m.state === 'pre' && Date.parse(m.date) < Date.now() + 5 * 60e3));
  return soon ? 15e3 : 90e3;
};

export function render(d) {
  const live = d.matches.filter((m) => m.state === 'in').length;
  const groups = new Map();
  for (const m of d.matches) {
    const key = m.competition.id || m.competition.name;
    if (!groups.has(key)) groups.set(key, { c: m.competition, list: [] });
    groups.get(key).list.push(m);
  }
  const all = [...groups.values()];
  const main = all.filter((g) => g.c.slug), other = all.filter((g) => !g.c.slug);
  const group = ({ c, list }) => html`<section class="group"><h2>${compLogo(c)}${c.slug ? html`<a href="/competition/${c.slug}">${c.name}</a>` : c.name}</h2>${matchList(list)}</section>`;
  const days = [-3, -2, -1, 0, 1, 2, 3].map((n) => addDays(d.day, n));
  const rows = d.standings?.groups[0]?.rows || [];

  return html`
    <h1 class="sr">Football matches on ${longDay(d.day)}</h1>
    ${d.featured && html`<section class="featured" aria-label="Featured match">
      <a class="board-link" href="/match/${d.featured.id}">${scoreboard(d.featured, { link: true })}</a>
      ${timeline(d.featured)}
      <p class="caption">${d.featured.competition.name}${d.featured.competition.round && `, ${d.featured.competition.round}`}${d.featured.venue && ` at ${d.featured.venue}`}</p>
    </section>`}
    <div class="columns">
      <div>
        <nav class="days" aria-label="Choose a day">
          ${days.map((x) => html`<a href="${+x === +d.today ? '/' : `/?date=${isoDay(x)}`}" ${+x === +d.day && html`aria-current="date"`}><b>${dayName(x, d.today)}</b><span>${shortDay(x)}</span></a>`)}
          <label class="date"><span class="sr">Pick a date</span><input type="date" value="${isoDay(d.day)}" data-param="date"></label>
        </nav>
        <p class="count">${d.matches.length ? `${d.matches.length} ${d.matches.length === 1 ? 'match' : 'matches'}${live ? `, ${live} live now` : ''}` : ''}</p>
        ${!d.matches.length && empty('No matches on this day', 'Choose another day above to see its matches.')}
        ${main.map(group)}
        ${other.length > 0 && html`<details class="more" id="other" ${main.length ? '' : html`open`}><summary>${other.length} more ${other.length === 1 ? 'competition' : 'competitions'}</summary>${other.map(group)}</details>`}
      </div>
      <aside>
        ${d.mine.length > 0 && html`<section class="panel"><h2>Your teams</h2><ul class="mine-list">${d.mine.map((t) => html`<li>${crest(t, 32)}<div><a href="/team/${t.id}">${t.name}</a>
          ${t.next ? html`<a class="sub" href="/match/${t.next.id}">${t.next.home.id === t.id ? `${t.next.away.short} at home` : `Away to ${t.next.home.short}`}, ${shortDay(t.next.date)} ${time(t.next.date)}</a>` : html`<span class="sub">No match scheduled</span>`}</div></li>`)}</ul></section>`}
        ${rows.length > 0 && html`<section class="panel"><h2><a href="/competition/${d.league}">Premier League table</a></h2>${table(rows, { limit: 8, compact: true, highlight: session.user?.teams })}</section>`}
        ${d.news?.articles.length > 0 && html`<section class="panel"><h2>News</h2>${newsList(d.news.articles)}</section>`}
      </aside>
    </div>`;
}
