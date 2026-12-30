import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://aurora.test';
const read = (name: string) => readFileSync(`public/${name}`, 'utf8');

/** A release as the server has it: the files by address. Nothing of another one is there. */
const release = (n: number) => ({
  '/index.html': `<script type="module" src="/assets/index-${n}.js"></script><link href="/assets/index-${n}.css"><div id="root"></div>`,
  [`/assets/index-${n}.js`]: `app ${n}`,
  [`/assets/index-${n}.css`]: `style ${n}`,
  [`/assets/MapView-${n}.js`]: `map ${n}`,
  '/assets/font.woff2': 'font',
  '/logo.png': 'logo',
});

const typeOf = (path: string) => (path.endsWith('.html') ? 'text/html' : 'text/javascript');
const pathOf = (request: Request | string) =>
  new URL(typeof request === 'string' ? request : request.url, ORIGIN).pathname;

class FakeCache {
  files = new Map<string, Response>();
  match(request: Request | string) {
    return Promise.resolve(this.files.get(pathOf(request))?.clone());
  }
  put(request: Request | string, response: Response) {
    this.files.set(pathOf(request), response);
    return Promise.resolve();
  }
}

/** A browser with one service worker, and the server behind it */
function start() {
  const kept = new Map<string, FakeCache>();
  let files: Record<string, string> = release(1);
  let state: 'up' | 'offline' | 'broken' | 'silent' = 'up';
  /** A server from before the rules for /assets/ sends the page for a file that is gone. */
  let isLenient = false;
  const asked: string[] = [];
  const unregister = vi.fn(() => Promise.resolve(true));

  const fetch = async (request: Request | string) => {
    const path = pathOf(request);
    asked.push(path);
    if (state === 'offline') throw new TypeError('Failed to fetch');
    if (state === 'silent') return new Promise<Response>(() => undefined);
    if (state === 'broken') return new Response('Bad gateway', { status: 502 });
    const isPage = !path.startsWith('/assets/') && !(path in files);
    const found = isPage || (isLenient && !(path in files)) ? '/index.html' : path;
    const body = files[found];
    return body === undefined
      ? new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/html' } })
      : new Response(body, { headers: { 'Content-Type': typeOf(found) } });
  };
  const caches = {
    keys: () => Promise.resolve([...kept.keys()]),
    delete: (name: string) => Promise.resolve(kept.delete(name)),
    open: (name: string) => {
      const cache = kept.get(name) ?? new FakeCache();
      kept.set(name, cache);
      return Promise.resolve(cache);
    },
  };

  type Listener = (event: object) => void;
  let listeners: Record<string, Listener | undefined> = {};
  /** Sends an event and waits for all that the worker does because of it. */
  const send = async (type: string, fields: object = {}) => {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners[type]?.({
      ...fields,
      waitUntil: (promise: Promise<unknown>) => work.push(promise),
      respondWith: (promise: Promise<Response>) => (answer = promise),
    });
    const response = await answer;
    if (state !== 'silent') while (work.length > 0) await work.shift();
    return response;
  };
  const install = async (name: string) => {
    listeners = {};
    const self = {
      addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
      skipWaiting: () => undefined,
      clients: { claim: () => Promise.resolve() },
      registration: { unregister },
      location: { origin: ORIGIN },
    };
    // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call
    new Function('self', 'caches', 'fetch', read(name))(self, caches, fetch);
    await send('install');
    await send('activate');
  };
  const get = (path: string, mode = 'cors', method = 'GET') => {
    const { url } = new Request(ORIGIN + path);
    return send('fetch', { request: { url, mode, method } });
  };

  return {
    install,
    /** What the worker answers. Undefined: it leaves the request to the browser. */
    get: async (path: string) => (await get(path))?.text(),
    /** The release whose page opens */
    open: async (path = '/') =>
      /index-(\d)/.exec((await (await get(path, 'navigate'))?.text()) ?? '')?.[1],
    leaves: async (path: string, mode?: string, method?: string) =>
      (await get(path, mode, method)) === undefined,
    deploy: (n: number) => (files = release(n)),
    withdraw: (path: string) =>
      (files = Object.fromEntries(Object.entries(files).filter(([p]) => p !== path))),
    server: (next: typeof state) => (state = next),
    lenient: () => (isLenient = true),
    replacePage: (html: string) => (files = { ...files, '/index.html': html }),
    kept: () => [...kept.values()].map((cache) => [...cache.files.keys()].sort()),
    asked,
    unregister,
  };
}

describe('sw.js', () => {
  it('opens every page without a connection after one visit', async () => {
    const site = start();
    await site.install('sw.js');
    site.server('offline');
    expect(await site.open('/')).toBe('1');
    expect(await site.open('/city/타이베이/my-route')).toBe('1');
    expect(await site.get('/assets/index-1.js')).toBe('app 1');
    expect(await site.get('/assets/index-1.css')).toBe('style 1');
    expect(await site.get('/logo.png')).toBe('logo');
  });

  it('shows a new release at the next start, while an old tab keeps its files', async () => {
    const site = start();
    await site.install('sw.js');
    await site.open();
    await site.get('/assets/MapView-1.js');
    site.deploy(2);
    expect(await site.open()).toBe('2');
    expect(await site.get('/assets/index-2.js')).toBe('app 2');
    // The old tab: its files are gone from the server.
    expect(await site.get('/assets/MapView-1.js')).toBe('map 1');
    site.server('offline');
    expect(await site.open()).toBe('2');
    expect(await site.get('/assets/index-2.css')).toBe('style 2');
  });

  it('keeps two releases, and what is still used of an older one', async () => {
    const site = start();
    await site.install('sw.js');
    await site.get('/assets/font.woff2');
    for (const n of [2, 3]) {
      site.deploy(n);
      await site.open();
      await site.get('/assets/font.woff2');
    }
    expect(site.kept()).toHaveLength(2);
    expect(site.kept().flat().join()).not.toContain('index-1');
    expect(site.asked.filter((path) => path === '/assets/font.woff2')).toHaveLength(1);
  });

  it('goes back to an earlier release', async () => {
    const site = start();
    await site.install('sw.js');
    site.deploy(2);
    await site.open();
    site.deploy(1);
    expect(await site.open()).toBe('1');
    site.server('offline');
    expect(await site.open()).toBe('1');
  });

  it('keeps the last whole release when a file of the new one is missing', async () => {
    const site = start();
    await site.install('sw.js');
    site.deploy(2);
    site.withdraw('/assets/index-2.css');
    expect(await site.open()).toBe('2');
    site.server('offline');
    expect(await site.open()).toBe('1');
  });

  it('opens the kept page when the server is broken or does not answer', async () => {
    const site = start();
    await site.install('sw.js');
    site.server('broken');
    expect(await site.open()).toBe('1');
    vi.useFakeTimers();
    site.server('silent');
    const page = site.open();
    await vi.advanceTimersByTimeAsync(4000);
    expect(await page).toBe('1');
    vi.useRealTimers();
  });

  it('never keeps the page in place of a file, nor the page of someone else', async () => {
    const site = start();
    await site.install('sw.js');
    site.lenient();
    site.deploy(2);
    await site.get('/assets/MapView-1.js');
    expect(site.kept().flat()).not.toContain('/assets/MapView-1.js');
    site.replacePage('<h1>Wi-Fi login</h1><script src="/assets/login.js"></script>');
    await site.open();
    site.server('offline');
    expect(await site.open()).toBe('1');
  });

  it('keeps one copy when two tabs open a new release together', async () => {
    const site = start();
    await site.install('sw.js');
    site.deploy(2);
    await Promise.all([site.open(), site.open()]);
    const pages = site.kept().map((names) => names.find((name) => name.includes('index-')));
    expect(pages).toEqual(['/assets/index-1.css', '/assets/index-2.css']);
  });

  it('leaves the API, photos, other sites and everything that is sent to the browser', async () => {
    const site = start();
    await site.install('sw.js');
    const before = site.kept();
    for (const path of [
      '/v1/me',
      '/v1/trips',
      '/v1/auth/login',
      '/v1/places/73',
      '/photos/73.webp',
    ]) {
      expect(await site.leaves(path), path).toBe(true);
    }
    expect(await site.leaves('/v1/auth/callback', 'navigate')).toBe(true);
    expect(await site.leaves('/', 'navigate', 'POST')).toBe(true);
    expect(await site.leaves('/assets/x.js', 'cors', 'POST')).toBe(true);
    expect(site.kept()).toEqual(before);
  });

  it('does not install when the server has no whole page', async () => {
    const site = start();
    site.withdraw('/assets/index-1.js');
    await expect(site.install('sw.js')).rejects.toThrow();
  });
});

describe('sw-off.js', () => {
  it('removes all that was kept and takes itself out', async () => {
    const site = start();
    await site.install('sw.js');
    await site.install('sw-off.js');
    expect(site.kept()).toEqual([]);
    expect(site.unregister).toHaveBeenCalledOnce();
    expect(await site.leaves('/', 'navigate')).toBe(true);
    expect(await site.leaves('/assets/index-1.js')).toBe(true);
  });
});

describe('manifest.json', () => {
  it('names icons of the size that they have', () => {
    const { icons } = JSON.parse(read('manifest.json')) as {
      icons: { src: string; sizes: string; purpose?: string }[];
    };
    for (const { src, sizes } of icons) {
      const png = readFileSync(`public${src}`);
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, src).toBe(sizes);
    }
    expect(icons.map(({ sizes, purpose }) => `${purpose ?? 'any'} ${sizes}`)).toEqual([
      'any 192x192',
      'any 512x512',
      'maskable 192x192',
      'maskable 512x512',
    ]);
  });
});
