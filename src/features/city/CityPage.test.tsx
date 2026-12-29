import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mockApi } from '../../test/api';
import { city, kept, picked, picks, pin } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const CITIES = [city('가상시', '일본', ['top', 'parents']), city('다른시', '스페인', ['top'])];
const theme = (name: string) => screen.findByRole('button', { name });

it('puts the themes before the views and shows open views only', async () => {
  mockApi({ '/cities': () => CITIES, '/picks': () => picks([picked(1, '첫 탑')]) });
  renderApp('/city/가상시');

  const views = within(await screen.findByRole('group', { name: '추천 기준' }));
  expect(views.getAllByRole('button').map((b) => b.textContent)).toEqual(['추천', '부모님과']);
  const night = await theme('야경');
  expect(
    night.compareDocumentPosition(views.getByRole('button', { name: '추천' })) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(await screen.findByText('첫 탑에 가는 이유')).toBeVisible();
  expect(screen.getByText('명소, 12명이 다녀왔어요')).toBeVisible();
});

it('combines themes and a view in the URL and in the request', async () => {
  const requests = mockApi({ '/cities': () => CITIES, '/picks': () => picks([picked(1, '탑')]) });
  const { user, url, back } = renderApp('/city/가상시');

  await user.click(await theme('야경'));
  await user.click(await theme('맛집'));
  await user.click(await screen.findByRole('button', { name: '부모님과' }));

  expect(url()).toBe('/city/가상시?theme=food,night&view=parents');
  await waitFor(() => {
    expect(requests).toContainEqual(
      expect.stringMatching(
        /^\/v1\/map\/picks\?north=.*&view=parents&themes=식도락,야경\/도시&page=0$/,
      ),
    );
  });
  expect(await theme('야경')).toHaveAttribute('aria-pressed', 'true');

  back();
  await waitFor(() => {
    expect(url()).toBe('/city/가상시?theme=food,night');
  });
});

it('offers a way on when no place of the map has the theme', async () => {
  mockApi({
    '/cities': () => [
      { ...CITIES[0], lat: 1, lng: 1.5 },
      { ...CITIES[1], lat: 1, lng: 1.1 },
    ],
    '/map/picks': (url) => picks(url.searchParams.has('themes') ? [] : [picked(1, '탑')]),
    '/picks': () => picks([picked(1, '탑')]),
  });
  const { user, url, back } = renderApp('/city/가상시?theme=shopping&at=1,1,12');

  expect(
    await screen.findByText("이 지역에는 아직 소개할 '쇼핑' 테마 장소가 없어요"),
  ).toBeVisible();
  const nearest = within(screen.getByRole('navigation', { name: '가까운 도시' }));
  expect(nearest.getAllByRole('link').map((link) => link.textContent)).toEqual([
    '다른시 11km',
    '가상시 56km',
  ]);
  await user.click(screen.getByRole('button', { name: '더 넓은 지역 보기' }));
  expect(url()).toBe('/city/가상시?theme=shopping&at=1,1,10');
  back();
  await user.click(await screen.findByRole('button', { name: '모든 테마 보기' }));
  expect(url()).toBe('/city/가상시?at=1,1,12');
  expect(await screen.findByText('탑')).toBeVisible();
});

it('says in one line that a companion has nothing here, and shows other places', async () => {
  const requests = mockApi({
    '/cities': () => CITIES,
    '/map/picks': (url) =>
      picks(url.searchParams.get('view') === 'kids' ? [] : [picked(1, '산길')], {
        center: { name: '산골', city: null },
      }),
    '/picks': () => picks([picked(1, '탑')]),
  });
  renderApp('/city/가상시?view=kids&at=3,3,12');
  expect(await screen.findByText('산길')).toBeVisible();
  expect(screen.getByText(/^이 지역의 '아이와' 추천은 아직 없어요/)).toBeVisible();
  expect(await screen.findByRole('link', { name: '산골, 도시 바꾸기' })).toBeVisible();
  expect(await screen.findByRole('button', { name: '아이와' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(requests.filter((r) => r.includes('/map/picks'))).toHaveLength(2);
});

it('leads from a short list of a view to the recommended places with the theme', async () => {
  mockApi({ '/cities': () => CITIES, '/picks': () => picks([picked(1, '탑')]) });
  const { user, url } = renderApp('/city/가상시?theme=food&view=parents');

  await user.click(await screen.findByRole('button', { name: "추천 탭에서 '맛집' 더 보기" }));
  expect(url()).toBe('/city/가상시?theme=food');
});

it('shows places without a city with their region, and adds them under that name', async () => {
  const spring = { ...picked(2, '온천 마을'), city: null, region: '산골' };
  mockApi({
    '/cities': () => CITIES,
    '/map/picks': () => picks([{ ...picked(1, '탑'), city: '가상시', region: null }, spring]),
    '/picks': () => picks([picked(1, '탑')]),
  });
  const { user } = renderApp('/city/가상시?at=1,1,10');
  expect(await screen.findByText('산골, 명소, 12명이 다녀왔어요')).toBeVisible();
  expect(screen.getByText('가상시, 명소, 12명이 다녀왔어요')).toBeVisible();
  await user.click(screen.getByRole('button', { name: '온천 마을 일정에 담기' }));
  expect(kept().trips[0]?.days).toMatchObject([[{ id: 2, city: '산골' }]]);
});

it('adds the next page and keeps the first', async () => {
  mockApi({
    '/cities': () => CITIES,
    '/picks': (url) =>
      url.searchParams.get('page') === '0'
        ? picks([picked(1, '첫 탑')], { hasMore: true, total: 2 })
        : picks([picked(2, '둘째 탑', { reason: null })], { total: 2 }),
  });
  const { user } = renderApp('/city/가상시');

  await user.click(await screen.findByRole('button', { name: '더 보기' }));
  expect(await screen.findByText('둘째 탑')).toBeVisible();
  expect(screen.getByText('첫 탑')).toBeVisible();
  expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument();
});

it('finds a place by its former name and shows that name', async () => {
  mockApi({
    '/cities': () => CITIES,
    '/picks': () => picks([picked(1, '새 이름 식당')]),
    '/search': () => [
      { id: 1, name: '새 이름 식당', category: '식당', lat: 1, lng: 1, matchedAlias: '101 식당' },
    ],
  });
  const { user, url } = renderApp('/city/가상시');

  await user.type(await screen.findByRole('searchbox'), '101');
  expect(await screen.findByText('식당, 다른 이름 101 식당')).toBeVisible();
  expect(url()).toBe('/city/가상시?q=101');

  await user.click(await theme('야경'));
  expect(url()).toBe('/city/가상시?theme=night');
  expect(screen.getByRole('searchbox')).toHaveValue('');
});

it('says so when nothing is found', async () => {
  mockApi({ '/cities': () => CITIES, '/picks': () => picks([]), '/search': () => [] });
  renderApp('/city/가상시?q=없는곳');
  expect(await screen.findByText('맞는 장소가 없어요')).toBeVisible();
});

it('loads again after an error', async () => {
  let broken = true;
  mockApi({
    '/cities': () => CITIES,
    '/picks': () => (broken ? new Response(null, { status: 500 }) : picks([picked(1, '탑')])),
  });
  const { user } = renderApp('/city/가상시');

  expect(await screen.findByRole('alert')).toHaveTextContent('장소를 불러오지 못했어요');
  broken = false;
  await user.click(screen.getByRole('button', { name: '다시 시도' }));
  expect(await screen.findByText('탑')).toBeVisible();
});

it('shows the written line of a place until something is chosen', async () => {
  const places = [picked(1, '첫 탑', { line: '강 건너 야경 보기 좋음' }), picked(2, '둘째 탑')];
  mockApi({
    '/cities': () => CITIES,
    '/picks': () => picks(places),
  });
  const { user, back } = renderApp('/city/가상시');
  expect(await screen.findByText('강 건너 야경 보기 좋음')).toBeVisible();
  expect(screen.queryByText('첫 탑에 가는 이유')).not.toBeInTheDocument();
  expect(screen.getByText('둘째 탑에 가는 이유')).toBeVisible();

  await user.click(await theme('야경'));
  expect(await screen.findByText('첫 탑에 가는 이유')).toBeVisible();
  expect(screen.queryByText('강 건너 야경 보기 좋음')).not.toBeInTheDocument();
  back();
  expect(await screen.findByText('강 건너 야경 보기 좋음')).toBeVisible();
  await user.click(await screen.findByRole('button', { name: '부모님과' }));
  expect(await screen.findByText('첫 탑에 가는 이유')).toBeVisible();
});

it.each([
  ['the written line', '', '강 건너 야경 보기 좋음'],
  ['the review with a theme', '&theme=night', '첫 탑에 가는 이유'],
])('finds a place with %s', async (_, chosen, text) => {
  mockApi({
    '/cities': () => CITIES,
    '/picks': () => picks([picked(1, '첫 탑', { line: '강 건너 야경 보기 좋음' })]),
    '/places/search': () => [{ ...pin(1, '첫 탑'), matchedAlias: null }],
  });
  renderApp(`/city/가상시?q=탑${chosen}`);
  expect(await screen.findByText(text)).toBeVisible();
});

const few = (places: number) => {
  const { views, ...rest } = city('가상시', '스페인', ['top']);
  const [top, ...others] = views;
  return {
    ...rest,
    views: [{ ...top, placeCount: places, fewPlaces: true }, ...others],
  };
};

it.each([1, 4, 8])('is a finished page for a city with places: %i', async (count) => {
  mockApi({
    '/cities': () => [few(count), { ...CITIES[1], lat: 1, lng: 1.5 }],
    '/picks': () => picks(Array.from({ length: count }, (_, i) => picked(i + 1, `탑 ${i + 1}`))),
  });
  renderApp('/city/가상시');
  expect(await screen.findByText('아직 후기가 적어서 소개할 곳이 많지 않아요.')).toBeVisible();
  expect(screen.getByText(`이 지역 추천 장소 ${count}곳`)).toBeVisible();
  expect(screen.getAllByText(/^탑 \d$/)).toHaveLength(count);
  // One view is no choice.
  expect(screen.queryByRole('group', { name: '추천 기준' })).not.toBeInTheDocument();
  const nearest = within(screen.getByRole('navigation', { name: '가까운 도시' }));
  expect(nearest.getAllByRole('link').map((link) => link.textContent)).toEqual([
    expect.stringMatching(/^다른시 \d+km$/),
  ]);
});

it('does not speak of few places where the map has many, or without the field', async () => {
  const many = () => picks([picked(1, '탑')], { total: 36 });
  mockApi({ '/cities': () => [few(8)], '/picks': many });
  renderApp('/city/가상시');
  expect(await screen.findByText('이 지역에서 많이 찾는 36곳')).toBeVisible();
  expect(screen.queryByText(/많지 않아요/)).not.toBeInTheDocument();
  cleanup();
  mockApi({ '/cities': () => CITIES, '/picks': () => picks([picked(1, '탑')]) });
  renderApp('/city/가상시');
  expect(await screen.findByText('이 지역에서 많이 찾는 1곳')).toBeVisible();
  expect(screen.queryByText(/많지 않아요/)).not.toBeInTheDocument();
});
