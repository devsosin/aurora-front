import { act, cleanup, screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { lastCity } from '../components/destination';
import type MapView from '../features/map/MapView';
import { mockApi } from '../test/api';
import type { City } from '../lib/api/types';
import { city, keepOld, picked, picks, pin } from '../test/fixtures';
import { renderApp } from '../test/renderApp';

type MapProps = ComponentProps<typeof MapView>;
const mapView = vi.hoisted(() => vi.fn<(props: MapProps) => ReactNode>(() => null));
vi.mock('../features/map/MapView', () => ({ default: (props: MapProps) => mapView(props) }));

it('has the name in the title, and a logo that leads to the start page', async () => {
  mockApi({ '/cities': () => [] });
  const { user, url } = renderApp('/city/가상시/saved');
  await waitFor(() => {
    expect(document.title).toBe('저장한 장소와 코스 - 오로라');
  });
  await user.click(screen.getByRole('link', { name: '오로라 첫 화면' }));
  await waitFor(() => {
    expect(document.title).toBe('오로라 - 당신의 여행 나침반');
  });
  expect(url()).toBe('/');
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

it('follows the map to another city, with a way back', async () => {
  const requests = mockApi(API);
  const { user, url, back } = renderApp('/city/가상시?theme=night&view=parents');
  await screen.findByText('첫 탑');
  const map = () => mapView.mock.lastCall?.[0] as MapProps;
  await waitFor(() => {
    expect(map().way).toMatchObject({ here: CITIES[0], followsMap: true });
  });
  const [, other] = CITIES as [City, City];

  await act(() => map().prepare(other));
  const before = requests.length;
  act(() => {
    map().onGo(other, true);
  });
  await waitFor(() => {
    expect(url()).toBe('/city/다른시?theme=night');
  });
  expect(screen.getByText('첫 탑')).toBeVisible(); // At once
  expect(requests).toHaveLength(before);

  await user.click(screen.getByRole('button', { name: '되돌리기' }));
  await waitFor(() => {
    expect(url()).toBe('/city/가상시?theme=night&view=parents');
  });

  act(() => {
    map().onGo(other, true);
  });
  expect(await screen.findByText('이제 다른시 장소를 보여 드려요')).toBeVisible();
  back();
  await waitFor(() => {
    expect(screen.queryByText('이제 다른시 장소를 보여 드려요')).not.toBeInTheDocument();
  });
});

it.each([
  ['/city/가상시?q=탑', false], // The name that is searched holds the city.
  ['/city/가상시/routes', false],
  ['/city/가상시/place/1', undefined],
  ['/city/가상시/my-route', undefined],
])('does not follow the map at %s', async (path, followsMap) => {
  mockApi({ ...API, '/search': () => [] });
  renderApp(path);
  const way = () => mapView.mock.lastCall?.[0].way;
  await waitFor(() => {
    expect(lastCity()).toBe('가상시');
    expect(mapView).toHaveBeenCalled();
  });
  await waitFor(() => {
    expect(way()?.followsMap).toBe(followsMap);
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
    mockApi({ '/cities': () => [] });
    const { url } = renderApp(old);
    await waitFor(() => {
      expect(url()).toBe('/');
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
