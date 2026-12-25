import { vi } from 'vitest';

type Answer = (url: URL) => unknown;

const NOT_FOUND = new Response(null, { status: 404 });

/**
 * A made-up API: the first path that the requested one ends with answers. A `Response` is sent as
 * it is, anything else as JSON. Nothing reaches the network.
 */
export function mockApi(answers: Record<string, Answer>) {
  const requests: string[] = [];
  vi.stubGlobal('fetch', (input: string) => {
    const url = new URL(input, 'http://test');
    const path = decodeURIComponent(url.pathname);
    requests.push(path + decodeURIComponent(url.search));
    const answer = Object.entries(answers).find(([end]) => path.endsWith(end))?.[1];
    const body = answer ? answer(url) : NOT_FOUND.clone();
    return Promise.resolve(body instanceof Response ? body.clone() : Response.json(body));
  });
  return requests;
}
