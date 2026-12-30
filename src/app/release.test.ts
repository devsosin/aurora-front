import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hideToast, showToast } from '../components/toast';
import { followReleases } from './release';
import { createAppRouter } from './router';

const page = (n: number) =>
  `<script type="module" crossorigin src="/assets/index-${n}.js"></script>`;
const reload = vi.fn();
const ask = vi.fn();
let stop: () => void;
let router: ReturnType<typeof createAppRouter>;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  document.head.innerHTML = page(1);
  reload.mockReset();
  ask.mockReset();
  vi.stubGlobal('fetch', ask);
  router = createAppRouter(createMemoryHistory({ initialEntries: ['/cities'] }));
  await router.load();
  stop = followReleases(router, reload);
});
afterEach(() => {
  stop();
  hideToast();
  document.head.innerHTML = '';
  vi.unstubAllGlobals();
});

const serve = (n: number) => ask.mockImplementation(() => Promise.resolve(new Response(page(n))));
const comeBack = async (minutes: number) => {
  vi.setSystemTime(Date.now() + minutes * 60_000);
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise((done) => setTimeout(done));
};
const goTo = (to: string) => router.navigate({ to });

it('takes a new release with the next page after the app was away', async () => {
  serve(2);
  await comeBack(31);
  expect(reload).not.toHaveBeenCalled();
  await router.navigate({ to: '.', search: { at: '1,2,3' } });
  expect(reload).not.toHaveBeenCalled();
  await goTo('/city/도쿄');
  expect(reload).toHaveBeenCalledOnce();
  await goTo('/cities');
  expect(reload).toHaveBeenCalledOnce();
});

it('asks at most twice an hour, and stays with the same release', async () => {
  serve(1);
  await comeBack(10);
  expect(ask).not.toHaveBeenCalled();
  await comeBack(25);
  await comeBack(5);
  expect(ask).toHaveBeenCalledOnce();
  await goTo('/city/도쿄');
  expect(reload).not.toHaveBeenCalled();
});

it('waits while something can still be undone', async () => {
  serve(2);
  await comeBack(31);
  showToast('일정을 지웠어요', () => undefined);
  await goTo('/city/도쿄');
  expect(reload).not.toHaveBeenCalled();
  hideToast();
  await goTo('/cities');
  expect(reload).toHaveBeenCalledOnce();
});

it('looks for a new release when a file of this one is gone', async () => {
  serve(2);
  window.dispatchEvent(new Event('vite:preloadError'));
  await new Promise((done) => setTimeout(done));
  await goTo('/city/도쿄');
  expect(reload).toHaveBeenCalledOnce();
});

it('stays without a connection, or when the server is broken', async () => {
  ask.mockRejectedValue(new TypeError('Failed to fetch'));
  await comeBack(31);
  ask.mockResolvedValue(new Response(page(2), { status: 502 }));
  await comeBack(31);
  expect(ask).toHaveBeenCalledTimes(2);
  await goTo('/city/도쿄');
  expect(reload).not.toHaveBeenCalled();
});
