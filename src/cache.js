// In-memory cache. Concurrent callers share one request, and if a refresh
// fails the last good value is served for up to STALE_LIMIT.
const STALE_LIMIT = 6 * 60 * 60 * 1000;
const MAX_ENTRIES = 600;

export function createCache({ now = Date.now, max = MAX_ENTRIES } = {}) {
  const entries = new Map();
  const pending = new Map();

  /** ttl is milliseconds, or a function of the loaded value. */
  async function get(key, ttl, load) {
    const hit = entries.get(key);
    if (hit && now() < hit.expires) return hit.value;
    if (pending.has(key)) return pending.get(key);

    const job = (async () => {
      try {
        const value = await load();
        const ms = typeof ttl === 'function' ? ttl(value) : ttl;
        entries.delete(key);
        entries.set(key, { value, loaded: now(), expires: now() + ms });
        if (entries.size > max) entries.delete(entries.keys().next().value);
        return value;
      } catch (err) {
        if (hit && err.status !== 404 && now() - hit.loaded < STALE_LIMIT) {
          hit.expires = now() + 10_000;
          return hit.value;
        }
        throw err;
      } finally {
        pending.delete(key);
      }
    })();
    pending.set(key, job);
    return job;
  }

  return { get, size: () => entries.size };
}

export const cache = createCache();
export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
