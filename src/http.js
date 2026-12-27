export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const HEADERS = { accept: 'application/json', 'user-agent': 'FootStats/2.0' };

/** Runs at most `max` jobs at once and retries a failed one after a pause. */
export function politely(max, pause = 1200) {
  let running = 0;
  const waiting = [];
  return async (job) => {
    if (running >= max) await new Promise((go) => waiting.push(go));
    else running++;
    try {
      return await job().catch(async (err) => {
        if (err.status === 404) throw err;
        await new Promise((r) => setTimeout(r, pause));
        return job();
      });
    } finally {
      const next = waiting.shift();
      if (next) next(); else running--;
    }
  };
}
/** Wikidata turns away clients that send many requests at the same time. */
export const wikidata = politely(3);

export async function getJson(url, { timeout = 15_000, ...options } = {}) {
  let res;
  try {
    res = await fetch(url, {
      ...options,
      headers: { ...HEADERS, ...options.headers },
      signal: AbortSignal.timeout(timeout),
    });
    if (res.ok) return await res.json();
  } catch (cause) {
    throw Object.assign(new HttpError(502, 'The data provider did not respond.'), { cause });
  }
  await res.body?.cancel();
  // ESPN answers 400 as well as 404 for ids it does not know.
  if (res.status === 404 || res.status === 400) throw new HttpError(404, 'Not found.');
  throw new HttpError(502, `The data provider returned an error (${res.status}).`);
}
