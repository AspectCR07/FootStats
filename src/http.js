export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const HEADERS = { accept: 'application/json', 'user-agent': 'FootStats/2.0' };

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
