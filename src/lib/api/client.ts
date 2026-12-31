const TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  /** HTTP status, 0 when no answer came */
  readonly status: number;
  /** What came with it. Only requests of an account have it. */
  readonly body: Record<string, unknown>;

  constructor(status: number, message: string, body: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }

  /** `error_code` of the server, empty without one */
  get code() {
    return typeof this.body.error_code === 'string' ? this.body.error_code : '';
  }

  /** How often a code can still be typed, with `WRONG_CODE` */
  get triesLeft() {
    return numberOrNull(this.body.triesLeft);
  }

  /** Seconds to wait, with 429 */
  get retryAfter() {
    return numberOrNull(this.body.retryAfter);
  }
}

const numberOrNull = (value: unknown) => (typeof value === 'number' ? value : null);

type Params = Record<string, string | number | undefined>;

/** Reads from the API. Undefined and empty parameters are left out. */
export async function get<T>(path: string, params: Params, signal: AbortSignal): Promise<T> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  const url = query.size > 0 ? `${path}?${query}` : path;
  const response = await request(url, path, {}, signal);
  return (await response.json()) as T;
}

/** Sends to the API, which answers without content. */
export async function post(path: string, body: unknown): Promise<void> {
  const headers = { 'Content-Type': 'application/json' };
  await request(path, path, { method: 'POST', headers, body: JSON.stringify(body) });
}

interface SendOptions {
  body?: unknown;
  /** The answer that is there already: 304 if nothing changed */
  etag?: string | null;
  timeoutMs?: number;
  /** The request outlives the page. The browser takes at most 64 KB. */
  keepalive?: boolean;
}

/** For accounts: no answer is cached, and an error has the body of the server. 304 is no error. */
export async function send(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  { body, etag, timeoutMs, keepalive }: SendOptions = {},
): Promise<Response> {
  const headers: Record<string, string> = {};
  // The server wants it also without a body.
  if (method !== 'GET') headers['Content-Type'] = 'application/json';
  if (etag) headers['If-None-Match'] = etag;
  const init: RequestInit = { method, headers, cache: 'no-store' };
  if (body !== undefined) init.body = JSON.stringify(body);
  if (keepalive) init.keepalive = true;
  const response = await fetchWithin(path, path, init, undefined, timeoutMs);
  if (response.ok || response.status === 304) return response;
  const answer: unknown = await response.json().catch(() => null);
  const isObject = typeof answer === 'object' && answer !== null;
  throw new ApiError(
    response.status,
    `${response.status}: ${path}`,
    isObject ? (answer as Record<string, unknown>) : {},
  );
}

async function request(url: string, path: string, init: RequestInit, signal?: AbortSignal) {
  const response = await fetchWithin(url, path, init, signal);
  if (!response.ok) throw new ApiError(response.status, `${response.status}: ${path}`);
  return response;
}

async function fetchWithin(
  url: string,
  path: string,
  init: RequestInit,
  signal?: AbortSignal,
  timeoutMs = TIMEOUT_MS,
) {
  const timeout = AbortSignal.timeout(timeoutMs);
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, `No answer: ${path}`);
  }
  return response;
}

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

/** Trying again helps only when the server or the network failed. */
export const shouldRetry = (count: number, error: unknown) =>
  count < 1 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500);
