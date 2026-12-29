import { cleanup, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { mockApi } from '../../test/api';
import {
  city,
  fact,
  keepOld,
  keepVersion2,
  kept,
  picked,
  picks,
  pin,
  place,
  stop,
} from '../../test/fixtures';
import { EMPTY_TRIP } from '../../lib/trip/types';
import { renderApp } from '../../test/renderApp';

const API = {
  '/cities': () => [city('가상시', '일본', ['top'])],
  '/picks': () => picks([picked(1, '탑'), picked(2, '공원'), picked(3, '시장')]),
  '/places/9001': () => place(),
};
const press = (name: string | RegExp) => screen.findByRole('button', { name });
const card = () => within(screen.getByRole('complementary', { name: '내 일정' }));
const names = () =>
  within(screen.queryByRole('complementary') ?? screen.getByRole('main'))
    .getAllByRole('link')
    .filter((link) => link.getAttribute('href')?.includes('/place/'))
    .map((link) => link.querySelector('b')?.textContent ?? link.textContent);
type User = ReturnType<typeof renderApp>['user'];
const openCard = async (user: User) => {
  await user.click(await press(/^내 일정 .*곳$/));
};
const choose = async (user: User, button: string | RegExp, option: string | RegExp) => {
  await user.click(await press(button));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: option }));
};

it('keeps a place first, and gives it a day with the next press', async () => {
  mockApi(API);
  const { user } = renderApp('/city/가상시');
  await user.click(await press('탑 일정에 담기'));
  expect(kept().places).toMatchObject([{ id: 1, city: '가상시', reason: '탑에 가는 이유.' }]);
  expect(kept().trips).toEqual([]);
  expect(await press('내 일정 1곳')).toHaveAttribute('aria-expanded', 'false');

  await user.click(await press('탑, 담았어요. 날짜 정하기'));
  const dialog = within(screen.getByRole('dialog', { name: '탑' }));
  expect(dialog.getAllByRole('button').map((button) => button.textContent.trim())).toEqual([
    '날짜 미정',
    '1일차 만들기',
    '일정에서 빼기',
    '',
  ]);
  await user.click(dialog.getByRole('button', { name: '1일차 만들기' }));
  expect(screen.getByText('1일차에 담았어요')).toBeVisible();
  expect(kept().places).toEqual([]);
  expect(await press('탑, 1일차에 담았어요. 날짜 바꾸기')).toHaveTextContent('1일차');
  expect(await press('내 일정 1일, 1곳')).toBeVisible();
  expect(screen.getByRole('link', { name: '내 일정 1' })).toBeVisible();

  await choose(user, /^탑, 1일차/, '일정에서 빼기');
  expect(await press('탑 일정에 담기')).toBeVisible();
  expect(screen.queryByRole('button', { name: /^내 일정/ })).not.toBeInTheDocument();
  await user.click(await press('되돌리기'));
  expect(await press('내 일정 1일, 1곳')).toBeVisible();
});

it('opens the card with a press only, and stays as it was left', async () => {
  const requests = mockApi(API);
  keepOld({ 가상시: { days: [[pin(1, '탑')]] } });
  const { user } = renderApp('/city/가상시');
  await openCard(user);
  expect(await press('내 일정 접기')).toHaveFocus();
  expect(await press('내 일정 접기')).toHaveAttribute('aria-expanded', 'true');
  expect(names()).toEqual(['탑']);
  const lists = () => requests.filter((path) => path.includes('/picks')).length;
  const before = lists();

  await user.click(screen.getByRole('link', { name: '여행 코스' }));
  expect(card().getByRole('heading', { name: '내 일정' })).toBeVisible();
  await user.click(screen.getByRole('link', { name: '장소' }));
  await user.click(await press('내 일정 접기'));
  expect(await press('내 일정 1일, 1곳')).toHaveFocus();
  await user.keyboard('{Enter}');
  // A choice in the card has its own way out.
  await user.click(await press('탑, 날짜 바꾸기나 빼기'));
  const close = within(screen.getByRole('dialog')).getByRole('button', { name: '닫기' });
  close.focus();
  await user.keyboard('{Escape}');
  await user.click(close);
  expect(screen.getByRole('complementary')).toBeVisible();
  (await press('내 일정 접기')).focus();
  await user.keyboard('{Escape}');
  expect(await press('내 일정 1일, 1곳')).toHaveFocus();
  expect(lists()).toBe(before);
});

it('has nothing on the map while nothing is kept, and nothing twice on the page of the trip', async () => {
  mockApi(API);
  const { user } = renderApp('/city/가상시');
  expect(await press('탑 일정에 담기')).toBeVisible();
  expect(screen.queryByRole('button', { name: /^내 일정/ })).not.toBeInTheDocument();
  await user.click(await press('탑 일정에 담기'));
  await user.click(screen.getByRole('link', { name: '내 일정 1' }));
  expect(await screen.findByRole('heading', { name: '날짜 미정 1' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /^내 일정/ })).not.toBeInTheDocument();
});

it('goes back to no day with its note, and to a day again', async () => {
  mockApi(API);
  keepOld({ 가상시: { days: [[pin(1, '탑')], [pin(2, '공원')]], notes: { 1: '9시부터' } } });
  const { user } = renderApp('/city/가상시/my-route');
  await choose(user, '탑, 날짜 바꾸기나 빼기', '날짜 미정');
  expect(screen.getByText("'날짜 미정'으로 옮겼어요")).toBeVisible();
  expect(kept().places).toMatchObject([{ id: 1, note: '9시부터' }]);
  expect(kept().trips[0]).toMatchObject({ days: [[{ id: 2 }]], notes: {} });
  expect(screen.getByText('9시부터')).toBeVisible();
  expect(await press('탑, 날짜 정하기')).toHaveFocus();

  await user.click(await press('탑 메모 수정'));
  await user.type(screen.getByRole('textbox', { name: '탑 메모' }), ', 예약함');
  await user.click(await press('저장'));
  await choose(user, '탑, 날짜 정하기', /^1일차/);
  expect(await press('탑, 날짜 바꾸기나 빼기')).toHaveFocus();
  expect(kept().places).toEqual([]);
  expect(kept().trips[0]).toMatchObject({
    days: [[{ id: 2 }, { id: 1 }]],
    notes: { 1: '9시부터, 예약함' },
  });
});

const undated = (id: number, name: string, city = '가상시') => ({
  ...pin(id, name),
  city,
  authorCount: 1,
  reason: null,
});

it('folds the places of other cities, and the many of this one', async () => {
  mockApi(API);
  const places = [11, 12, 13, 14, 15].map((id) => undated(id, `곳${id}`));
  keepVersion2({ places: [...places, undated(20, '미술관', '먼시')] });
  const { user } = renderApp('/city/가상시/my-route');
  expect(await screen.findByRole('heading', { name: '날짜 미정 6' })).toBeVisible();
  expect(names()).toHaveLength(5);
  await user.click(await press('다른 도시 1곳'));
  expect(names()).toContain('미술관');
  await choose(user, '곳11, 날짜 정하기', '1일차 만들기');
  await user.click(await press('1곳 더 보기').catch(() => press('다른 도시 1곳')));
});

it('marks what has closed since, and lets it only go', async () => {
  const requests = mockApi({
    ...API,
    '/places/11': () => place({ id: 11, name: '야시장', facts: [fact({ kind: 'closed' })] }),
    '/places/12': () => place({ id: 12, name: '박물관', facts: [fact({ endsOn: '2099-01-05' })] }),
  });
  keepVersion2({
    trips: [{ ...EMPTY_TRIP, id: 'x', days: [[stop(12, '박물관')]] }],
    currentId: 'x',
    places: [undated(11, '야시장'), undated(20, '미술관', '먼시')],
  });
  const { user } = renderApp('/city/가상시/routes');
  await press(/^내 일정/);
  expect(requests.filter((path) => path.includes('/places/'))).toEqual([]);
  await openCard(user);
  expect(await card().findByText('폐업했어요')).toBeVisible();
  expect(await card().findByText('2099년 1월 5일까지 쉬어요')).toBeVisible();
  // Not for what is folded
  expect(requests.filter((path) => path.includes('/places/')).sort()).toEqual([
    '/v1/places/11',
    '/v1/places/12',
  ]);
  await user.click(await press('야시장, 빼기'));
  expect(kept().places).toMatchObject([{ id: 20 }]);
});

it('leads the old address of what was saved to the trip', async () => {
  mockApi(API);
  const { url } = renderApp('/city/가상시/saved?theme=food');
  expect(await screen.findByRole('heading', { name: '내 일정' })).toBeVisible();
  expect(url()).toBe('/city/가상시/my-route?theme=food');
});

it('tells once where the saved things are, and only whoever had some', async () => {
  mockApi(API);
  renderApp('/city/가상시');
  await press('탑 일정에 담기');
  expect(screen.queryByText(/이제 '내 일정'에/)).not.toBeInTheDocument();
  cleanup();
  localStorage.clear();
  keepVersion2({ places: [undated(11, '야시장')] });
  const { user } = renderApp('/city/가상시');
  expect(await screen.findByText(/이제 '내 일정'에 있어요/)).toBeVisible();
  await user.click(await press('확인'));
  cleanup();
  renderApp('/city/가상시');
  await press('탑 일정에 담기');
  expect(screen.queryByText(/이제 '내 일정'에/)).not.toBeInTheDocument();
});

it('says it no longer once the trip was opened', async () => {
  mockApi(API);
  keepVersion2({ places: [undated(11, '야시장')] });
  const { user } = renderApp('/city/가상시');
  expect(await screen.findByText(/이제 '내 일정'에 있어요/)).toBeVisible();
  await openCard(user);
  expect(screen.queryByText(/이제 '내 일정'에/)).not.toBeInTheDocument();
});

it('moves places across days with the arrow keys, and stays on the place', async () => {
  mockApi(API);
  keepOld({ 가상시: { days: [[pin(1, '탑'), pin(2, '공원'), pin(3, '시장')]] } });
  const { user } = renderApp('/city/가상시');
  await openCard(user);
  await user.click(await press('탑에서 다음 장소까지 100m, 여기서 날짜 나누기'));
  expect(card().getByText('2일, 3곳')).toBeVisible();

  const order = () => screen.getByRole('slider', { name: '공원 순서' });
  expect(order()).toHaveAttribute('aria-valuetext', '2일차 1번');
  order().focus();
  await user.keyboard('{ArrowDown}');
  expect(names()).toEqual(['탑', '시장', '공원']);
  expect(screen.getByText('2일차 2번으로 옮겼어요')).toBeVisible();
  expect(order()).toHaveFocus();
  await user.keyboard('{ArrowUp}{ArrowUp}');
  expect(order()).toHaveAttribute('aria-valuetext', '1일차 2번');
  expect(order()).toHaveFocus();
  // Each message takes back its own step.
  await user.click(await press('되돌리기'));
  expect(order()).toHaveAttribute('aria-valuetext', '2일차 1번');

  screen.getByRole('slider', { name: '탑 순서' }).focus();
  await user.keyboard('{ArrowUp}{ArrowDown}');
  expect(names()).toEqual(['탑', '공원', '시장']);
  expect(screen.getByText('1일차 1번으로 옮겼어요. 장소가 없는 날은 뺐어요.')).toBeVisible();
});

it('splits and joins days with keys, and stays where the line was', async () => {
  mockApi(API);
  keepOld({ 가상시: { days: [[pin(1, '탑'), pin(2, '공원')]] } });
  const { user } = renderApp('/city/가상시');
  await openCard(user);
  (await press('탑에서 다음 장소까지 100m, 여기서 날짜 나누기')).focus();
  await user.keyboard('{Enter}');
  expect(screen.getByText('날짜를 나눴어요')).toBeVisible();
  expect(await press('1일차를 다음 날과 합치기')).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(screen.getByText('다음 날과 합쳤어요')).toBeVisible();
  expect(await press('탑에서 다음 장소까지 100m, 여기서 날짜 나누기')).toHaveFocus();
});

it('shows a finger what the line does before it does it', async () => {
  mockApi(API);
  keepOld({ 가상시: { days: [[pin(1, '탑'), pin(2, '공원'), pin(3, '시장')]] } });
  const { user } = renderApp('/city/가상시');
  await openCard(user);
  const tap = async (name: string) => {
    await user.pointer({ keys: '[TouchA]', target: await press(name) });
  };
  const [first, second] = [
    '탑에서 다음 장소까지 100m, 여기서 날짜 나누기',
    '공원에서 다음 장소까지 100m, 여기서 날짜 나누기',
  ] as const;
  await tap(first);
  expect(screen.getByText('한 번 더 누르면 날짜를 나눠요')).toBeInTheDocument();
  // Another line is another question.
  await tap(second);
  expect(card().getByText('1일, 3곳')).toBeVisible();
  await tap(second);
  expect(card().getByText('2일, 3곳')).toBeVisible();
  await tap('1일차를 다음 날과 합치기');
  await user.pointer({ keys: '[TouchA]', target: screen.getByRole('main') });
  await tap('1일차를 다음 날과 합치기');
  expect(card().getByText('2일, 3곳')).toBeVisible();
});

it('has one button below the days, and leads on from none', async () => {
  mockApi(API);
  keepOld({ 가상시: { days: [[pin(1, '탑')]] } });
  const { user } = renderApp('/city/가상시/my-route');
  const main = within(await screen.findByRole('main'));
  expect(await main.findByRole('link', { name: 'AI로 일정 & 코스 점검하기' })).toBeVisible();
  expect(main.queryByRole('link', { name: '여행 코스 보기' })).not.toBeInTheDocument();
  await choose(user, '탑, 날짜 바꾸기나 빼기', '일정에서 빼기');
  expect(main.getByRole('link', { name: '여행 코스 보기' })).toBeVisible();
});

it('keeps the trip, also after a reload', async () => {
  mockApi(API);
  const { user } = renderApp('/city/가상시/place/9001');
  await user.click(await press('일정에 담기'));
  window.dispatchEvent(new StorageEvent('storage')); // Reads the storage again.
  expect(await press('바람 언덕, 담았어요. 날짜 정하기')).toHaveTextContent(
    '담았어요 · 날짜 정하기',
  );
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
  expect(await press('내 일정 1곳')).toBeVisible();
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
  await openCard(user);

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
  await choose(user, '숲, 담았어요. 날짜 정하기', '1일차 오사카 1곳');
  expect(screen.getByText('1일차에 담았어요')).toBeVisible();
  await openCard(user);
  expect(card().getByRole('heading', { name: /^1일차오사카, 교토직선거리/ })).toBeVisible();
  const hrefOf = (name: RegExp) =>
    decodeURI(card().getByRole('link', { name }).getAttribute('href') ?? '');
  expect(hrefOf(/^성/)).toBe('/city/오사카/place/10');
  expect(hrefOf(/^숲/)).toBe('/city/교토/place/12?theme=food');

  screen.getByRole('slider', { name: '숲 순서' }).focus();
  await user.keyboard('{ArrowUp}');
  expect(card().getByRole('heading', { name: /^1일차교토, 오사카/ })).toBeVisible();
});

it('can start another trip with a place far away', async () => {
  mockApi({ '/picks': () => picks([picked(21, '철탑', { lat: 48.858, lng: 2.294 })]) });
  keepOld({ 오사카: { days: [[castle]] } });
  const { user } = renderApp('/city/파리');
  await user.click(await press('철탑 일정에 담기'));
  expect(tripNames()).toEqual([['성']]);
  await user.click(await press('철탑, 담았어요. 날짜 정하기'));
  expect(screen.getByText('지금 일정(오사카)에서 먼 곳이에요.')).toBeVisible();
  await user.click(await press('새 일정에 담기'));
  expect(screen.getByText("'파리' 일정 1일차에 담았어요")).toBeVisible();
  expect(tripNames()).toEqual([['성'], ['철탑']]);

  await user.click(await press('되돌리기'));
  await choose(user, '철탑, 담았어요. 날짜 정하기', /^1일차/);
  expect(tripNames()).toEqual([['성', '철탑']]);
});

it('offers the trip that goes there', async () => {
  mockApi({ '/picks': () => picks([picked(21, '철탑', { lat: 48.858, lng: 2.294 })]) });
  keepOld({ 파리: { days: [[louvre]] }, 오사카: { days: [[castle]] } });
  const { user } = renderApp('/city/파리');
  await user.click(await press('철탑 일정에 담기'));
  await choose(user, '철탑, 담았어요. 날짜 정하기', "'파리' 일정에 담기");
  expect(tripNames()).toEqual([['미술관', '철탑'], ['성']]);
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
