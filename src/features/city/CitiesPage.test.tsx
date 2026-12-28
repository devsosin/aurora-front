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
  await user.click(await screen.findByRole('link', { name: '다른시 스페인, 장소 30곳' }));
  await waitFor(() => {
    expect(url()).toBe('/city/다른시?theme=night&view=parents');
  });
});

it('starts with the region of the open city, and marks it', async () => {
  mockApi(API);
  keepOld({ 가상시: { days: [[pin(1, '탑')]] } });
  const { user } = renderApp('/cities');
  const open = await screen.findByRole('link', { name: '가상시 일본, 내 일정에 1곳' });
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
  mockApi(API);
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
  expect(screen.getByRole('heading', { name: "'런던' 검색 결과가 없어요" })).toBeVisible();
  await user.click(screen.getByRole('button', { name: '일본' }));
  expect(field).toHaveValue('');
  expect(names()).toEqual(['가상시']);
});
