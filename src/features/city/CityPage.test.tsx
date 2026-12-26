import { screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mockApi } from '../../test/api';
import { city, picked, picks, pin, status } from '../../test/fixtures';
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
    expect(requests).toContain(
      '/v1/cities/가상시/picks?view=parents&themes=식도락,야경/도시&page=0',
    );
  });
  expect(await theme('야경')).toHaveAttribute('aria-pressed', 'true');

  back();
  await waitFor(() => {
    expect(url()).toBe('/city/가상시?theme=food,night');
  });
});

const NAMES = ['관광/명소', '식도락', '야경/도시', '카페투어'];
/** The counts of the API: those named here, 0 for the rest */
const counts = (places: Record<string, number>) =>
  NAMES.map((name) => ({ name, placeCount: places[name] ?? 0 }));
const offered = async () => {
  const group = within(await screen.findByRole('group', { name: /무엇을 하고 싶으세요/ }));
  return group.getAllByRole('button').map((button) => button.textContent);
};

it('hides themes without a chosen place, but not one that is chosen', async () => {
  mockApi({
    '/cities': () => CITIES,
    '/picks': (url) =>
      url.searchParams.get('view') === 'parents'
        ? picks(url.searchParams.get('themes') === '카페투어' ? [] : [picked(1, '탑')], {
            view: status('parents'),
            themes: counts({ '관광/명소': 1 }),
          })
        : picks([picked(1, '탑')], { themes: counts({ '관광/명소': 1, 카페투어: 2 }) }),
  });
  const { user, url } = renderApp('/city/가상시');
  await waitFor(async () => {
    // The rest of the nine is not in the answer: it stays.
    expect(await offered()).toEqual([
      '전체',
      '명소',
      '자연',
      '카페',
      '쇼핑',
      '문화, 역사',
      '액티비티',
      '휴양',
    ]);
  });

  await user.click(await theme('카페'));
  await user.click(await screen.findByRole('button', { name: '부모님과' }));
  expect(
    await screen.findByRole('heading', {
      name: "'부모님과' 탭에는 '카페' 테마 추천이 아직 없어요",
    }),
  ).toBeVisible();
  expect(await theme('카페')).toHaveAttribute('aria-pressed', 'true');

  await user.click(await theme('카페'));
  await waitFor(async () => {
    expect(await offered()).not.toContain('카페');
  });
  expect(screen.getByRole('button', { name: '전체' })).toHaveFocus();
  expect(url()).toBe('/city/가상시?view=parents');
});

it.each([
  ['an older server', undefined],
  ['no counts yet', []],
])('shows all themes and claims no order with %s', async (_name, themes) => {
  mockApi({ '/cities': () => CITIES, '/picks': () => picks([picked(1, '탑')], { themes }) });
  renderApp('/city/가상시?theme=night');
  expect(await screen.findByText("'야경' 테마 1곳")).toBeVisible();
  expect(await offered()).toHaveLength(10);
});

it('names the order of a theme: people who mention it', async () => {
  const themes = counts({ '야경/도시': 1, 식도락: 1 });
  mockApi({ '/cities': () => CITIES, '/picks': () => picks([picked(1, '탑')], { themes }) });
  const { user } = renderApp('/city/가상시?theme=night');
  expect(await screen.findByText("'야경' 후기가 많은 1곳")).toBeVisible();
  await user.click(await theme('맛집'));
  expect(
    await screen.findByText("여행자 40명의 후기에서 고른 '맛집, 야경' 테마 1곳"),
  ).toBeVisible();
});

it('offers a way on when no chosen place has the theme', async () => {
  mockApi({
    '/cities': () => CITIES,
    '/picks': (url) =>
      url.searchParams.get('page') === '0'
        ? picks([], { view: status('parents'), hasMore: true, total: 1 })
        : picks([picked(2, '작은 가게')], { total: 1 }),
  });
  const { user, url } = renderApp('/city/가상시?theme=shopping&view=parents');

  expect(
    await screen.findByRole('heading', {
      name: "'부모님과' 탭에는 '쇼핑' 테마 추천이 아직 없어요",
    }),
  ).toBeVisible();
  expect(await screen.findByRole('heading', { name: "'쇼핑' 후기에 나온 다른 곳" })).toBeVisible();
  expect(screen.getByText('여행자 40명의 후기에서 찾아봤어요')).toBeVisible();
  expect(await screen.findByText('작은 가게')).toBeVisible();

  await user.click(screen.getByRole('button', { name: '추천 탭에서 보기' }));
  expect(url()).toBe('/city/가상시?theme=shopping');
});

it('leads from a short list of a view to the recommended places with the theme', async () => {
  mockApi({
    '/cities': () => CITIES,
    '/picks': () => picks([picked(1, '탑')], { view: status('parents') }),
  });
  const { user, url } = renderApp('/city/가상시?theme=food&view=parents');

  await user.click(await screen.findByRole('button', { name: "추천 탭에서 '맛집' 더 보기" }));
  expect(url()).toBe('/city/가상시?theme=food');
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

it('explains a shared link to a view that is closed', async () => {
  mockApi({ '/cities': () => CITIES, '/picks': () => picks([], { view: status('solo', false) }) });
  const { user, url } = renderApp('/city/가상시?view=solo');

  expect(await screen.findByText("가상시의 '혼자' 추천은 아직 없어요")).toBeVisible();
  await user.click(screen.getByRole('button', { name: '추천 탭에서 보기' }));
  expect(url()).toBe('/city/가상시');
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

it('lists cities by region and keeps the theme, but only an open view', async () => {
  mockApi({ '/cities': () => CITIES, '/picks': () => picks([picked(1, '탑')]) });
  const { user, url } = renderApp('/cities?theme=night&view=parents');

  const link = await screen.findByRole('link', { name: '다른시 30곳' });
  expect(screen.getByRole('heading', { name: '유럽' })).toBeVisible();
  await user.click(link);
  await waitFor(() => {
    expect(url()).toBe('/city/다른시?theme=night');
  });
});

it('shows the written line of a place until something is chosen', async () => {
  const places = [picked(1, '첫 탑', { line: '강 건너 야경 보기 좋음' }), picked(2, '둘째 탑')];
  mockApi({
    '/cities': () => CITIES,
    '/picks': (url) => picks(places, { view: status(url.searchParams.get('view') as 'top') }),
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
