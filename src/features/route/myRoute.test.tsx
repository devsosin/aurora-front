import { screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { mockApi } from '../../test/api';
import { city, picked, picks, pin, place } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const API = {
  '/cities': () => [city('가상시', '일본', ['top'])],
  '/picks': () => picks([picked(1, '탑'), picked(2, '공원'), picked(3, '시장')]),
  '/places/9001': () => place(),
};
const press = (name: string) => screen.findByRole('button', { name });
/** The card is always in the page: only CSS hides it. */
const card = () => within(screen.getByRole('complementary', { name: '내 일정' }));
const names = () =>
  card()
    .getAllByRole('link')
    .map((link) => link.textContent)
    .slice(0, -1);

it('adds from the list, and removes with a way back', async () => {
  mockApi(API);
  const { user } = renderApp('/city/가상시');
  await user.click(await press('탑 일정에 담기'));
  expect(screen.getByText('1일차에 담았어요')).toBeVisible();
  await user.click(await press('공원 일정에 담기'));
  expect(names()).toEqual(['탑', '공원']);
  expect(card().getByText('1일, 2곳')).toBeVisible();
  expect(screen.getByRole('link', { name: '내 일정 2' })).toBeVisible();

  await user.click(await press('탑 빼기'));
  expect(names()).toEqual(['공원']);
  await user.click(await press('되돌리기'));
  expect(names()).toEqual(['탑', '공원']);
});

it('moves places across days and keeps the focus on the button', async () => {
  mockApi(API);
  const { user } = renderApp('/city/가상시');
  for (const name of ['탑', '공원', '시장']) await user.click(await press(`${name} 일정에 담기`));
  await user.click(await press('탑 다음부터 다음 날로 나누기'));
  expect(card().getByText('2일, 3곳')).toBeVisible();

  await user.click(await press('공원 앞으로'));
  expect(card().getByRole('heading', { name: '2일차한 곳' })).toBeVisible();
  await waitFor(() => {
    expect(screen.getByRole('button', { name: '공원 앞으로' })).toHaveFocus();
  });
  // An older undo would take back more than the move.
  expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument();

  await user.click(await press('1일차를 다음 날과 합치기'));
  expect(names()).toEqual(['탑', '공원', '시장']);
  expect(card().getByText('1일, 3곳')).toBeVisible();
});

it('has the route of each city, also after a reload', async () => {
  mockApi(API);
  const { user } = renderApp('/city/가상시/place/9001');
  await user.click(await press('일정에 담기'));
  expect(await press('일정에 담았어요')).toHaveAttribute('aria-pressed', 'true');
  window.dispatchEvent(new StorageEvent('storage')); // Reads the storage again.
  expect(names()).toEqual(['바람 언덕']);
  expect(screen.getByRole('link', { name: '내 일정 1' })).toBeVisible();
});

it('says so when the browser keeps nothing', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full');
  });
  mockApi(API);
  const { user } = renderApp('/city/가상시');
  await user.click(await press('탑 일정에 담기'));
  expect(screen.getByText(/이 브라우저에 저장하지 못했어요/)).toBeVisible();
  expect(names()).toEqual(['탑']);
});

it('leads on from an empty route', async () => {
  mockApi(API);
  renderApp('/city/가상시/my-route');
  expect(await screen.findByRole('heading', { name: '내 일정' })).toBeVisible();
  expect(screen.getByRole('link', { name: '장소 고르기' })).toHaveAttribute(
    'href',
    encodeURI('/city/가상시'),
  );
});

it('lets the user edit and delete a note, with a way back', async () => {
  const days = [[pin(1, '탑'), pin(2, '공원')]];
  const trips = { 가상시: { days, notes: { 1: '9시부터', 2: '무료' } } };
  localStorage.setItem('aurora-trips', JSON.stringify({ version: 1, trips }));
  window.dispatchEvent(new StorageEvent('storage'));
  mockApi(API);
  const { user } = renderApp('/city/가상시');

  await user.click(await press('탑 메모 수정'));
  const input = screen.getByRole('textbox', { name: '탑 메모' });
  expect(input).toHaveFocus();
  await user.type(input, ', 예약함');
  await user.click(await press('저장'));
  expect(screen.getByText('9시부터, 예약함')).toBeVisible();
  expect(await press('탑 메모 수정')).toHaveFocus();

  await user.click(await press('탑 메모 수정'));
  await user.keyboard('버릴 글{Escape}');
  expect(screen.getByText('9시부터, 예약함')).toBeVisible();

  await user.click(await press('탑 메모 삭제'));
  expect(screen.queryByText('9시부터, 예약함')).not.toBeInTheDocument();
  expect(screen.getByText('무료')).toBeVisible();
  await user.click(await press('되돌리기'));
  expect(screen.getByText('9시부터, 예약함')).toBeVisible();
});
