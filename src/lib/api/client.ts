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

  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ApiError(0, `No answer: ${path}`);
  }
  if (!response.ok) throw new ApiError(response.status, `${response.status}: ${path}`);
  return (await response.json()) as T;
}

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

/** Trying again helps only when the server or the network failed. */
export const shouldRetry = (count: number, error: unknown) =>
  count < 1 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500);
