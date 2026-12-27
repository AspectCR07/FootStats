import { html, request, get, optional, session, toast } from './lib.js';
import { wireCharts } from './charts.js';
import * as matches from './views/matches.js';
import * as match from './views/match.js';
import * as competition from './views/competition.js';
import * as team from './views/team.js';
import * as player from './views/player.js';
import { legend, legendsPage } from './views/legends.js';
import { competitionsPage, teamsPage, playersPage, coachesPage, searchPage, searchNote, results, found } from './views/lists.js';
import { signin, signup, account } from './views/account.js';

const ROUTES = [
  [/^\/$/, matches], [/^\/match\/(?<id>\d+)$/, match], [/^\/competitions$/, competitionsPage],
  [/^\/competition\/(?<slug>[\w.]+)$/, competition], [/^\/teams$/, teamsPage], [/^\/team\/(?<id>\d+)$/, team],
  [/^\/players$/, playersPage], [/^\/player\/(?<id>\d+)$/, player], [/^\/legends$/, legendsPage], [/^\/legend\/(?<id>Q\d+)$/, legend], [/^\/coaches$/, coachesPage],
  [/^\/search$/, searchPage], [/^\/signin$/, signin], [/^\/signup$/, signup], [/^\/account$/, account],
];
const SECTION = { competition: '/competitions', team: '/teams', player: '/players', legend: '/players', legends: '/players', match: '/', '': '/' };

const main = document.querySelector('#main');
let visit = 0, timer = 0, shown = '', stale = null;

function paintAccount() {
  document.querySelector('#account').innerHTML = session.user
    ? html`<a class="button" href="/account">${session.user.name.split(' ')[0]}</a>` : html`<a class="button" href="/signin">Sign in</a>`;
}

const scoresOf = (d) => new Map((d.matches || (d.m ? [d.m] : [])).filter((m) => m.state === 'in').map((m) => [m.id, m]));
function announceGoals(before, after) {
  const old = scoresOf(before);
  for (const [id, m] of scoresOf(after)) {
    const was = old.get(id);
    if (was && m.home.score + m.away.score > was.home.score + was.away.score) {
      toast(`Goal! ${m.home.short} ${m.home.score}-${m.away.score} ${m.away.short}`);
    }
  }
}

function paint(markup) {
  if (markup === shown) return false;
  // Keep opened sections and keyboard focus when live data refreshes the page.
  const open = [...main.querySelectorAll('details')].map((d) => d.open);
  const focus = document.activeElement?.closest?.('#main a')?.getAttribute('href');
  const refresh = shown !== '';
  main.innerHTML = markup;
  shown = markup;
  if (refresh) {
    main.querySelectorAll('details').forEach((d, i) => { if (open[i] !== undefined) d.open = open[i]; });
    if (focus) main.querySelector(`a[href="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }
  main.querySelectorAll('.tabs [aria-current], .days [aria-current]').forEach((el) => {
    el.parentElement.scrollLeft = el.offsetLeft - el.parentElement.clientWidth / 2 + el.clientWidth / 2;
  });
  wireCharts(main);
  themeLogos();
  return true;
}

async function show({ scroll = true } = {}) {
  const id = ++visit;
  clearTimeout(timer);
  stale = null;
  paintAccount();
  const url = new URL(location.href);
  const [view, params] = ROUTES.map(([re, v]) => [v, re.exec(url.pathname)]).filter(([, m]) => m).map(([v, m]) => [v, m.groups || {}])[0] || [];
  const first = url.pathname.split('/')[1];
  const section = SECTION[first] ?? `/${first}`;
  document.querySelectorAll('.site-header nav a').forEach((a) =>
    (a.getAttribute('href') === section ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  main.setAttribute('aria-busy', 'true');
  const context = { params, query: url.searchParams };

  const run = async (previous) => {
    const data = await view.load(context);
    if (id !== visit) return;
    if (previous) announceGoals(previous, data);
    if (!previous) shown = '';
    paint(String(view.render(data)));
    document.title = `${view.title(data)} | FootStats`;
    if (!previous) {
      main.removeAttribute('aria-busy');
      if (scroll) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
      view.after?.(main, data, go);
    }
    plan(data);
  };
  // Refresh live pages, pausing while the tab is hidden.
  const plan = (data) => {
    const wait = view.poll?.(data);
    if (!wait) return;
    const again = () => {
      if (id !== visit) return;
      if (document.hidden) { stale = again; return; }
      run(data).catch(() => { if (id === visit) timer = setTimeout(again, 30e3); });
    };
    timer = setTimeout(again, wait);
  };

  try {
    if (!view) throw Object.assign(new Error('There is no page at this address.'), { status: 404 });
    await run(null);
  } catch (err) {
    if (id !== visit) return;
    console.error(err);
    main.removeAttribute('aria-busy');
    shown = '';
    const missing = err.status === 404;
    document.title = 'FootStats';
    main.innerHTML = html`<div class="empty"><h1>${missing ? 'Page not found' : 'This page did not load'}</h1><p>${missing ? err.message : err.status === undefined ? 'Something went wrong on this page.' : err.message}</p>
      <p>${missing ? html`<a class="button primary" href="/">See today's matches</a>` : html`<button class="button primary" data-retry>Try again</button>`}</p></div>`;
  }
}

function go(to, options) {
  history.pushState(null, '', to);
  show(options);
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && stale) { const again = stale; stale = null; again(); } });
addEventListener('popstate', () => show({ scroll: false }));

document.addEventListener('click', async (e) => {
  const link = e.target.closest('a[href]');
  if (link && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
    && !link.target && link.origin === location.origin && !link.getAttribute('href').startsWith('#')) {
    e.preventDefault();
    closeResults();
    go(link.href, { scroll: !link.closest('.tabs, .days, .month') });
    return;
  }
  if (e.target.closest('[data-retry]')) show();
  if (e.target.closest('[data-signout]')) {
    try { await request('POST', '/signout'); session.user = null; go('/'); } catch (err) { toast(err.message); }
  }
  const follow = e.target.closest('[data-follow]');
  if (follow) {
    if (!session.user) return go(`/signin?next=${encodeURIComponent(location.pathname)}`);
    const on = follow.getAttribute('aria-pressed') === 'true';
    follow.disabled = true;
    try {
      session.user = (await request(on ? 'DELETE' : 'PUT', `/me/teams/${follow.dataset.follow}`)).user;
      follow.setAttribute('aria-pressed', String(!on));
      follow.classList.toggle('on', !on);
      follow.textContent = on ? 'Follow' : 'Following';
      toast(on ? `You no longer follow ${follow.dataset.name}` : `You are following ${follow.dataset.name}`);
    } catch (err) { toast(err.message); }
    follow.disabled = false;
  }
});

// Pickers write their value into the address, so every view can be linked to.
document.addEventListener('change', (e) => {
  const key = e.target.dataset?.param;
  if (!key) return;
  const url = new URL(location.href);
  if (e.target.value) url.searchParams.set(key, e.target.value); else url.searchParams.delete(key);
  go(url.pathname + url.search, { scroll: false });
});

// Missing crests fall back to the team's initials.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.dataset.light && img.getAttribute('src') === img.dataset.dark) {
    // No dark version of this crest exists.
    delete img.dataset.dark;
    img.src = img.dataset.light;
  } else if (img.classList.contains('crest')) {
    const span = document.createElement('span');
    span.className = 'crest none';
    span.style.cssText = `width:${img.width}px;height:${img.height}px`;
    span.textContent = img.dataset.abbr;
    img.replaceWith(span);
  } else img.remove();
}, true);

// Search suggestions
const form = document.querySelector('.search'), input = form.querySelector('input'), box = form.querySelector('.results');
let typing = 0;
const closeResults = () => { clearTimeout(typing); box.hidden = true; };
input.addEventListener('input', () => {
  clearTimeout(typing);
  const q = input.value.trim();
  if (q.length < 2) return closeResults();
  const look = async () => {
    const r = await optional(get(`/search?q=${encodeURIComponent(q)}`, 300e3));
    if (!r || input.value.trim() !== q || document.activeElement !== input) return;
    box.innerHTML = found(r) || r.pastPending || r.pastFailed ? html`${results(r, q)}${searchNote(r)}` : html`<p>Nothing found for “${q}”.</p>`;
    box.hidden = false;
    themeLogos();
    if (r.pastPending) typing = setTimeout(look, 1000);
  };
  typing = setTimeout(look, 250);
});
form.addEventListener('submit', (e) => { e.preventDefault(); closeResults(); input.blur(); go(`/search?q=${encodeURIComponent(input.value.trim())}`); });
form.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { input.focus(); closeResults(); }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const links = [...box.querySelectorAll('a')];
  if (box.hidden || !links.length) return;
  e.preventDefault();
  const i = links.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
  (links[i] || (i < 0 ? input : links[0])).focus();
});
document.addEventListener('pointerdown', (e) => { if (!form.contains(e.target)) closeResults(); });
form.addEventListener('focusout', (e) => { if (e.relatedTarget && !form.contains(e.relatedTarget)) closeResults(); });

// Theme
const system = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (document.documentElement.dataset.theme || (system.matches ? 'dark' : 'light')) === 'dark';
function themeLogos() {
  const dark = isDark();
  document.querySelectorAll('img[data-dark]').forEach((img) => {
    img.dataset.light ||= img.getAttribute('src');
    const want = dark ? img.dataset.dark : img.dataset.light;
    if (img.getAttribute('src') !== want) img.src = want;
  });
}
document.querySelector('#theme').addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* applies to this visit only */ }
  themeLogos();
});
system.addEventListener('change', themeLogos);

session.user = (await optional(get('/me')))?.user || null;
show();
