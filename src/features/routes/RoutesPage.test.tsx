import { screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { CityRoute } from '../../lib/api/types';
import { mockApi } from '../../test/api';
import { city, cityRoute, keepOld, kept, picks, pin } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const [tower, park, market] = [pin(1, '탑'), pin(2, '공원'), pin(3, '시장')];
const page = (routes: CityRoute[], hasMore = false) => ({ routes, hasMore, total: routes.length });
const stories = () => screen.findAllByRole('article');

it('shows each post as it is, without unknown places', async () => {
  mockApi({
    '/routes': () =>
      page([
        cityRoute(1, [tower, null, park, tower], { companions: ['parents'], duration: '2박3일' }),
        cityRoute(2, [market, null], { duration: 'null' }),
      ]),
  });
  renderApp('/city/가상시/routes');
  const [story, ...others] = await stories();
  expect(others).toEqual([]);
  const inStory = within(story as HTMLElement);
  expect(inStory.getByRole('button', { name: '탑에서 공원까지, 지도에서 보기' })).toBeVisible();
  expect(inStory.getByText('부모님과, 2박 3일, 2곳')).toBeVisible();
  expect(inStory.getByText('탑, 공원')).toBeVisible();
  expect(inStory.getByRole('link', { name: '블로그 후기 보기' })).toHaveAttribute(
    'href',
    'https://blog.example/1',
  );
});

it('filters by companion and theme in the request, and by duration itself', async () => {
  const requests = mockApi({
    '/routes': (url) =>
      url.searchParams.get('page') === '0'
        ? page([cityRoute(1, [tower, park], { duration: '2박3일' })], true)
        : page([cityRoute(2, [park, market], { duration: '당일치기' })]),
  });
  const { user, url } = renderApp('/city/가상시/routes');
  await user.click(await screen.findByRole('button', { name: '아이와' }));
  await user.selectOptions(screen.getByRole('combobox', { name: '테마' }), '야경');
  await waitFor(() => {
    expect(requests).toContain(
      '/v1/cities/가상시/routes?companion=kids&themes=야경/도시&page=0&pageSize=50',
    );
  });
  await user.click(await screen.findByRole('button', { name: '더 보기' }));
  await waitFor(async () => {
    expect(await stories()).toHaveLength(2);
  });
  await user.selectOptions(screen.getByRole('combobox', { name: '여행 기간' }), '당일치기');
  expect(await stories()).toHaveLength(1);
  expect(url()).toBe('/city/가상시/routes?with=kids&topic=night&duration=당일치기');
});

it('looks on when the first routes have another duration', async () => {
  mockApi({
    '/routes': (url) =>
      url.searchParams.get('page') === '0'
        ? page([cityRoute(1, [tower, park])], true)
        : page([cityRoute(2, [park, market], { duration: '당일치기' })]),
  });
  renderApp('/city/가상시/routes?duration=당일치기');
  expect(await screen.findByRole('heading', { name: /공원에서 시장까지/ })).toBeVisible();
});

it('says when nothing fits', async () => {
  mockApi({ '/routes': () => page([]) });
  renderApp('/city/가상시/routes');
  expect(
    await screen.findByRole('heading', { name: '조건에 맞는 코스가 아직 없어요' }),
  ).toBeVisible();
});

it('makes another trip of a route, with a way back to the old one', async () => {
  keepOld({ 가상시: { days: [[market]] } });
  mockApi({ '/routes': () => page([cityRoute(1, [tower, park])]), '/picks': () => picks([]) });
  const { user, url } = renderApp('/city/가상시/routes');
  await user.click(await screen.findByRole('button', { name: '내 일정으로 가져오기' }));
  expect(
    screen.getByText('지금 일정: 가상시 (1일, 1곳). 지금 일정에 담으면 2일차로 들어가요.'),
  ).toBeVisible();
  await user.click(screen.getByRole('button', { name: '새 일정에 담기' }));
  expect(url()).toBe('/city/가상시/my-route');
  expect(await screen.findByRole('link', { name: '공원' })).toBeVisible();
  expect(screen.queryByRole('link', { name: '시장' })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: '되돌리기' }));
  expect(screen.getByRole('link', { name: '시장' })).toBeVisible();
  expect(screen.queryByRole('link', { name: '공원' })).not.toBeInTheDocument();
});

it('adds a route as a day, and knows in which city its stops are', async () => {
  keepOld({ 가상시: { days: [[market]] } });
  const temple = pin(4, '절', { lat: 1.4 });
  mockApi({
    '/routes': () => page([cityRoute(1, [tower, market, temple])]),
    '/cities': () => [
      city('가상시', '일본', ['top']),
      { ...city('옛시', '일본', ['top']), lat: 1.4 },
    ],
  });
  const { user } = renderApp('/city/가상시/routes');
  await user.click(await screen.findByRole('button', { name: '내 일정으로 가져오기' }));
  await user.click(screen.getByRole('button', { name: '지금 일정에 담기' }));
  expect(screen.getByText('2일차에 담았어요')).toBeVisible();
  expect(kept().trips).toHaveLength(1);
  expect(kept().trips[0]?.days.map((day) => day.map((p) => [p.name, p.city]))).toEqual([
    [['시장', '가상시']],
    [
      ['탑', '가상시'],
      ['절', '옛시'],
    ],
  ]);
});

it('keeps saved places and routes together', async () => {
  mockApi({ '/routes': () => page([cityRoute(1, [tower, park])]) });
  const { user } = renderApp('/city/가상시/routes');
  await user.click(await screen.findByRole('button', { name: '탑에서 공원까지 저장' }));
  await user.click(screen.getByRole('link', { name: '저장' }));
  expect(await screen.findByText('장소 0곳, 여행 코스 1개')).toBeVisible();
  await user.click(screen.getByRole('button', { name: '탑에서 공원까지 저장' }));
  expect(screen.getByText('장소나 여행 코스를 저장하면 여기에 모여요.')).toBeVisible();
});
