import { vi } from 'vitest';

type Answer = (url: URL, body?: unknown) => unknown;

const NOT_FOUND = new Response(null, { status: 404 });

/**
 * A made-up API: the first path that the requested one ends with answers. A `Response` is sent as
 * it is, anything else as JSON. What was sent comes with the URL. Nothing reaches the network.
 */
export function mockApi(answers: Record<string, Answer>) {
  const requests: string[] = [];
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) => {
    const url = new URL(input, 'http://test');
    const path = decodeURIComponent(url.pathname);
    requests.push(path + decodeURIComponent(url.search));
    const answer = Object.entries(answers).find(([end]) => path.endsWith(end))?.[1];
    const sent: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const body = answer ? answer(url, sent) : NOT_FOUND.clone();
    return Promise.resolve(body instanceof Response ? body.clone() : Response.json(body));
  });
  return requests;
}
