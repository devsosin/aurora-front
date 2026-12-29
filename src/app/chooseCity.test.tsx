import { screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import type MapView from '../features/map/MapView';
import { mockApi } from '../test/api';
import { city, keepOld, picked, picks, pin } from '../test/fixtures';
import { renderApp } from '../test/renderApp';

type MapProps = ComponentProps<typeof MapView>;
const mapView = vi.hoisted(() => vi.fn<(props: MapProps) => ReactNode>(() => null));
vi.mock('../features/map/MapView', () => ({ default: (props: MapProps) => mapView(props) }));

const CITIES = [
  city('가상시', '일본', ['top']),
  { ...city('먼시', '스위스', ['top']), lat: 46, lng: 8 },
  city('다른시', '일본', ['top']),
];
const API = {
  '/cities': () => CITIES,
  '/picks': () => picks([picked(1, '첫 탑')]),
  '/routes': () => ({ routes: [], hasMore: false, total: 0 }),
};
const map = () => mapView.mock.lastCall?.[0] as MapProps;
const framed = () => map().stage.places.slice(0, map().stage.lead);

beforeEach(() => {
  mapView.mockClear();
});

it.each([
  ['일본', ['가상시', '다른시']],
  ['전체', ['가상시', '다른시']],
  ['유럽', ['먼시']],
])('frames %s without the city that was open last, if it lies elsewhere', async (region, own) => {
  mockApi(API);
  keepOld({ [region === '유럽' ? '가상시' : '먼시']: { days: [[pin(1, '탑')]] } });
  const { user } = renderApp('/cities');
  await user.click(await screen.findByRole('button', { name: region }));
  await waitFor(() => {
    expect(map().stage.frame).toBe(`cities|${region}`);
  });
  expect(framed().map(({ name }) => name)).toEqual(own);
});

it('does not move to a chosen city before it knows where that is', async () => {
  mockApi(API);
  const answer = fetch;
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    if (decodeURIComponent(input).includes('/cities/다른시/picks')) await held;
    return answer(input, init);
  });
  const { user, url } = renderApp('/city/가상시');
  await screen.findByText('첫 탑');
  // The map comes after the first list.
  await waitFor(() => {
    expect(mapView).toHaveBeenCalled();
  });
  await user.click(screen.getByRole('link', { name: '가상시, 도시 바꾸기' }));
  await user.click(await screen.findByRole('link', { name: /^다른시/ }));
  await waitFor(() => {
    expect(url()).toBe('/city/다른시');
  });
  // What is still listed is of the city that was left.
  await waitFor(() => {
    expect(map().stage.places.map(({ name }) => name)).toEqual(['첫 탑']);
  });
  expect(map().stage.frame).toBe('');
  release();
  await waitFor(() => {
    expect(map().stage.frame).toBe('city|다른시');
  });
  expect(map().stage.view).not.toBeNull();
});

it.each(['saved', 'routes'])(
  'shows the chosen city where its %s page has nothing to show',
  async (page) => {
    mockApi(API);
    const { user } = renderApp(`/cities?page=${page}`);
    await user.click(await screen.findByRole('button', { name: '유럽' }));
    await user.click(await screen.findByRole('link', { name: /^먼시/ }));
    await waitFor(() => {
      expect(map().stage.view).toEqual({ lat: 46, lng: 8, zoom: 11 });
    });
  },
);
