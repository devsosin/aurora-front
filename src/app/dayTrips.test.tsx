import { act, screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import type MapView from '../features/map/MapView';
import { mockApi } from '../test/api';
import { city, keepOld, kept, picked, picks, pin, place } from '../test/fixtures';
import { renderApp } from '../test/renderApp';

type MapProps = ComponentProps<typeof MapView>;
const mapView = vi.hoisted(() => vi.fn<(props: MapProps) => ReactNode>(() => null));
vi.mock('../features/map/MapView', () => ({ default: (props: MapProps) => mapView(props) }));
const map = () => mapView.mock.lastCall?.[0] as MapProps;
const shown = () => map().stage.places.map(({ id }) => id);

const CITIES = [
  city('가상시', '일본', ['top', 'first']),
  { ...city('다른시', '일본', ['top']), lat: 1.4 },
];
const TOWERS = [picked(1, '첫 탑'), picked(2, '둘째 탑')];
/** In the other city, 44 km to the north */
const TEMPLE = picked(9, '먼 절', { lat: 1.4, dayTrip: { distanceKm: 44 } });
/** As a card shows it: the word for a straight distance is only heard */
const LABEL = '당일치기 · 도심에서 44km';
const API = {
  '/cities': () => CITIES,
  '/map/picks': (url: URL) =>
    Number(url.searchParams.get('north')) > 1.3
      ? picks([{ ...TEMPLE, city: '다른시', dayTrip: undefined }], {
          center: { name: '다른시', city: '다른시' },
        })
      : picks(TOWERS.map((tower) => ({ ...tower, city: '가상시' }))),
  '/picks': () => picks([TOWERS[0] ?? TEMPLE, TEMPLE, TOWERS[1] ?? TEMPLE]),
  '/places/9': () =>
    place({
      id: 9,
      name: '먼 절',
      lat: 1.4,
      inCity: { city: '다른시', authorCount: 9, companions: [] },
    }),
};
const row = async () => within((await screen.findByText('먼 절')).closest('li') ?? document.body);

it('keeps the day trips of a city in the list that follows the map, and out of its first view', async () => {
  mockApi(API);
  renderApp('/city/가상시');
  await waitFor(() => {
    expect(map().stage.places.map((one) => [one.id, one.city])).toEqual([
      [1, '가상시'],
      [9, '가상시'],
      [2, '가상시'],
    ]);
  });
  expect((await row()).getByText(LABEL)).toBeVisible();
  expect(screen.getAllByText(/^당일치기/)).toHaveLength(1);
  expect(screen.getByText('이 지역에서 많이 찾는 3곳')).toBeVisible();
  expect(map().stage.view?.lat).toBeLessThan(1.01);
});

it('stays in the city when a day trip is opened that is in another one', async () => {
  mockApi(API);
  const { user, url, back } = renderApp('/city/가상시');
  await waitFor(() => {
    expect(mapView).toHaveBeenCalled();
  });
  await user.click((await row()).getByRole('link'));
  expect(await screen.findByText('당일치기 · 가상시 도심에서 직선거리 44km')).toBeVisible();
  expect(url()).toBe('/city/가상시/place/9');
  expect(screen.getByRole('link', { name: '가상시, 도시 바꾸기' })).toBeVisible();
  // Also when the map moves on from there
  act(() => {
    map().onRest?.({ lat: 1.4, lng: 1, zoom: 12 });
  });
  await waitFor(() => {
    expect(url()).toBe('/city/가상시/place/9?at=1.4,1,12');
  });
  expect(screen.getByText('당일치기 · 가상시 도심에서 직선거리 44km')).toBeVisible();
  back();

  expect((await row()).getByText(LABEL)).toBeVisible();
  expect(url()).toBe('/city/가상시');
});

it('adds a day trip under the city that it is in', async () => {
  mockApi(API);
  const { user } = renderApp('/city/가상시');
  await user.click((await row()).getByRole('button', { name: '먼 절 일정에 담기' }));
  expect(kept().places).toMatchObject([{ id: 9, city: '다른시' }]);
});

it('has them after a small move, and not where the map looks at something else', async () => {
  mockApi(API);
  const { url } = renderApp('/city/가상시');
  await row();
  await waitFor(() => {
    expect(mapView).toHaveBeenCalled();
  });
  const view = map().stage.view ?? { lat: 0, lng: 0, zoom: 0 };
  const rest = (next: Partial<typeof view>) => {
    act(() => {
      map().onRest?.({ ...view, ...next });
    });
  };
  rest({ lng: view.lng + 0.001 });
  await waitFor(() => {
    expect(url()).toContain('at=');
  });
  expect((await row()).getByText(LABEL)).toBeVisible();
  rest({ zoom: view.zoom + 2 });
  await waitFor(() => {
    expect(shown()).toEqual([1, 2]);
  });
  // The other city has it as one of its own places.
  rest({ lat: 1.4 });
  await waitFor(() => {
    expect(url()).toContain('/city/다른시?');
  });
  await waitFor(() => {
    expect(shown()).toEqual([9]);
  });
});

it.each([
  ['a view', '?view=first', 'view=first'],
  ['a theme', '?theme=night', 'themes=야경/도시'],
])('asks the city for the day trips of %s', async (_, search, asked) => {
  const requests = mockApi({
    ...API,
    '/picks': (url) =>
      picks(url.search.includes('first') || url.searchParams.has('themes') ? [TEMPLE] : TOWERS),
  });
  renderApp(`/city/가상시${search}`);
  expect((await row()).getByText(LABEL)).toBeVisible();
  expect(requests.some((r) => r.startsWith('/v1/cities/가상시') && r.includes(asked))).toBe(true);
});

it('has those of a season', async () => {
  const seasons = [{ when: '봄', what: '벚꽃', line: '벚꽃이 피어요', authorCount: 3 }];
  const bloom = { ...TEMPLE, seasons };
  mockApi({
    ...API,
    '/map/picks': () => picks([{ ...picked(1, '첫 탑', { seasons }), city: '가상시' }]),
    '/picks': () => picks(TOWERS, { seasonal: [{ when: '봄', what: '벚꽃', places: [bloom] }] }),
  });
  renderApp('/city/가상시?season=봄 벚꽃');
  expect((await row()).getByText(LABEL)).toBeVisible();
});

it('has more of them on the next page', async () => {
  const pageOf = (url: URL) => Number(url.searchParams.get('page') ?? 0);
  mockApi({
    ...API,
    '/map/picks': (url) =>
      picks([{ ...(TOWERS[pageOf(url)] ?? TEMPLE), city: '가상시' }], {
        hasMore: pageOf(url) === 0,
      }),
    '/picks': (url) => picks(pageOf(url) ? [TOWERS[1] ?? TEMPLE, TEMPLE] : TOWERS.slice(0, 1)),
  });
  const { user } = renderApp('/city/가상시');
  await screen.findByText('첫 탑');
  expect(screen.queryByText('먼 절')).not.toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: '더 보기' }));
  expect((await row()).getByText(LABEL)).toBeVisible();
  await waitFor(() => {
    expect(shown()).toEqual([1, 2, 9]);
  });
});

it('shows the list of the map when the city does not answer', async () => {
  mockApi({ ...API, '/picks': () => new Response(null, { status: 500 }) });
  renderApp('/city/가상시?at=1,1,12');
  expect(await screen.findByText('둘째 탑')).toBeVisible();
  expect(screen.queryByText(/^당일치기/)).not.toBeInTheDocument();
});

it('says how travellers get there, on the card and on the page of the place', async () => {
  const temple = { ...TEMPLE, dayTrip: { distanceKm: 44, by: ['boat', 'tour', 'car'] } };
  mockApi({ ...API, '/picks': () => picks([...TOWERS, temple]) });
  const { user } = renderApp('/city/가상시');
  const card = await row();
  expect(card.getByText('투어나 렌터카로 많이 가요')).toBeVisible();
  // Whoever hears it gets that the distance is a straight one.
  expect(card.getByRole('link')).toHaveAccessibleName(
    /당일치기 · 도심에서 직선거리 44km\s*투어나 렌터카로 많이 가요/,
  );
  await user.click(card.getByRole('link'));
  const line = await screen.findByText('당일치기 · 가상시 도심에서 직선거리 44km');
  expect(within(line).getByText('투어나 렌터카로 많이 가요')).toBeVisible();
});

it('says nothing about the way when it knows none of them', async () => {
  const temple = { ...TEMPLE, dayTrip: { distanceKm: 44, by: ['boat'] } };
  mockApi({ ...API, '/picks': () => picks([...TOWERS, temple]) });
  renderApp('/city/가상시');
  const card = await row();
  expect(card.getByText(LABEL)).toBeVisible();
  expect(card.getByRole('link')).toHaveAccessibleName(/당일치기 · 도심에서 직선거리 44km/);
  expect(screen.queryByText(/많이 가요/)).not.toBeInTheDocument();
});

it.each([
  [/^1일차/, [[[1, 9]]]],
  [/^새 일정에 담기/, [[[1]], [[9]]]],
])('says that a day trip is far from all of the trip: %s', async (answer, trips) => {
  // 278 km to the north, as 몽생미셸 is that far from 파리
  const far = { ...TEMPLE, lat: 3.5, dayTrip: { distanceKm: 278, by: ['tour'] } };
  mockApi({ ...API, '/picks': () => picks([...TOWERS, far]) });
  keepOld({ 가상시: { days: [[pin(1, '첫 탑')]] } });
  const { user } = renderApp('/city/가상시');
  await user.click((await row()).getByRole('button', { name: '먼 절 일정에 담기' }));
  await user.click((await row()).getByRole('button', { name: /^먼 절, 담았어요/ }));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('지금 일정(가상시)에서 먼 곳이에요.')).toBeVisible();
  expect(kept().trips.flatMap(({ days }) => days.flat())).not.toContainEqual(
    expect.objectContaining({ id: 9 }),
  );
  await user.click(dialog.getByRole('button', { name: answer }));
  expect(kept().trips.map(({ days }) => days.map((day) => day.map(({ id }) => id)))).toEqual(trips);
});
