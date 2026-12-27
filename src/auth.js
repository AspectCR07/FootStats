import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import { HttpError } from './http.js';

const derive = promisify(scrypt);
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const COOKIE = 'footstats_session';
const MAX_FOLLOWS = 30;
const sha = (s) => createHash('sha256').update(s).digest('hex');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`;
}

export async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':').map((h) => Buffer.from(h, 'hex'));
  return timingSafeEqual(await derive(password, salt, 64), hash);
}

// Compared against when the email is unknown, so both failures take equally long.
const decoy = hashPassword(randomBytes(16).toString('hex'));

/** Allows `max` attempts per address in each window. */
function limiter(max, windowMs) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, h] of hits) if (h.reset < now) hits.delete(k);
    let hit = hits.get(req.ip);
    if (!hit || hit.reset < now) hits.set(req.ip, hit = { count: 0, reset: now + windowMs });
    if (++hit.count > max) throw new HttpError(429, 'Too many attempts. Wait a few minutes and try again.');
    next();
  };
}

export function authRoutes({ db, teamSummary }) {
  const router = Router();
  const q = {
    insertUser: db.prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?)'),
    byEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    addSession: db.prepare('INSERT INTO sessions VALUES (?, ?, ?)'),
    dropSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    dropExpired: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
    bySession: db.prepare(`SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`),
    follows: db.prepare('SELECT team_id FROM follows WHERE user_id = ? ORDER BY rowid'),
    follow: db.prepare('INSERT OR IGNORE INTO follows VALUES (?, ?)'),
    unfollow: db.prepare('DELETE FROM follows WHERE user_id = ? AND team_id = ?'),
  };
  const cookie = { httpOnly: true, sameSite: 'lax', secure: process.env.SECURE_COOKIES === '1', path: '/' };
  const tokenOf = (req) => new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(req.headers.cookie || '')?.[1];
  const publicUser = (u) => ({ name: u.name, email: u.email, teams: q.follows.all(u.id).map((r) => r.team_id) });

  function start(res, user) {
    const token = randomBytes(32).toString('hex');
    q.dropExpired.run(Date.now());
    q.addSession.run(sha(token), user.id, Date.now() + SESSION_MS);
    res.cookie(COOKIE, token, { ...cookie, maxAge: SESSION_MS });
    res.json({ user: publicUser(user) });
  }
  const current = (req) => {
    const token = tokenOf(req);
    return token ? q.bySession.get(sha(token), Date.now()) : undefined;
  };
  const required = (req, res, next) => {
    req.user = current(req);
    if (!req.user) throw new HttpError(401, 'Sign in to follow teams.');
    next();
  };
  const limit = limiter(20, 10 * 60 * 1000);

  router.post('/signup', limit, async (req, res) => {
    const { name, email, password } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.length > 60) throw new HttpError(400, 'Enter a name of up to 60 characters.');
    if (typeof email !== 'string' || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new HttpError(400, 'Enter a valid email address.');
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw new HttpError(400, 'Use a password of at least 8 characters.');
    const hash = await hashPassword(password);
    try {
      q.insertUser.run(name.trim(), email.trim(), hash);
    } catch (err) {
      if (/UNIQUE/.test(err.message)) throw new HttpError(409, 'An account with this email already exists. Sign in instead.');
      throw err;
    }
    start(res.status(201), q.byEmail.get(email.trim()));
  });

  router.post('/signin', limit, async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') throw new HttpError(400, 'Enter your email and password.');
    const user = q.byEmail.get(email.trim());
    const ok = await checkPassword(password.slice(0, 200), user?.password || await decoy);
    if (!user || !ok) throw new HttpError(401, 'That email and password do not match an account.');
    start(res, user);
  });

  router.post('/signout', (req, res) => {
    const token = tokenOf(req);
    if (token) q.dropSession.run(sha(token));
    res.clearCookie(COOKIE, cookie).status(204).end();
  });

  router.get('/me', (req, res) => {
    const user = current(req);
    res.json({ user: user ? publicUser(user) : null });
  });

  router.get('/me/teams', required, async (req, res) => {
    const ids = q.follows.all(req.user.id).map((r) => r.team_id);
    const teams = await Promise.all(ids.map((id) => teamSummary(id).catch(() => null)));
    res.json({ teams: teams.filter(Boolean) });
  });

  router.put('/me/teams/:id', required, async (req, res) => {
    if (!/^\d{1,10}$/.test(req.params.id)) throw new HttpError(404, 'Team not found.');
    if (q.follows.all(req.user.id).length >= MAX_FOLLOWS) throw new HttpError(400, `You can follow up to ${MAX_FOLLOWS} teams.`);
    await teamSummary(req.params.id);
    q.follow.run(req.user.id, req.params.id);
    res.json({ user: publicUser(req.user) });
  });

  router.delete('/me/teams/:id', required, (req, res) => {
    q.unfollow.run(req.user.id, req.params.id);
    res.json({ user: publicUser(req.user) });
  });

  return router;
}
