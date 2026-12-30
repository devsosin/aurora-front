// Opens the site without a connection. It is the same file for every release: what belongs to one is
// read from the page itself, so nothing has to be built into it. How it works and how to switch it
// off for everybody: DEPLOY.md.
//
// It touches only the page and the files under /assets/. The API, photos and map tiles go past it:
// no answer of the API is ever kept.

/** One cache per release, the newest has the highest number. */
const PREFIX = 'aurora-release-';
/** The one before stays for tabs that are still open with it. */
const RELEASES = 2;
const PAGE = '/index.html';
/** In the page on every screen, and not under /assets/ */
const LOGO = '/logo.png';
/** So long the page waits for the server when there is a copy to show */
const PATIENCE_MS = 4000;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    fetch(PAGE, { cache: 'no-cache' })
      .then(inTurn(keepRelease))
      .then(async () => {
        if (!(await keptPage())) throw new Error('The page could not be kept');
      }),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  if (pathname.startsWith('/v1/')) return;
  if (request.mode === 'navigate') event.respondWith(openPage(event));
  else if (pathname.startsWith('/assets/')) event.respondWith(openAsset(event));
  else if (pathname === LOGO) event.respondWith(fetch(request).catch(() => find(LOGO, true)));
});

/** From the server, so that a new release shows at once. The copy is for when no good answer comes. */
async function openPage(event) {
  const fresh = fetch(event.request, { cache: 'no-cache' });
  event.waitUntil(
    fresh.then((response) => inTurn(keepRelease)(response.clone())).catch(() => undefined),
  );
  const answer = await Promise.race([fresh, wait(PATIENCE_MS)]).catch(() => undefined);
  if (answer && answer.status < 500) return answer;
  return (await keptPage()) ?? fresh;
}

/** The name of a file has the hash of what is in it: a copy is never old. */
async function openAsset(event) {
  const { request } = event;
  const kept = await find(request);
  const response = kept ?? (await fetch(request));
  if (isAsset(response)) {
    event.waitUntil(inTurn(keepAsset)(request, response.clone()).catch(() => undefined));
  }
  return response;
}

/** Keeps the page together with the files it names: all of them, or nothing. */
async function keepRelease(response) {
  if (!response.ok || !isHtml(response)) return;
  const html = await response.clone().text();
  const names = [...new Set(html.match(/\/assets\/[^"']+/g))];
  // Something else, such as the page of a Wi-Fi that asks for a login
  if (!html.includes('id="root"') || names.length === 0) return;
  if ((await (await keptPage())?.text()) === html) return;

  const files = await Promise.all(
    names.map(async (name) => {
      const file = (await find(name)) ?? (await fetch(name));
      if (!isAsset(file)) throw new Error(`Not there: ${name}`);
      return [name, file];
    }),
  );
  const logo = await fetch(LOGO);
  if (logo.ok && !isHtml(logo)) files.push([LOGO, logo]);

  const [last] = await releases();
  const cache = await caches.open(PREFIX + (last ? numberOf(last) + 1 : 1));
  await Promise.all(files.map(([name, file]) => cache.put(name, file)));
  // Last: only a release with its page counts.
  await cache.put(PAGE, response);
  const old = (await releases()).slice(RELEASES);
  await Promise.all(old.map((name) => caches.delete(name)));
}

/** With the newest release, so that what is still in use does not go with an old one */
async function keepAsset(request, response) {
  const [newest] = await releases();
  if (!newest) return;
  const cache = await caches.open(newest);
  if (!(await cache.match(request, MATCH))) await cache.put(request, response);
}

const MATCH = { ignoreVary: true };
const numberOf = (name) => Number(name.slice(PREFIX.length));
const isHtml = (response) => (response.headers.get('Content-Type') ?? '').includes('text/html');
/** A server without its rules for /assets/ sends the page in place of a file that is gone. */
const isAsset = (response) => response.ok && !isHtml(response);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** The newest one first */
async function releases() {
  const names = (await caches.keys()).filter((name) => name.startsWith(PREFIX));
  return names.sort((a, b) => numberOf(b) - numberOf(a));
}

async function find(request, isNeeded = false) {
  for (const name of await releases()) {
    const response = await (await caches.open(name)).match(request, MATCH);
    if (response) return response;
  }
  return isNeeded ? Response.error() : undefined;
}

const keptPage = () => find(PAGE);

let last = Promise.resolve();
/** One after the other: two tabs that open together would both keep the new release. */
function inTurn(work) {
  return (...args) => {
    const done = last.then(() => work(...args));
    last = done.catch(() => undefined);
    return done;
  };
}
