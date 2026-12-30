// The site is replaced as a whole while tabs stay open, and an installed app can stay open for days.
import type { createAppRouter } from './router';
import { hasToast } from '../components/toast';

const MINUTE = 60_000;
/** Whoever switches between apps does not ask each time. */
const CHECK_MS = 30 * MINUTE;

/** The file that starts the app, named by its content. None while developing. */
const entry = () =>
  document.querySelector<HTMLScriptElement>('script[type="module"][src^="/assets/"]');

/** Whether the server has another release than this page. False when it does not say. */
async function hasNewRelease() {
  const own = entry()?.getAttribute('src');
  if (!own) return false;
  try {
    const response = await fetch('/index.html', { cache: 'no-cache' });
    const page = await response.text();
    return response.ok && page.includes('src="/assets/') && !page.includes(`"${own}"`);
  } catch {
    return false; // No connection
  }
}

/**
 * Looks for a new release when the app comes back into sight, and when a file of this one is gone.
 * It takes effect with the next step to another page: nothing is typed or half done at that moment.
 */
export function followReleases(
  router: ReturnType<typeof createAppRouter>,
  reload = () => {
    window.location.reload();
  },
) {
  let isOld = false;
  let checked = Date.now();
  const check = async () => {
    checked = Date.now();
    if (!isOld) isOld = await hasNewRelease();
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible' && Date.now() - checked > CHECK_MS) void check();
  };
  const onMissing = () => void check();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('vite:preloadError', onMissing);
  const stop = router.subscribe('onResolved', ({ fromLocation, pathChanged }) => {
    // The way back from what was just done would be lost.
    if (!isOld || !fromLocation || !pathChanged || hasToast()) return;
    isOld = false; // Should the reload bring the same page again, it does not go on for ever.
    reload();
  });
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('vite:preloadError', onMissing);
    stop();
  };
}

/** Opens the site without a connection: `public/sw.js`. Without it everything else works. */
export function startServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // After the page: its files come first.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => undefined);
  });
}
