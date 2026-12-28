import { act, cleanup, screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { lastCity } from '../components/destination';
import type MapView from '../features/map/MapView';
import { mockApi } from '../test/api';
import { city, keepOld, picked, picks, pin, place } from '../test/fixtures';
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
    expect(url()).toBe('/city/다른시/routes?view=parents&with=parents');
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

const map = () => mapView.mock.lastCall?.[0] as MapProps;
const OTHER = { center: { name: '다른시', city: '다른시' } };
/** The list by where the middle of the map is: a city at 1, another at 2, and mountains between */
const MAP_API = {
  '/map/picks': (url: URL) => {
    const east = Number(url.searchParams.get('east'));
    if (east < 1.4) return picks([picked(1, '첫 탑')]);
    if (east > 1.8) return picks([picked(2, '둘째 탑')], OTHER);
    return picks([picked(3, '산길')], { center: { name: null, city: null } });
  },
  ...API,
};
const moveTo = async (lng: number) => {
  await waitFor(() => {
    expect(map().onRest).not.toBeNull();
  });
  act(() => {
    map().onRest?.({ lat: 1, lng, zoom: 12 });
  });
};

it('follows the map: the places, the name at the top and the city in the address', async () => {
  mockApi(MAP_API);
  const { url, back } = renderApp('/city/가상시?theme=night&view=parents');
  await screen.findByText('첫 탑');
  await moveTo(1.5);
  expect(await screen.findByText('산길')).toBeVisible();
  // The API has no name there. The map does, a moment later: until then the last one stays.
  expect(screen.getByRole('link', { name: '가상시, 도시 바꾸기' })).toBeVisible();
  const { asked, onLabel } = map();
  act(() => {
    onLabel({ frame: asked?.frame ?? '', name: '산골' });
  });
  expect(await screen.findByRole('link', { name: '산골, 도시 바꾸기' })).toBeVisible();
  // The courses are of the last city.
  expect(url()).toBe('/city/가상시?theme=night&view=parents&at=1,1.5,12');

  await moveTo(2);
  expect(await screen.findByText('둘째 탑')).toBeVisible();
  expect(await screen.findByRole('link', { name: '다른시, 도시 바꾸기' })).toBeVisible();
  await waitFor(() => {
    expect(url()).toBe('/city/다른시?theme=night&view=parents&at=1,2,12');
  });
  expect(lastCity()).toBe('다른시');
  // Moving the map is no page of its own.
  back();
  expect(url()).toBe('/city/다른시?theme=night&view=parents&at=1,2,12');
});

it('has no name for a wide map', async () => {
  mockApi(MAP_API);
  renderApp('/city/가상시?at=1,1.5,5');
  expect(await screen.findByText('둘째 탑')).toBeVisible();
  cleanup();
  mockApi({ '/map/picks': () => picks([picked(3, '산길')], { center: NOWHERE }), ...API });
  renderApp('/city/가상시?at=1,1.5,5');
  expect(await screen.findByRole('link', { name: '도시 고르기' })).toBeVisible();
});
const NOWHERE = { name: null, city: null };

it('keeps the list while the next one loads, and cancels one that is no longer wanted', async () => {
  mockApi(MAP_API);
  const { fetch } = globalThis;
  const signals: AbortSignal[] = [];
  let answer: (() => void) | undefined;
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const url = new URL(path, 'http://test');
    const east = Number(url.searchParams.get('east'));
    if (!path.includes('/map/') || east < 1.4 || east > 1.8) return fetch(path, init);
    if (init.signal) signals.push(init.signal);
    await new Promise<void>((resolve) => {
      answer = resolve;
    });
    return fetch(path, init);
  });
  renderApp('/city/가상시');
  await screen.findByText('첫 탑');
  await moveTo(1.5);
  await waitFor(() => {
    expect(signals).toHaveLength(1);
  });
  expect(screen.getByText('첫 탑')).toBeVisible();
  expect(map().stage.places.map(({ id }) => id)).toEqual([1]);

  await moveTo(2);
  expect(await screen.findByText('둘째 탑')).toBeVisible();
  expect(signals[0]?.aborted).toBe(true);
  // The late answer is about somewhere else.
  await act(async () => {
    answer?.();
    await Promise.resolve();
  });
  expect(screen.queryByText('산길')).not.toBeInTheDocument();
  expect(screen.getByText('둘째 탑')).toBeVisible();
});

it.each([404, 500, 429])('keeps the list after a %i, and tries again', async (status) => {
  let broken = false;
  mockApi({
    '/map/picks': (url) => (broken ? new Response(null, { status }) : MAP_API['/map/picks'](url)),
    ...API,
  });
  const { user } = renderApp('/city/가상시');
  await screen.findByText('첫 탑');
  broken = true;
  await moveTo(2);
  expect(await screen.findByRole('alert')).toHaveTextContent('장소를 새로 불러오지 못했어요');
  expect(screen.getByText('첫 탑')).toBeVisible();
  broken = false;
  await user.click(screen.getByRole('button', { name: '다시 시도' }));
  expect(await screen.findByText('둘째 탑')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('has a first list from a server without places by map', async () => {
  mockApi({ '/map/picks': () => new Response(null, { status: 404 }), ...API });
  renderApp('/city/가상시');
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(screen.getByText('첫 탑')).toBeVisible();
});

it('does not ask for a list when a place is opened, only when the map moves on from it', async () => {
  const requests = mockApi({ ...MAP_API, '/places/1': () => place({ id: 1, name: '첫 탑' }) });
  const asked = () => requests.filter((request) => request.includes('/map/picks')).length;
  const { user, url } = renderApp('/city/가상시?at=1,1,12');
  await user.click(await screen.findByRole('link', { name: /첫 탑/ }));
  expect(await screen.findByText('바람이 시원해요')).toBeVisible();
  expect(url()).toBe('/city/가상시/place/1?at=1,1,12');
  expect(asked()).toBe(1);
  await moveTo(2);
  await waitFor(() => {
    expect(map().stage.places.map(({ id }) => id)).toEqual([1, 2]);
  });
  expect(url()).toBe('/city/가상시/place/1?at=1,2,12');
  await user.click(screen.getByRole('link', { name: '목록' }));
  expect(await screen.findByText('둘째 탑')).toBeVisible();
});

it.each([
  '/city/가상시?q=탑', // The map shows what was found.
  '/city/가상시/routes',
  '/city/가상시/my-route',
])('does not follow the map at %s', async (path) => {
  mockApi({ ...API, '/search': () => [] });
  renderApp(path);
  await waitFor(() => {
    expect(lastCity()).toBe('가상시');
    expect(mapView).toHaveBeenCalled();
  });
  expect(map().onRest).toBeNull();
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
