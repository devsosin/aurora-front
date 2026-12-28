import { cleanup, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { lastCity } from '../components/destination';
import { mockApi } from '../test/api';
import { city, keepOld, picked, picks, pin } from '../test/fixtures';
import { renderApp } from '../test/renderApp';

const mapView = vi.hoisted(() => vi.fn((): ReactNode => null));
vi.mock('../features/map/MapView', () => ({ default: () => mapView() }));

it('has the name in the title, and a logo that leads to the start page', async () => {
  mockApi({ '/picks': () => picks([]) });
  const { user, url } = renderApp('/city/가상시/saved');
  await waitFor(() => {
    expect(document.title).toBe('저장한 장소와 코스 - 오로라');
  });
  await user.click(screen.getByRole('link', { name: '오로라 첫 화면' }));
  await waitFor(() => {
    expect(document.title).toBe('타이베이 - 오로라');
  });
  expect(url()).toBe('/city/타이베이');
});

const CITIES = [city('가상시', '일본', ['top', 'parents']), city('다른시', '일본', ['top'])];
const API = {
  '/cities': () => CITIES,
  '/picks': () => picks([picked(1, '첫 탑')]),
  '/routes': () => ({ routes: [], hasMore: false, total: 0 }),
};

it('changes the city from the header, on the page one is on', async () => {
  mockApi(API);
  const { user, url, back } = renderApp('/city/가상시/routes?with=parents&view=parents');
  await user.click(await screen.findByRole('link', { name: '가상시, 도시 바꾸기' }));
  expect(screen.queryByRole('navigation', { name: '메뉴' })).not.toBeInTheDocument();
  await user.click(await screen.findByRole('link', { name: /^다른시/ }));
  await waitFor(() => {
    // The view is not open there.
    expect(url()).toBe('/city/다른시/routes?with=parents');
  });
  expect(await screen.findByRole('link', { name: '다른시, 도시 바꾸기' })).toBeVisible();
  expect(screen.getByRole('link', { name: '여행 코스' })).toHaveAttribute('aria-current', 'page');

  back(); // Not to the choice again
  await waitFor(() => {
    expect(url()).toBe('/city/가상시/routes?view=parents&with=parents');
  });
});

it('closes the choice where it was opened', async () => {
  mockApi(API);
  const { user, url } = renderApp('/city/가상시?theme=night');
  await screen.findByText('첫 탑');
  await user.click(screen.getByRole('link', { name: '가상시, 도시 바꾸기' }));
  await user.click(await screen.findByRole('button', { name: '가상시, 도시 고르기 닫기' }));
  await waitFor(() => {
    expect(url()).toBe('/city/가상시?theme=night');
  });
});

it('starts in the city that was open last, but not in one that it does not know', async () => {
  mockApi(API);
  renderApp('/city/다른시/saved');
  await waitFor(() => {
    expect(lastCity()).toBe('다른시');
  });
  cleanup();
  renderApp('/city/없는시/saved');
  await screen.findByRole('link', { name: '없는시, 도시 바꾸기' });
  cleanup();
  const { url } = renderApp('/');
  await waitFor(() => {
    expect(url()).toBe('/city/다른시');
  });
});

it('starts in the city of the trip for whoever was here before', () => {
  keepOld({ 옛시: { days: [[pin(1, '탑')]] } });
  expect(lastCity()).toBe('옛시');
});

it.each(['/auth/callback?access_token=secret&user=%7B%7D', '/index.html'])(
  'opens the start page for %s of the site before',
  async (old) => {
    mockApi({ '/picks': () => picks([]) });
    const { url } = renderApp(old);
    await waitFor(() => {
      expect(url()).toBe('/city/타이베이');
    });
  },
);

it('keeps the list when the map cannot be drawn', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined); // React reports what it caught.
  mapView.mockImplementation(() => {
    throw new Error('No WebGL');
  });
  mockApi({
    '/cities': () => [city('가상시', '일본', ['top'])],
    '/picks': () => picks([picked(1, '첫 탑')]),
  });
  renderApp('/city/가상시');
  expect(await screen.findByRole('heading', { name: '지도를 그릴 수 없어요' })).toBeVisible();
  expect(screen.getByText('첫 탑')).toBeVisible();
});

it('starts the map after the list', async () => {
  let answer: (() => void) | undefined;
  const list = new Promise<void>((resolve) => {
    answer = resolve;
  });
  mapView.mockImplementation(() => <p>지도</p>);
  mockApi({ '/cities': () => [] });
  const { fetch } = globalThis;
  vi.stubGlobal('fetch', async (path: string) => {
    if (!path.includes('/picks')) return fetch(path);
    await list;
    return Response.json(picks([picked(1, '첫 탑')]));
  });
  renderApp('/city/가상시');
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(screen.queryByText('지도')).not.toBeInTheDocument();
  answer?.();
  expect(await screen.findByText('지도')).toBeVisible();
});

it('takes the map out of reach while the panel covers it', async () => {
  mockApi({ '/picks': () => picks([picked(1, '첫 탑')]) });
  // jsdom has no layout: the map above the panel, and the area of both
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(50);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(300);
  const { user } = renderApp('/city/가상시');
  await user.click(await screen.findByRole('button', { name: '지도 가리고 넓게 보기' }));
  expect(await screen.findByRole('button', { name: '지도 다시 보기' })).toHaveFocus();
  const map = screen.getByRole('main').nextElementSibling;
  expect(map).toHaveAttribute('inert');
  await user.click(screen.getByRole('button', { name: '지도 다시 보기' }));
  expect(await screen.findByRole('button', { name: '지도 가리고 넓게 보기' })).toBeVisible();
  expect(map).not.toHaveAttribute('inert');
});
