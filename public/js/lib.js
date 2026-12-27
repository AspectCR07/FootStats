// Templating, formatting and small shared helpers.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => MAP[c]);
const fill = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(fill).join('')
  : v === null || v === undefined || v === false || v === true ? '' : esc(v));

/** Tagged template. Everything interpolated is escaped unless it came from html``. */
export const html = (parts, ...values) =>
  new Safe(parts.reduce((out, p, i) => out + p + (i < values.length ? fill(values[i]) : ''), ''));

/** Only web links from providers are followed. */
export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '#');

const store = new Map();
export async function get(path, ttl = 0) {
  const hit = store.get(path);
  if (hit && Date.now() < hit.until) return hit.data;
  const data = await request('GET', path);
  if (ttl && !data?.pastPending && !data?.pastFailed) store.set(path, { data, until: Date.now() + ttl });
  return data;
}
export async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error('FootStats could not reach the server. Check your connection and try again.'), { status: 0 });
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error || 'Something went wrong.'), { status: res.status });
  return data;
}
/** For extras: a failure gives the fallback instead of breaking the page. */
export const optional = (promise, fallback = null) => promise.catch(() => fallback);

export const session = { user: null };
export const follows = (id) => Boolean(session.user?.teams.includes(id));

const f = (o) => new Intl.DateTimeFormat(undefined, o);
const TIME = f({ hour: 'numeric', minute: '2-digit' });
const DAY = f({ weekday: 'long', day: 'numeric', month: 'long' });
const SHORT = f({ day: 'numeric', month: 'short' });
const FULL = f({ day: 'numeric', month: 'short', year: 'numeric' });
export const time = (d) => TIME.format(new Date(d));
export const longDay = (d) => DAY.format(new Date(d));
export const shortDay = (d) => SHORT.format(new Date(d));
export const fullDay = (d) => FULL.format(new Date(d));
export const number = (n) => new Intl.NumberFormat().format(n);

export const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function ago(d) {
  const mins = Math.round((Date.now() - new Date(d)) / 60000);
  const r = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (mins < 60) return r.format(-Math.max(mins, 1), 'minute');
  if (mins < 60 * 24) return r.format(-Math.round(mins / 60), 'hour');
  return r.format(-Math.round(mins / 1440), 'day');
}
export function tenure(since) {
  const from = new Date(since), now = new Date();
  const months = (now.getFullYear() - from.getFullYear()) * 12 + now.getMonth() - from.getMonth() - (now.getDate() < from.getDate() ? 1 : 0);
  const y = Math.floor(months / 12), m = months % 12;
  const part = (n, w) => (n ? `${n} ${w}${n > 1 ? 's' : ''}` : '');
  return [part(y, 'year'), part(m, 'month')].filter(Boolean).join(', ') || 'Under a month';
}

// Club colours
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => rgb(h).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
  .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const apart = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(...x.map((v, i) => v - y[i])); };
export const textOn = (h) => (lum(h) > 0.2 ? '#101c3a' : '#ffffff');
export const clubStyle = (t) => { const c = t?.color || '#1b3fae'; return `--club:${c};--on-club:${textOn(c)}`; };
/** Home and away colours that can be told apart, switching to change colours on a clash. */
export function kits(home, away) {
  const h = home.color || '#1b3fae';
  const options = [away.color, away.altColor, home.altColor, '#ffffff', '#101c3a'].filter(Boolean);
  const a = options.find((c) => apart(h, c) > 110) || '#ff6b00';
  return { h, a, style: `--home:${h};--on-home:${textOn(h)};--away:${a};--on-away:${textOn(a)}` };
}

export function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  document.querySelector('#toasts').append(el);
  setTimeout(() => el.remove(), 7000);
}
