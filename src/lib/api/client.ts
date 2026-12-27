const TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  /** HTTP status, 0 when no answer came */
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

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

async function request(url: string, path: string, init: RequestInit, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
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
  if (!response.ok) throw new ApiError(response.status, `${response.status}: ${path}`);
  return response;
}

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

/** Trying again helps only when the server or the network failed. */
export const shouldRetry = (count: number, error: unknown) =>
  count < 1 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500);
