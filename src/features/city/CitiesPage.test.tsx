import { screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mockApi } from '../../test/api';
import { city, keepOld, picks, pin } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const API = {
  '/cities': () => [
    city('타이베이', '대만', ['top']),
    city('가상시', '일본', ['top', 'parents']),
    city('다른시', '스페인', ['top']),
    city('먼시', '페루', ['top']),
  ],
  '/picks': () => picks([]),
  '/routes': () => ({ routes: [], hasMore: false, total: 0 }),
};
const names = () =>
  within(screen.getByRole('main'))
    .getAllByRole('listitem')
    .map((item) => item.querySelector('b')?.textContent);

it('asks a first visit where to go, without a menu of a city', async () => {
  mockApi(API);
  const { user, url } = renderApp('/?theme=night');
  expect(await screen.findByRole('heading', { name: '어디로 가세요?' })).toBeVisible();
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: '타이베이부터 보기' }));
  await waitFor(() => {
    expect(url()).toBe('/city/타이베이?theme=night');
  });
});

it.each(['/city/가상시', '/city/가상시/place/1', '/city/가상시/shared#1.0.1.0.x'])(
  'does not ask at %s',
  async (link) => {
    mockApi(API);
    const { url } = renderApp(link);
    expect(await screen.findByRole('link', { name: '가상시, 도시 바꾸기' })).toBeVisible();
    expect(url()).toBe(link);
  },
);

it('keeps the theme and the view', async () => {
  mockApi(API);
  const { user, url } = renderApp('/cities?theme=night&view=parents');
  await user.click(await screen.findByRole('link', { name: '다른시 스페인' }));
  await waitFor(() => {
    expect(url()).toBe('/city/다른시?theme=night&view=parents');
  });
});

it('starts with the region of the open city, and marks it', async () => {
  mockApi(API);
  keepOld({ 가상시: { days: [[pin(1, '탑')]] } });
  const { user } = renderApp('/cities');
  const open = await screen.findByRole('link', { name: '가상시 내 일정에 1곳' });
  expect(open).toHaveAttribute('aria-current', 'true');
  expect(names()).toEqual(['가상시']);
  expect(screen.queryByText('타이베이부터 보기')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: '유럽' }));
  expect(names()).toEqual(['다른시']);
  await user.click(screen.getByRole('button', { name: '전체' }));
  expect(names()).toEqual(['가상시', '타이베이', '다른시', '먼시']);
  expect(screen.getByRole('heading', { name: '그 밖' })).toBeVisible();
});

it('finds a city by its name or its country in any region', async () => {
  mockApi({ '/cities/런던/picks': () => new Response(null, { status: 404 }), ...API });
  const { user } = renderApp('/cities');
  const field = await screen.findByRole('searchbox', { name: '도시나 나라 이름 검색' });
  await screen.findByRole('link', { name: /타이베이/ });
  await user.type(field, '스페');
  expect(names()).toEqual(['다른시']);
  await user.clear(field);
  await user.type(field, '타입'); // On the way to 타이베
  expect(names()).toEqual(['타이베이']);
  await user.clear(field);
  await user.type(field, '런던');
  expect(await screen.findByRole('heading', { name: "'런던' 검색 결과가 없어요" })).toBeVisible();
  await user.click(screen.getByRole('button', { name: '일본' }));
  expect(field).toHaveValue('');
  expect(names()).toEqual(['가상시']);
});

const travellers = (one: ReturnType<typeof city>, authorCount: number) => ({ ...one, authorCount });

it('shows the main cities of a region, and the rest by country when asked', async () => {
  const japan = Array.from({ length: 8 }, (_, i) =>
    travellers(city(`일본${i}`, '일본', ['top']), 10 + i),
  );
  mockApi({
    ...API,
    '/cities': () => [
      ...japan,
      travellers(city('독일시', '독일', ['top']), 9),
      travellers(city('그리스시', '그리스', ['top']), 8),
      travellers(city('독일촌', '독일', ['top']), 7),
      travellers(city('벨기에시', '벨기에', ['top']), 6),
      city('괌', '미국', ['top']),
      city('미국시', '미국', ['top']),
      city('호주시', '호주', ['top']),
    ],
  });
  const { user } = renderApp('/');
  const rest = await screen.findByRole('button', { name: '일본 도시 8곳 모두 보기' });
  // The most travellers first
  expect(names().slice(0, 7)).toEqual([
    ...['일본7', '일본6', '일본5', '일본4', '일본3', '일본2'],
    '독일시',
  ]);
  expect(screen.queryByRole('heading', { name: '그 밖' })).not.toBeInTheDocument();
  await user.click(rest);
  expect(names()).toHaveLength(8);
  expect(screen.getByRole('heading', { name: '어디로 가세요?' })).toHaveFocus();

  await user.click(screen.getByRole('button', { name: '유럽' }));
  expect(names()).toEqual(['독일시', '독일촌', '그리스시', '벨기에시']);
  const countries = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  expect(countries).toEqual(['독일', '그리스', '벨기에']);
  await user.click(screen.getByRole('button', { name: '오세아니아' }));
  expect(names()).toEqual(['괌', '호주시']);
});

it('finds a city by another spelling that the API knows', async () => {
  const requests = mockApi({
    '/cities': API['/cities'],
    '/cities/대북/picks': () => picks([], { city: '타이베이' }),
    '/cities/서울/picks': () => picks([], { city: '서울' }),
  });
  const { user } = renderApp('/cities');
  await screen.findByRole('link', { name: /타이베이/ });
  const field = screen.getByRole('searchbox');
  await user.type(field, '대북');
  expect(await screen.findByRole('link', { name: '타이베이 대만' })).toBeVisible();
  expect(screen.queryByText(/검색 결과가 없어요/)).not.toBeInTheDocument();
  // Not one of the list
  await user.clear(field);
  await user.type(field, '서울');
  expect(await screen.findByText("'서울' 검색 결과가 없어요")).toBeVisible();
  // Nothing is asked while a name of the list fits.
  expect(requests.filter((request) => request.includes('/picks'))).toHaveLength(2);
});

it.each(['/city/아무도시', '/city/아무도시?q=탑'])(
  'says at %s that the city is not there, and lets one choose another',
  async (link) => {
    mockApi({ '/cities': API['/cities'] });
    const { user, url } = renderApp(link);
    expect(await screen.findByRole('alert')).toHaveTextContent("'아무도시' 후기는 아직 없어요");
    // No menu and no button of a city that is not there
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /도시 바꾸기/ })).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: '도시나 나라 이름 검색' }), '타이');
    await user.click(await screen.findByRole('link', { name: '타이베이 대만' }));
    expect(url()).toBe('/city/타이베이');
  },
);
