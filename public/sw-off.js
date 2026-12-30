// Switches the service worker off for everybody: put this in place of sw.js, see DEPLOY.md.
// Browsers look for a new sw.js whenever a page of the site opens. This one removes what the other
// kept, takes itself out and leaves everything to the server. Open tabs go on undisturbed.

self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
      await self.registration.unregister();
    })(),
  );
});
