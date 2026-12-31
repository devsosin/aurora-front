// A server for the trips of one account, as far as the exchange with it goes.
import { vi } from 'vitest';
import { docOf } from '../lib/trip/storage';
import type { Trip } from '../lib/trip/types';

export type Doc = Record<string, unknown> & { id: string };
type Fate = 'lost before' | 'lost after' | Response;

/** PostgreSQL gives the keys back in another order. */
const shuffled = (doc: object) => Object.fromEntries(Object.entries(doc).reverse()) as Doc;

/** Counts revisions as `services/trip.rs` of aurora-back does. */
export function startServer(accountId = 1) {
  const docs = new Map<string, { rev: number; doc: Doc }>();
  const requests: string[] = [];
  const server = {
    accountId,
    rev: 0,
    docs,
    requests,
    /** What happens to the next changes */
    fates: [] as Fate[],
    isDown: false,
    isLoggedIn: true,
    /** While a change is on its way */
    during: null as (() => void) | null,
    /** As another device does it */
    save: (changed: Trip) => {
      docs.set(changed.id, { rev: ++server.rev, doc: shuffled(docOf(changed)) });
    },
    remove: (id: string) => {
      docs.delete(id);
      server.rev += 1;
    },
    names: () => [...docs.values()].map(({ doc }) => doc.name || doc.id).sort(),
    sent: () => requests.filter((request) => /^(PUT|DELETE)/.test(request)),
  };
  const conflict = (rev: number, doc: Doc | null) =>
    Response.json({ error_code: 'TRIP_CHANGED', rev, doc }, { status: 409 });
  const change = (method: string, id: string, url: URL, init: RequestInit) => {
    const stored = docs.get(id);
    if (method === 'DELETE') {
      if (stored && stored.rev !== Number(url.searchParams.get('baseRev'))) {
        return conflict(stored.rev, stored.doc);
      }
      if (stored) server.remove(id);
      return new Response(null, { status: 204 });
    }
    const { baseRev, doc } = JSON.parse(init.body as string) as { baseRev: number; doc: Doc };
    const same = (a: Doc, b: Doc) =>
      JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
    if (stored && same(stored.doc, doc)) return Response.json({ rev: stored.rev });
    if ((stored?.rev ?? 0) !== baseRev) return conflict(stored?.rev ?? 0, stored?.doc ?? null);
    docs.set(id, { rev: ++server.rev, doc: shuffled(doc) });
    return Response.json({ rev: server.rev });
  };
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input, 'http://test');
    const method = init.method ?? 'GET';
    requests.push(`${method} ${url.pathname}`);
    await Promise.resolve();
    if (server.isDown) throw new TypeError('Failed to fetch');
    if (!server.isLoggedIn) return new Response(null, { status: 401 });
    if (url.pathname === '/v1/me') return Response.json({ accountId: server.accountId });
    if (url.pathname === '/v1/trips') {
      const etag = `"${server.rev}"`;
      const headers = new Headers(init.headers);
      if (headers.get('If-None-Match') === etag) return new Response(null, { status: 304 });
      const trips = [...docs].map(([id, { rev, doc }]) => ({ id, rev, doc }));
      return Response.json({ trips }, { headers: { ETag: etag } });
    }
    const fate = server.fates.shift();
    if (fate === 'lost before') throw new TypeError('Failed to fetch');
    if (fate instanceof Response) return fate;
    const answer = change(method, url.pathname.split('/').pop() ?? '', url, init);
    server.during?.();
    if (fate === 'lost after') throw new TypeError('Failed to fetch');
    return answer;
  });
  return server;
}
