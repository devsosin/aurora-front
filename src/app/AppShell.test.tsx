import { screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { mockApi } from '../test/api';
import { city, picked, picks } from '../test/fixtures';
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
    expect(document.title).toBe('오로라 - 당신의 여행 나침반');
  });
  expect(url()).toBe('/city/타이베이');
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
  // The gap that shows the map is all that has a height here.
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300);
  const { user } = renderApp('/city/가상시');
  await user.click(await screen.findByRole('button', { name: '지도 가리고 넓게 보기' }));
  screen.getByRole('main').dispatchEvent(new Event('scroll'));
  expect(await screen.findByRole('button', { name: '지도 다시 보기' })).toHaveFocus();
  const map = screen.getByRole('main').nextElementSibling;
  expect(map).toHaveAttribute('inert');
  await user.click(screen.getByRole('button', { name: '지도 다시 보기' }));
  screen.getByRole('main').dispatchEvent(new Event('scroll'));
  expect(await screen.findByRole('button', { name: '지도 가리고 넓게 보기' })).toBeVisible();
  expect(map).not.toHaveAttribute('inert');
});
