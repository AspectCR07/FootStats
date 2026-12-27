import { fileURLToPath } from 'node:url';
import express from 'express';
import * as espn from './espn.js';
import { coaches } from './coaches.js';
import { careerOf, greats, legend, searchPast } from './legends.js';
import { club, legendPhoto, playerPhoto } from './sportsdb.js';
import { COMPETITIONS, competitionBySlug } from './competitions.js';
import { authRoutes } from './auth.js';
import { HttpError } from './http.js';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const DAY = 24 * 60 * 60 * 1000;

// Addresses from the first version of the site.
const MOVED = {
  'index.html': '/', 'logout.html': '/', 'after.html': '/', 'teams.html': '/teams', 'players.html': '/players',
  'player-details.html': '/players', 'coaches.html': '/coaches', 'coach.html': '/coaches',
  'leagues.html': '/competitions', 'leaguestandings.html': '/competition/eng.1',
  'mostwins.html': '/competition/eng.1?tab=stats', 'topplayer.html': '/players', 'playerassist.html': '/players',
  'signin.html': '/signin', 'signup.html': '/signup',
};

const CSP = [
  "default-src 'self'", "img-src 'self' https: data:", "style-src 'self' 'unsafe-inline'",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

async function search(q) {
  // Past players are slower to look up the first time. Do not hold the rest
  // back for long: say they are pending, and the page asks again shortly.
  const slow = new Promise((done) => { setTimeout(done, 1500, null).unref(); });
  const [now, past] = await Promise.allSettled([espn.search(q), Promise.race([searchPast(q), slow])]);
  if (now.status === 'rejected' && past.status === 'rejected') throw now.reason;
  return { competitions: [], teams: [], players: [], ...now.value, past: past.value || [], pastPending: past.value === null, pastFailed: past.status === 'rejected' };
}

export function createApp({ db }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({ 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    next();
  });

  const api = express.Router();
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.use(express.json({ limit: '10kb' }));

  const comp = (req) => {
    const found = competitionBySlug(req.params.slug);
    if (!found) throw new HttpError(404, 'Competition not found.');
    return found;
  };
  const id = (req) => {
    if (!/^\d{1,10}$/.test(req.params.id)) throw new HttpError(404, 'Not found.');
    return req.params.id;
  };
  const season = (req) => (/^20\d\d$/.test(req.query.season) ? req.query.season : undefined);

  api.get('/matches', async (req, res) => {
    const from = new Date(req.query.from), to = new Date(req.query.to);
    const span = to - from;
    if (!(span > 0 && span <= 2 * DAY)) throw new HttpError(400, 'Give a from and to time no more than two days apart.');
    res.json({ matches: await espn.matchesBetween(from, to) });
  });
  api.get('/matches/:id', async (req, res) => res.json(await espn.matchDetail(id(req))));

  api.get('/competitions', (req, res) => res.json({ competitions: COMPETITIONS }));
  api.get('/competitions/:slug/table', async (req, res) => {
    const c = comp(req);
    res.json(c.type === 'cup' ? { groups: [], season: null } : await espn.standings(c.slug, season(req)));
  });
  api.get('/competitions/:slug/leaders', async (req, res) => res.json(await espn.leaders(comp(req).slug, season(req))));
  api.get('/competitions/:slug/race', async (req, res) => res.json(await espn.race(comp(req).slug)));
  api.get('/competitions/:slug/matches', async (req, res) => {
    if (!/^20\d\d(0[1-9]|1[0-2])$/.test(req.query.month)) throw new HttpError(400, 'Give a month as YYYYMM.');
    res.json({ matches: await espn.month(comp(req).slug, req.query.month) });
  });
  api.get('/competitions/:slug/coaches', async (req, res) => {
    const c = comp(req);
    if (!c.wikidata) throw new HttpError(404, 'Coaches are not available for this competition.');
    res.json({ coaches: await coaches(c) });
  });
  api.get('/news', async (req, res) => {
    const c = competitionBySlug(req.query.competition);
    res.json({ articles: await espn.news(c ? c.slug : 'all') });
  });

  api.get('/teams/:id', async (req, res) => res.json(await espn.teamDetail(id(req))));
  api.get('/teams/:id/about', async (req, res) => {
    const team = await espn.teamDetail(id(req));
    const c = competitionBySlug(team.league?.slug);
    const [info, list] = await Promise.all([club(team), c?.wikidata ? coaches(c).catch(() => []) : []]);
    const entry = list.find((x) => x.team.id === team.id);
    res.json({ club: info, coach: entry?.coach || null, founded: entry?.founded || null });
  });
  api.get('/players/:id', async (req, res) => res.json(await espn.player(id(req))));
  api.get('/players/:id/photo', async (req, res) => res.json(await playerPhoto(await espn.player(id(req))) || { photo: null }));
  api.get('/players/:id/career', async (req, res) => res.json({ career: await careerOf(await espn.player(id(req))) }));
  api.get('/legends', async (req, res) => res.json(await greats()));
  api.get('/legends/:qid', async (req, res) => {
    if (!/^Q\d{1,10}$/.test(req.params.qid)) throw new HttpError(404, 'Player not found.');
    const person = await legend(req.params.qid);
    res.json({ ...person, ...(await legendPhoto(person) || { cutout: false }) });
  });
  api.get('/search', async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 60);
    res.json(q.length < 2 ? { competitions: [], teams: [], players: [], past: [] } : await search(q));
  });

  api.use(authRoutes({ db, teamSummary: espn.teamSummary }));
  api.use(() => { throw new HttpError(404, 'Not found.'); });
  app.use('/api', api);

  app.get('/:page.html', (req, res, next) => {
    const to = Object.hasOwn(MOVED, `${req.params.page}.html`) && MOVED[`${req.params.page}.html`];
    return to ? res.redirect(301, to) : next();
  });
  app.use(express.static(PUBLIC, { index: false, maxAge: 0 }));
  app.use((req, res, next) => {
    // Page addresses all load the app; a missing file is a real 404.
    if (req.method !== 'GET' || /\.(js|css|png|jpg|svg|woff2|ico|map|html)$/.test(req.path)) return next();
    res.sendFile('index.html', { root: PUBLIC });
  });
  app.use((req, res) => res.status(404).type('text').send('Not found'));

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    if (status >= 500) console.error(`${req.method} ${req.path}:`, err.message, err.cause?.message || '');
    res.status(status).json({ error: err instanceof HttpError ? err.message
      : status < 500 ? 'That request could not be read.' : 'Something went wrong on the server.' });
  });
  return app;
}
