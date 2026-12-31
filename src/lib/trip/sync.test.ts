import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stop } from '../../test/fixtures';
import { moveToAccount, readAccountTrips, whyStay } from './slots';
import { docOf, hashOf, readAccount, saveDevice, writeAccount, writeSlot } from './storage';
import { getTrips, updateTrip, updateTrips } from './store';
import { bringBack, getSyncState, settle, startSync, syncNow } from './sync';
import type { Trip } from './types';
import { EMPTY_TRIP } from './types';

type Doc = Record<string, unknown> & { id: string };
type Synced = NonNullable<ReturnType<typeof readAccountTrips>>['synced'];
type Fate = 'lost before' | 'lost after' | Response;

const trip = (id: string, over: Partial<Trip> = {}): Trip => ({
  ...EMPTY_TRIP,
  id,
  days: [[stop(1, 'a')]],
  ...over,
});
/** PostgreSQL gives the keys back in another order. */
const shuffled = (doc: object) => Object.fromEntries(Object.entries(doc).reverse()) as Doc;

/** Counts revisions as `services/trip.rs` of aurora-back does. */
function startServer(accountId = 1) {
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

const tell = () => window.dispatchEvent(new StorageEvent('storage'));
/** Logged in, with these trips here and on the server */
function logIn(server: ReturnType<typeof startServer>, ...trips: Trip[]) {
  trips.forEach(server.save);
  writeAccount({ accountId: 1, isLoggedIn: true });
  const synced = trips.map((t) => {
    const { rev = 0 } = server.docs.get(t.id) ?? {};
    return [t.id, { rev, hash: hashOf(t) }] as const;
  });
  writeSlot(1, { trips, currentId: trips[0]?.id ?? '', synced: Object.fromEntries(synced) });
  tell();
}
const kept = () => JSON.stringify(Object.entries(localStorage));
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const begin = async () => {
  end = startSync();
  await wait();
};
const byId = (id: string) => getTrips().trips.find((t) => t.id === id);
const change = (id: string, over: Partial<Trip>) => updateTrip(over, byId(id));
const names = () =>
  getTrips()
    .trips.map(({ name, id }) => name || id)
    .sort();
const status = () => getSyncState().status;
const show = (visibility: 'hidden' | 'visible') => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility);
  document.dispatchEvent(new Event('visibilitychange'));
};
/** After more than a minute in another app */
const comeBack = async () => {
  show('hidden');
  await wait(61_000);
  show('visible');
  await wait();
};
let end = () => {};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  end();
  end = () => {};
  document.body.replaceChildren();
});

it('asks and stores nothing without an account', async () => {
  const server = startServer();
  await begin();
  updateTrip({ name: '내 일정', days: [[stop(1, 'a')]] });
  const stored = kept();
  await wait(60_000);
  await comeBack();
  window.dispatchEvent(new Event('online'));
  await syncNow();
  expect(server.requests).toEqual([]);
  expect(kept()).toBe(stored);
  expect(status()).toBeNull();
});

describe('sending', () => {
  it('keeps a change here first and sends it after a pause', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    expect(status()).toBe('saved');
    change('a', { name: '새 이름' });
    expect(readAccountTrips(1)?.trips[0]?.name).toBe('새 이름');
    await wait();
    expect(status()).toBe('sending');
    await wait(2900);
    expect(server.sent()).toEqual([]);
    await wait(100);
    expect(server.names()).toEqual(['새 이름']);
    expect(status()).toBe('saved');
  });

  it('does not wait longer than 30 seconds while the changes go on', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    for (let i = 0; i < 16; i += 1) {
      change('a', { name: `${i}` });
      await wait(2000);
    }
    expect(server.sent()).toHaveLength(1);
  });

  it('sends nothing when a trip is only opened', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    change('b', { opened: 5 });
    await wait(60_000);
    expect(server.sent()).toEqual([]);
    expect(status()).toBe('saved');
  });

  it('sends at once when the page is left', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    change('a', { name: '새 이름' });
    show('hidden');
    await wait();
    expect(server.names()).toEqual(['새 이름']);
  });

  it('sends what was changed during an exchange with the next one', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    change('a', { name: '하나' });
    server.during = () => {
      server.during = null;
      change('a', { name: '둘' });
    };
    await wait(3000);
    expect(server.names()).toEqual(['하나']);
    expect(status()).toBe('sending');
    await wait(3000);
    expect(server.names()).toEqual(['둘']);
    expect(getSyncState().conflicts).toEqual([]);
  });

  it('deletes only what the server has', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    updateTrips({ trips: getTrips().trips.filter(({ id }) => id !== 'b') });
    updateTrip({ days: [[]] }, EMPTY_TRIP);
    updateTrips({ currentId: 'a' }); // The empty one goes when it is left.
    await wait(3000);
    expect(server.sent()).toEqual(['DELETE /v1/trips/b']);
    expect(server.names()).toEqual(['a']);
    expect(readAccountTrips(1)?.synced).not.toHaveProperty('b');
  });

  it('counts a trip without anything in it, and a deletion, as unsent', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    change('a', { days: [] });
    updateTrips({ trips: getTrips().trips.filter(({ id }) => id !== 'b') });
    expect(whyStay(1, 'forget')).toBe('unsent');
    await wait(3000);
    expect(server.names()).toEqual([]);
    expect(whyStay(1, 'forget')).toBe('');
    change('a', { days: [[stop(1, 'a')]] }); // Undone
    await wait(3000);
    expect(server.names()).toEqual(['a']);
  });

  it('goes on without a connection, and sends when it is back', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    server.isDown = true;
    change('a', { name: '하나' });
    await wait(3000);
    expect(status()).toBe('offline');
    change('a', { name: '둘' });
    const asked = server.requests.length;
    await wait(4000);
    expect(server.requests).toHaveLength(asked);
    expect(names()).toEqual(['둘']);
    server.isDown = false;
    window.dispatchEvent(new Event('online'));
    await wait();
    expect(server.names()).toEqual(['둘']);
    expect(status()).toBe('saved');
  });

  it('waits as long as the server asks, and longer each time', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    server.fates = [Response.json({ retryAfter: 40 }, { status: 429 })];
    change('a', { name: '하나' });
    await wait(3000);
    expect(status()).toBe('failed');
    await wait(39_000);
    expect(server.sent()).toHaveLength(1);
    await wait(1000);
    expect(server.names()).toEqual(['하나']);
    expect(status()).toBe('saved');
  });

  it('does not repeat what is too much, and saves the others', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    server.fates = [Response.json({ error_code: 'TOO_LARGE' }, { status: 413 })];
    change('a', { answer: '긴 답' });
    change('b', { name: '둘' });
    await wait(3000);
    expect(getSyncState()).toMatchObject({ status: 'limit', refused: ['a'] });
    expect(server.names()).toEqual(['a', '둘']);
    await wait(600_000);
    expect(server.sent()).toHaveLength(2);
    expect(byId('a')?.answer).toBe('긴 답');
    change('a', { answer: '답' });
    await wait(3000);
    expect(getSyncState()).toMatchObject({ status: 'saved', refused: [] });
  });
});

it('says so when the browser is full, and sends it when there is room', async () => {
  const server = startServer();
  logIn(server, trip('a'));
  await begin();
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full');
  });
  expect(change('a', { name: '새 이름' })).toBe(false);
  await wait(3000);
  expect(status()).toBe('failed');
  full.mockRestore();
  await comeBack();
  await wait(3000);
  expect(names()).toEqual(['새 이름']);
  expect(server.names()).toEqual(['새 이름']);
  expect(status()).toBe('saved');
});

describe('an answer that got lost', () => {
  it('is no conflict, also when the trip was changed since', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    server.fates = ['lost after'];
    change('a', { name: '하나' });
    await wait(3000);
    change('a', { name: '둘' });
    await wait(10_000);
    expect(server.names()).toEqual(['둘']);
    expect(names()).toEqual(['둘']);
    expect(getSyncState()).toMatchObject({ status: 'saved', conflicts: [], news: [] });
  });

  it('of a new trip that is deleted then: it does not come back', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    updateTrips({ trips: [...getTrips().trips, trip('n')] });
    server.fates = ['lost after'];
    await wait(3000);
    updateTrips({ trips: getTrips().trips.filter(({ id }) => id !== 'n') });
    await wait(10_000);
    expect(server.names()).toEqual(['a']);
    expect(names()).toEqual(['a']);
    expect(getSyncState().news).toEqual([]);
  });

  it('of a deletion that was taken back: the trip stays', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    const old = getTrips();
    updateTrips({ trips: old.trips.filter(({ id }) => id !== 'b') });
    server.fates = ['lost after'];
    await wait(3000);
    updateTrips(old);
    await wait(10_000);
    expect(names()).toEqual(['a', 'b']);
    expect(server.names()).toEqual(['a', 'b']);
    expect(getSyncState().news).toEqual([]);
  });
});

describe('two devices', () => {
  const both = { name: '여기' };
  /** Changed on both. The question is open then. */
  async function clash() {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    server.save(trip('a', { name: '저기' }));
    change('a', both);
    await wait(3000);
    const [conflict] = getSyncState().conflicts;
    if (!conflict) throw new Error('no conflict');
    return { server, conflict };
  }

  it('brings what is new and changed, and asks for nothing twice', async () => {
    const server = startServer();
    logIn(server, trip('a', { opened: 7 }));
    await begin();
    server.save(trip('a', { name: '저기' }));
    server.save(trip('b'));
    await comeBack();
    expect(names()).toEqual(['b', '저기']);
    expect(byId('a')?.opened).toBe(7);
    await comeBack(); // 304
    expect(names()).toEqual(['b', '저기']);
    expect(server.sent()).toEqual([]);
    expect(getSyncState()).toMatchObject({ conflicts: [], news: [] });
  });

  it('keeps both when both have changed a trip, also without an answer', async () => {
    const { server, conflict } = await clash();
    expect(names()).toEqual(['여기', '저기']);
    expect(server.names()).toEqual(['여기', '저기']);
    expect(byId(conflict.theirs)?.name).toBe('저기');
    expect(getTrips().currentId).toBe(conflict.mine);
  });

  it.each([
    ['both', ['여기', '저기']],
    ['mine', ['여기']],
    ['theirs', ['저기']],
  ] as const)('leaves %s after the question', async (answer, left) => {
    const { server, conflict } = await clash();
    settle(conflict, answer);
    await wait(3000);
    expect(names()).toEqual(left);
    expect(server.names()).toEqual(left);
    expect(getSyncState()).toMatchObject({ status: 'saved', conflicts: [] });
  });

  it('removes what was deleted there, and can bring it back', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    server.remove('b');
    await comeBack();
    expect(names()).toEqual(['a']);
    const [news] = getSyncState().news;
    if (news?.kind !== 'removed') throw new Error('no news');
    bringBack(news);
    await wait(3000);
    expect(names()).toEqual(['a', 'b']);
    expect(server.names()).toEqual(['a', 'b']);
  });

  it('does not bring back twice what came back by itself', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    server.remove('b');
    await comeBack();
    server.save(trip('b'));
    await comeBack();
    const [news] = getSyncState().news;
    if (news?.kind !== 'removed') throw new Error('no news');
    bringBack(news);
    expect(names()).toEqual(['a', 'b']);
  });

  it('saves again what was deleted there but changed here', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    server.remove('a');
    change('a', { name: '여기' });
    await wait(3000);
    expect(server.names()).toEqual(['여기']);
    expect(getSyncState().news).toEqual([{ kind: 'saved again', ids: ['a'] }]);
  });

  it('keeps what was deleted here but changed there', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    server.save(trip('b', { name: '저기' }));
    updateTrips({ trips: getTrips().trips.filter(({ id }) => id !== 'b') });
    await wait(3000);
    expect(names()).toEqual(['a', '저기']);
    expect(server.names()).toEqual(['a', '저기']);
    expect(getSyncState().news).toEqual([{ kind: 'kept', ids: ['b'] }]);
  });

  it.each(['dialog', 'textarea'])('changes nothing under an open %s', async (kind) => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    const element = document.body.appendChild(document.createElement(kind));
    if (element instanceof HTMLDialogElement) element.open = true;
    element.focus();
    server.save(trip('a', { name: '저기' }));
    await comeBack();
    const asked = server.requests.length;
    await wait(20_000);
    expect(names()).toEqual(['a']);
    expect(server.requests).toHaveLength(asked);
    element.remove();
    await wait(3000);
    expect(names()).toEqual(['저기']);
  });

  it('leaves alone what a newer app has written', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    for (const id of ['a', 'n']) {
      server.docs.set(id, { rev: ++server.rev, doc: { ...docOf(trip(id)), v: 4 } });
    }
    await comeBack();
    expect(names()).toEqual(['a', 'b']);
    expect(server.docs.get('a')?.doc.v).toBe(4);
    expect(status()).toBe('outdated');
  });

  it.each([
    ['an error', () => new Response(null, { status: 503 })],
    ['a cut-off answer', () => new Response('{"trips":[')],
    ['something else', () => Response.json({})],
  ])('deletes nothing after %s in place of the list', async (_, answer) => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    const real = fetch;
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
      input === '/v1/trips' ? Promise.resolve(answer()) : real(input, init),
    );
    server.remove('a');
    await comeBack();
    expect(names()).toEqual(['a']);
    expect(status()).toBe('failed');
  });
});

describe('the account', () => {
  it('sends nothing when the cookie is of someone else', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    server.accountId = 2;
    change('a', { name: '여기' });
    await wait(3000);
    expect(server.sent()).toEqual([]);
    expect(readAccount()).toEqual({ accountId: 1, isLoggedIn: false });
    expect(status()).toBe('logged out');
    expect(names()).toEqual(['여기']);
  });

  it('stops when another tab changes it during an exchange', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    change('a', { name: '하나' });
    change('b', { name: '둘' });
    writeSlot(2, { trips: [trip('z')], currentId: '', synced: {} });
    server.during = () => {
      server.during = null;
      writeAccount({ accountId: 2, isLoggedIn: true });
      tell();
    };
    await wait(3000);
    expect(server.sent()).toHaveLength(1);
    expect(names()).toEqual(['z']);
    expect(readAccountTrips(1)?.trips).toHaveLength(2);
    expect(getSyncState().conflicts).toEqual([]);
  });

  it('keeps the trips when the login has ended', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    server.isLoggedIn = false;
    change('a', { name: '여기' });
    await wait(3000);
    expect(status()).toBe('logged out');
    const asked = server.requests.length;
    change('a', { name: '여기 둘' });
    await wait(60_000);
    await comeBack();
    expect(server.requests).toHaveLength(asked);
    expect(names()).toEqual(['여기 둘']);
  });

  it('opens its place later when the list did not come at the login', async () => {
    const server = startServer();
    updateTrip({ name: '기기', days: [[stop(1, 'a')]] });
    await begin();
    writeAccount({ accountId: 1, isLoggedIn: true });
    tell();
    await wait(6000);
    expect(server.names()).toEqual(['기기']);
    expect(getSyncState().news).toEqual([{ kind: 'opened', moved: 1, waiting: 0 }]);
  });
});

describe('two tabs', () => {
  /** A window here has a trip while another tab stores something else. */
  const openWindow = () => {
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.open = true;
    return dialog;
  };
  const fromOtherTab = (key: string) =>
    window.dispatchEvent(new StorageEvent('storage', { key: `aurora-account${key}` }));

  it.each([
    ['another trip', 'b', ['a', 'b', '여기']],
    ['the same trip', 'a', ['여기', '저기']],
  ])('gets back what a write at the same moment has erased: %s', async (_, id, left) => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    const before = localStorage.getItem('aurora-account-trips:1') ?? '';
    if (id === 'a') change('a', { name: '여기' });
    else updateTrips({ trips: [...getTrips().trips, trip('n', { name: '여기' })] });
    // The other tab has not seen it.
    const stored = JSON.parse(before) as { trips: Trip[]; seen: { tabs: unknown[] } };
    const others = stored.trips.filter((t) => t.id !== id);
    stored.trips = [...others, trip(id, id === 'a' ? { name: '저기' } : {})];
    stored.seen.tabs = [['other', 1]];
    localStorage.setItem('aurora-account-trips:1', JSON.stringify(stored));
    fromOtherTab('-trips:1');
    expect(names()).toEqual(left);
    await wait(6000);
    expect(server.names()).toEqual(left);
  });

  const PLACE = 'aurora-account-trips:1';
  type Stored = { trips: Trip[]; synced: Synced; seen: { tabs: [string, number][] } };
  /** Another tab stores this, from `text`: what it has seen last. Its event comes later. */
  const storeElsewhere = (text: string, change: (stored: Stored) => void, by = 'other') => {
    const stored = JSON.parse(text) as Stored;
    change(stored);
    const others = stored.seen.tabs.filter(([id]) => id !== by).slice(-19);
    stored.seen.tabs = [...others, [by, 1]];
    localStorage.setItem(PLACE, JSON.stringify(stored));
  };
  const placeNow = () => localStorage.getItem(PLACE) ?? '';

  it('does not bring back a deleted trip after many other tabs have written', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    updateTrips({ trips: [...getTrips().trips, trip('n')] });
    await wait(6000);
    for (let i = 0; i < 25; i += 1) {
      const remove = (stored: Stored) => {
        stored.trips = stored.trips.filter(({ id }) => id !== 'n');
      };
      storeElsewhere(placeNow(), remove, `tab ${i}`);
      const text = placeNow();
      fromOtherTab('-trips:1');
      expect(placeNow()).toBe(text);
    }
    await wait(6000);
    expect(names()).toEqual(['a']);
    expect(server.names()).toEqual(['a']);
  });

  it('gets back a lost write also when many tabs have written before', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    for (let i = 0; i < 25; i += 1) storeElsewhere(placeNow(), () => undefined, `tab ${i}`);
    fromOtherTab('-trips:1');
    const before = placeNow();
    change('a', { name: '여기' });
    storeElsewhere(before, () => undefined);
    fromOtherTab('-trips:1');
    expect(names()).toEqual(['여기']);
  });

  it('keeps a lost write until the browser has room for it', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    const before = placeNow();
    change('a', { name: '여기' });
    storeElsewhere(before, ({ trips }) => trips.push(trip('b')));
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    fromOtherTab('-trips:1');
    full.mockRestore();
    fromOtherTab('-trips:1');
    expect(names()).toEqual(['b', '여기']);
  });

  it('makes no conflict when the lost write was the answer of the server', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    change('a', { name: '하나' });
    let before = '';
    server.during = () => {
      before = placeNow();
      server.during = null;
    };
    await wait(6000);
    expect(server.names()).toEqual(['하나']);
    storeElsewhere(before, (stored) => {
      stored.trips = [trip('a', { name: '둘' })];
    });
    fromOtherTab('-trips:1');
    await wait(6000);
    expect(names()).toEqual(['둘']);
    expect(server.names()).toEqual(['둘']);
    expect(getSyncState().conflicts).toEqual([]);
  });

  it('does not take what came from the server for a change of its own', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    const before = placeNow();
    server.save(trip('a', { name: '둘' }));
    server.save(trip('b'));
    await comeBack();
    expect(names()).toEqual(['b', '둘']);
    storeElsewhere(before, ({ trips }) => trips.push(trip('c')));
    // Another device goes on before this one sends.
    server.save(trip('a', { name: '셋' }));
    server.remove('b');
    fromOtherTab('-trips:1');
    await wait(6000);
    await comeBack();
    expect(names()).toEqual(['c', '셋']);
    expect(server.names()).toEqual(['c', '셋']);
    expect(getSyncState().conflicts).toEqual([]);
  });

  it('does not log out or move trips over a lost write', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    const lose = (name: string) => {
      const before = placeNow();
      change('a', { name });
      storeElsewhere(before, () => undefined);
    };
    lose('하나');
    expect(whyStay(1, 'forget')).toBe('unsent');
    lose('둘');
    saveDevice({ trips: [trip('d')], currentId: 'd' });
    expect(moveToAccount(1, ['d'])).toBe(1);
    expect(names()).toEqual(['d', '둘']);
  });

  it('keeps an open window from writing over what another tab received', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    const dialog = openWindow();
    const opened = byId('a');
    server.save(trip('a', { name: '저기' }));
    const hash = hashOf(trip('a', { name: '저기' }));
    const synced = { a: { rev: server.rev, hash } };
    writeSlot(1, { trips: [trip('a', { name: '저기' })], currentId: 'a', synced });
    fromOtherTab('-trips:1');
    updateTrip({ date: '2027-01-02' }, opened);
    dialog.remove();
    await wait(10_000);
    expect(names()).toHaveLength(2);
    expect(server.names()).toContain('저기');
    expect(getSyncState().conflicts).toHaveLength(1);
  });

  it('writes nothing of an open window into the next account', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    const dialog = openWindow();
    const opened = byId('a');
    localStorage.removeItem('aurora-account-trips:1');
    writeSlot(2, { trips: [trip('z')], currentId: 'z', synced: {} });
    writeAccount({ accountId: 2, isLoggedIn: true });
    server.accountId = 2;
    server.docs.clear();
    fromOtherTab('');
    expect(updateTrip({ name: '남의 것' }, opened)).toBe(false);
    dialog.remove();
    await wait(10_000);
    expect(names()).toEqual(['z']);
    expect(server.names()).toEqual(['z']);
  });

  it('is not misled by a list from before another tab has saved', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    const real = fetch;
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      const answer = await real(input, init);
      if (input !== '/v1/trips') return answer;
      const saved = [trip('a', { name: '새 이름' }), trip('n')];
      saved.forEach(server.save);
      const synced = saved.map((t) => [
        t.id,
        { rev: server.docs.get(t.id)?.rev ?? 0, hash: hashOf(t) },
      ]);
      writeSlot(1, { trips: saved, currentId: '', synced: Object.fromEntries(synced) as Synced });
      tell();
      return answer;
    });
    server.save(trip('b'));
    await comeBack();
    expect(names()).toEqual(['b', 'n', '새 이름']);
    expect(getSyncState()).toMatchObject({ news: [], conflicts: [] });
  });

  it('sends once, and the tab in the back sends nothing', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    show('hidden');
    const slot = readAccountTrips(1);
    if (!slot) throw new Error('no place');
    writeSlot(1, { ...slot, trips: [trip('a', { name: '앞 탭' })] });
    tell();
    await wait(60_000);
    expect(names()).toEqual(['앞 탭']);
    expect(server.sent()).toEqual([]);
  });

  it('does nothing if another tab was faster', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    let go = () => {};
    const turn = new Promise<void>((resolve) => (go = resolve));
    vi.stubGlobal('navigator', {
      locks: { request: (_: string, run: () => unknown) => turn.then(run) },
    });
    change('a', { name: '새 이름' });
    await wait(3000);
    const asked = server.requests.length;
    server.save(trip('a', { name: '새 이름' }));
    const slot = readAccountTrips(1);
    if (!slot) throw new Error('no place');
    const hash = hashOf(trip('a', { name: '새 이름' }));
    writeSlot(1, { ...slot, synced: { a: { rev: server.rev, hash } } });
    tell();
    go();
    await wait();
    vi.unstubAllGlobals();
    expect(server.requests).toHaveLength(asked);
    expect(status()).toBe('saved');
  });
});
