import { screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { mockApi } from '../../test/api';
import { city, keepOld, kept, picked, picks, pin, place } from '../../test/fixtures';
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
  expect(card().getByRole('heading', { name: '2일차 한 곳' })).toBeVisible();
  await waitFor(() => {
    expect(screen.getByRole('button', { name: '공원 앞으로' })).toHaveFocus();
  });
  // An older undo would take back more than the move.
  expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument();

  await user.click(await press('1일차를 다음 날과 합치기'));
  expect(names()).toEqual(['탑', '공원', '시장']);
  expect(card().getByText('1일, 3곳')).toBeVisible();
});

it('keeps the trip, also after a reload', async () => {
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
  keepOld({ 가상시: { days, notes: { 1: '9시부터', 2: '무료' } } });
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

const castle = pin(10, '성', { lat: 34.687, lng: 135.526 });
const temple = pin(11, '절', { lat: 34.995, lng: 135.785 });
const louvre = pin(20, '미술관', { lat: 48.861, lng: 2.336 });
const tripNames = () => kept().trips.map((trip) => trip.days.flat().map((p) => p.name));

it('has places of several cities in one day, each leading to the page of its city', async () => {
  mockApi({ '/picks': () => picks([picked(12, '숲', { lat: 34.99, lng: 135.77 })]) });
  keepOld({ 오사카: { days: [[castle]] } });
  const { user } = renderApp('/city/교토?theme=food');
  await user.click(await press('숲 일정에 담기'));
  expect(screen.getByText('1일차에 담았어요')).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(card().getByRole('heading', { name: /^1일차오사카, 교토직선거리/ })).toBeVisible();
  const hrefOf = (name: RegExp) =>
    decodeURI(card().getByRole('link', { name }).getAttribute('href') ?? '');
  expect(hrefOf(/^성/)).toBe('/city/오사카/place/10');
  expect(hrefOf(/^숲/)).toBe('/city/교토/place/12?theme=food');

  await user.click(await press('숲 앞으로'));
  expect(card().getByRole('heading', { name: /^1일차교토, 오사카/ })).toBeVisible();
});

it('asks once about a place far away, and can start another trip with it', async () => {
  mockApi({ '/picks': () => picks([picked(21, '철탑', { lat: 48.858, lng: 2.294 })]) });
  keepOld({ 오사카: { days: [[castle]] } });
  const { user } = renderApp('/city/파리');
  await user.click(await press('철탑 일정에 담기'));
  expect(screen.getByText('지금 일정(오사카)에서 먼 곳이에요.')).toBeVisible();
  expect(tripNames()).toEqual([['성']]);
  await user.click(await press('새 일정에 담기'));
  expect(screen.getByText("'파리' 일정 1일차에 담았어요")).toBeVisible();
  expect(tripNames()).toEqual([['성'], ['철탑']]);
  expect(screen.getByRole('link', { name: '내 일정 1' })).toBeVisible();

  await user.click(await press('되돌리기'));
  await user.click(await press('철탑 일정에 담기'));
  await user.click(await press('지금 일정에 담기'));
  expect(tripNames()).toEqual([['성', '철탑']]);
});

it('offers the trip that goes there', async () => {
  mockApi({ '/picks': () => picks([picked(21, '철탑', { lat: 48.858, lng: 2.294 })]) });
  keepOld({ 파리: { days: [[louvre]] }, 오사카: { days: [[castle]] } });
  const { user } = renderApp('/city/파리');
  await user.click(await press('철탑 일정에 담기'));
  await user.click(await press("'파리' 일정에 담기"));
  expect(tripNames()).toEqual([['미술관', '철탑'], ['성']]);
  expect(names()).toEqual(['미술관', '철탑']);
});

it('leads an old bookmark to the trip of its city', async () => {
  mockApi(API);
  keepOld({ 파리: { days: [[louvre]] }, 오사카: { days: [[castle]] } });
  const { user, url } = renderApp('/city/파리/my-route');
  expect(await screen.findByRole('link', { name: '성' })).toBeVisible();
  await user.click(await press('파리 일정 보기'));
  expect(screen.getByRole('link', { name: '미술관' })).toBeVisible();
  expect(screen.queryByText(/일정이 따로 있어요/)).not.toBeInTheDocument();
  expect(url()).toBe('/city/파리/my-route');
});

it('switches, names and deletes trips, and starts a new one', async () => {
  mockApi(API);
  keepOld({ 파리: { days: [[louvre]] }, 오사카: { days: [[castle, temple]] } });
  const { user, url } = renderApp('/city/오사카/my-route');
  await user.click(await press('오사카, 교토'));
  await user.click(await press('파리 1일, 1곳'));
  expect(url()).toBe('/city/파리/my-route');
  expect(screen.getByRole('link', { name: '미술관' })).toBeVisible();

  await user.click(await press('파리'));
  await user.click(await press('파리 일정 이름 바꾸기'));
  await user.type(screen.getByRole('textbox', { name: '일정 이름' }), '신혼여행{Enter}');
  expect(await press('신혼여행 1일, 1곳')).toBeVisible();
  await user.click(await press('신혼여행 일정 삭제'));
  expect(tripNames()).toEqual([['성', '절']]);
  await user.click(await press('되돌리기'));
  expect(await press('신혼여행')).toBeVisible();

  await user.click(await press('신혼여행'));
  await user.click(await press('새 일정 만들기'));
  expect(await press('새 일정')).toBeVisible();
  expect(screen.getByRole('link', { name: '장소 고르기' })).toBeVisible();
  expect(tripNames()).toEqual([['미술관'], ['성', '절']]);
});

it('hardly shows someone with one trip that there can be more', async () => {
  mockApi(API);
  keepOld({ 오사카: { days: [[castle]] } });
  const { user } = renderApp('/city/오사카/my-route');
  expect(await screen.findByRole('heading', { name: '1일차한 곳' })).toBeVisible();
  // The header alone says where one is.
  expect(within(screen.getByRole('main')).queryByText('오사카')).not.toBeInTheDocument();
  await user.click(await press('일정 목록 보기'));
  await user.click(await press('새 일정 만들기'));
  expect(screen.getByRole('link', { name: '장소 고르기' })).toBeVisible();
});
