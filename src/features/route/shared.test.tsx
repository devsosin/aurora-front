import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { encodeTrip } from '../../lib/trip/link';
import type { TripPlace } from '../../lib/trip/types';
import { EMPTY_TRIP } from '../../lib/trip/types';
import { mockApi } from '../../test/api';
import {
  keepOld,
  keepTrips,
  keepVersion2,
  kept,
  picked,
  picks,
  place,
  reason,
  stop,
  undated,
} from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const [tower, park, market] = [stop(1, '탑'), stop(2, '공원'), stop(3, '시장')];
const API = {
  '/picks': (url: URL) =>
    picks(url.searchParams.get('page') === '0' ? [picked(1, '탑'), picked(2, '공원')] : []),
  '/places/3': () => place({ ...market, reasons: [reason('싸고 맛있어요.')] }),
};

function linkOf(days: TripPlace[][], notes: Record<string, string> = {}, date = '') {
  const result = encodeTrip({ days, notes, date }, true);
  return 'code' in result ? `/city/${result.city}/shared#${result.code}` : '';
}
const keep = (trip: object) => {
  keepOld({ 가상시: { ...EMPTY_TRIP, ...trip } });
};
const current = () => kept().trips.find((trip) => trip.id === kept().currentId);
const keptIds = () => current()?.days.map((day) => day.map((p) => p.id));
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const MENU = /일정, 공유나 이름 바꾸기 등$/;
/** The first thing in the menu of the trip */
const share = async (user: ReturnType<typeof renderApp>['user']) => {
  await user.click(await button(MENU));
  const [first] = within(screen.getByRole('dialog')).getAllByRole('button');
  expect(first).toHaveTextContent(/^공유$/);
  await user.click(first as HTMLElement);
};
const touch = (isTouch: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: isTouch && query.includes('coarse'),
    addEventListener: () => undefined,
  }));

beforeEach(() => {
  touch(false);
  // Only some browsers have it, jsdom does not.
  Reflect.deleteProperty(navigator, 'share');
});

it('shows the days, with a request only for places outside of the popular ones', async () => {
  const requests = mockApi(API);
  renderApp(
    linkOf([[tower, market], [park]], { 3: '<b>현금</b> https://x.example' }, '2026-12-30'),
  );
  expect(await screen.findByRole('heading', { name: '1일차12월 30일 수요일' })).toBeVisible();
  expect(screen.getByText('2일, 3곳')).toBeVisible();
  expect(screen.getByText('탑에 가는 이유')).toBeVisible();
  expect(screen.getByText('싸고 맛있어요')).toBeVisible();
  // As text: neither HTML nor a link to somewhere else.
  expect(screen.getByText('<b>현금</b> https://x.example')).toBeVisible();
  expect(screen.queryByRole('button', { name: /담기|빼기|메모/ })).not.toBeInTheDocument();
  expect(requests.filter((path) => path.includes('/places/'))).toEqual(['/v1/places/3']);
  expect(localStorage.getItem('aurora-trips-v3')).toBeNull();
});

it('takes the route over at once when there is none yet', async () => {
  mockApi(API);
  const { user, url } = renderApp(linkOf([[tower], [park]], { 2: '무료' }, '2026-12-30'));
  await user.click(await button('내 일정으로 가져오기'));
  expect(url()).toBe('/city/가상시/my-route');
  expect(screen.getByText('내 일정으로 가져왔어요')).toBeVisible();
  expect(keptIds()).toEqual([[1], [2]]);
  expect(current()).toMatchObject({ notes: { 2: '무료' }, date: '2026-12-30' });
});

it('makes another trip of it when there is one, with a way back', async () => {
  mockApi(API);
  const own = { days: [[market]], notes: { 3: '내 메모' }, date: '2027-01-01', answer: '답' };
  keep(own);
  const { user } = renderApp(linkOf([[tower, park]]));
  await user.click(await button('내 일정으로 가져오기'));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(kept().trips).toHaveLength(2);
  expect(kept().trips[0]).toMatchObject(own);
  expect(keptIds()).toEqual([[1, 2]]);
  expect(current()?.name).toBe('공유받은 가상시');
  expect(screen.getByText('새 일정으로 가져왔어요')).toBeVisible();
  await user.click(await button('되돌리기'));
  expect(kept().trips).toHaveLength(1);
  expect(current()).toMatchObject(own);
});

it('shows days without a place, and takes them over', async () => {
  mockApi(API);
  const { user } = renderApp(linkOf([[tower], [], [park]], {}, '2099-12-30'));
  expect(await screen.findByRole('heading', { name: '2일차12월 31일 목요일' })).toBeVisible();
  expect(screen.getByText('아직 장소가 없어요')).toBeVisible();
  expect(screen.getByText('3일, 2곳')).toBeVisible();
  await user.click(await button('내 일정으로 가져오기'));
  expect(keptIds()).toEqual([[1], [], [2]]);
});

it('is not mixed with what waits for a day in the open trip', async () => {
  mockApi(API);
  keepTrips({ name: '봄에', places: [undated(3, '시장')] });
  const { user } = renderApp(linkOf([[tower]]));
  expect(await screen.findByText(/지금 있는 일정은 바뀌지 않아요/)).toBeVisible();
  await user.click(await button('내 일정으로 가져오기'));
  expect(kept().trips).toMatchObject([
    { name: '봄에', days: [], places: [{ id: 3 }] },
    { days: [[{ id: 1 }]], places: [] },
  ]);
});

it('opens an old link in a browser with the data of the version before', async () => {
  mockApi(API);
  keepVersion2({ trips: [], places: [undated(3, '시장')] });
  const { user } = renderApp(linkOf([[tower], [park]]));
  await user.click(await button('내 일정으로 가져오기'));
  expect(kept().trips).toMatchObject([
    { days: [], places: [{ id: 3 }] },
    { days: [[{ id: 1 }], [{ id: 2 }]], places: [] },
  ]);
  expect(localStorage.getItem('aurora-trips-v2')).toContain('시장');
});

it('opens a trip through several cities, each place with its own', async () => {
  const requests = mockApi({
    '/옛시/picks': () => picks([picked(5, '절')]),
    '/가상시/picks': API['/picks'],
    '/places/6': () =>
      place({ ...stop(6, '숲'), inCity: { city: '옛시', authorCount: 3, companions: [] } }),
  });
  const temple = stop(5, '절', { city: '옛시' });
  const forest = stop(6, '숲'); // Merged into a place of the other city since
  const { user } = renderApp(linkOf([[tower, temple, park], [forest]]));
  expect(await screen.findByRole('heading', { name: '공유받은 가상시, 옛시 일정' })).toBeVisible();
  expect(await screen.findByRole('heading', { name: '1일차가상시, 옛시' })).toBeVisible();
  expect(requests.filter((path) => path.includes('/places/'))).toEqual(['/v1/places/6']);
  await user.click(await button('내 일정으로 가져오기'));
  expect(current()?.days.map((day) => day.map((p) => p.city))).toEqual([
    ['가상시', '옛시', '가상시'],
    ['옛시'],
  ]);
});

it('leads to a route that is already there', async () => {
  mockApi(API);
  keep({ days: [[tower, park]] });
  const { user, url } = renderApp(linkOf([[tower, park]]));
  await user.click(await button('내 일정에서 보기'));
  expect(url()).toBe('/city/가상시/my-route');
});

it('goes on with merged and removed places', async () => {
  mockApi({ ...API, '/places/7': () => place({ ...tower }) });
  const { user } = renderApp(
    linkOf([[tower, stop(9, '없어진 곳')], [stop(7, '옛 이름'), park], [stop(8, '없어진 곳')]], {
      1: '첫 메모',
      7: '둘째 메모',
    }),
  );
  expect(await screen.findByText('오로라에서 없어진 장소 2곳은 뺐어요.')).toBeVisible();
  expect(screen.getByText('2일, 2곳')).toBeVisible();
  await user.click(await button('내 일정으로 가져오기'));
  expect(keptIds()).toEqual([[1], [2]]);
  expect(current()?.notes).toEqual({ 1: '첫 메모\n둘째 메모' });
});

it('says which places did not load, and tries only those again', async () => {
  let isLimited = true;
  const requests = mockApi({
    ...API,
    '/places/3': () => (isLimited ? new Response(null, { status: 429 }) : place(market)),
  });
  const { user } = renderApp(linkOf([[tower, market]]));
  expect(await screen.findByRole('heading', { name: '1곳을 불러오지 못했어요' })).toBeVisible();
  expect(await button('1곳 빼고 내 일정으로 가져오기')).toBeVisible();
  isLimited = false;
  requests.length = 0;
  await user.click(await button('다시 시도'));
  expect(await screen.findByText('1일, 2곳')).toBeVisible();
  expect(requests).toEqual(['/v1/places/3']);
});

it('explains a link that it cannot read, without a request for places', async () => {
  const requests = mockApi(API);
  renderApp(linkOf([[tower, park]]).slice(0, -2));
  expect(await screen.findByRole('heading', { name: '일정을 열 수 없는 링크예요' })).toBeVisible();
  expect(requests).toEqual(['/v1/cities']);
});

it('explains a link of a later version', async () => {
  mockApi(API);
  renderApp('/city/가상시/shared#4.abc');
  expect(await screen.findByRole('heading', { name: '새 버전에서 만든 링크예요' })).toBeVisible();
});

it('copies a link that opens the same route', async () => {
  mockApi(API);
  keep({ days: [[tower], [park]] });
  const { user } = renderApp('/city/가상시/my-route');
  await share(user);
  expect(await screen.findByText('링크를 복사했어요')).toBeVisible();
  const url = await navigator.clipboard.readText();
  expect(url).toMatch(/^http:\/\/localhost:3000\/city\/%EA[%0-9A-F]+\/shared#1\.0\.1_2\.0\.\w+$/);
});

it('sends notes only when they are ticked', async () => {
  mockApi(API);
  keep({ days: [[tower]], notes: { 1: '비밀' } });
  const { user } = renderApp('/city/가상시/my-route');
  const copied = async (ticks: boolean) => {
    await share(user);
    const choice = screen.getByRole('checkbox', { name: '메모 1개도 함께 보내기' });
    expect(choice).not.toBeChecked();
    expect(choice).toHaveAccessibleDescription(/링크가 있는 사람은 누구나 읽을 수 있어요/);
    if (ticks) await user.click(choice);
    await user.click(await button('공유하기'));
    return (await navigator.clipboard.readText()).split('#')[1]?.split('.')[3];
  };
  expect(await copied(true)).not.toBe('0');
  expect(await copied(false)).toBe('0');
});

it('does not offer notes that are too long for a link', async () => {
  mockApi(API);
  keep({ days: [[tower]], notes: { 1: '가'.repeat(2000) } });
  const { user } = renderApp('/city/가상시/my-route');
  await share(user);
  expect(screen.getByRole('checkbox')).toBeDisabled();
  expect(screen.getByText(/메모가 길어서/)).toBeVisible();
});

it('opens the share sheet of a phone, and is quiet when it is closed', async () => {
  mockApi(API);
  touch(true);
  const sheet = vi.fn(() => Promise.reject(new DOMException('', 'AbortError')));
  Object.assign(navigator, { share: sheet });
  keep({ days: [[tower]] });
  const { user } = renderApp('/city/가상시/my-route');
  const copy = vi.spyOn(navigator.clipboard, 'writeText');
  await share(user);
  expect(sheet).toHaveBeenCalledWith({
    title: '가상시 여행 일정',
    url: expect.stringContaining('/shared#1.0.1.0.') as string,
  });
  expect(copy).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('shows the link when the browser does not copy', async () => {
  mockApi(API);
  keep({ days: [[tower]] });
  const { user } = renderApp('/city/가상시/my-route');
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('blocked'));
  await share(user);
  await waitFor(() => {
    expect(screen.getByRole('textbox', { name: '공유 링크' })).toHaveDisplayValue(/shared#1/);
  });
});

it('shows the written lines of the places', async () => {
  mockApi({
    '/picks': () => picks([picked(1, '탑', { line: '강 건너 야경 보기 좋음' })]),
    '/places/3': () => place({ ...market, line: '간식을 맛보기 좋음' }),
  });
  renderApp(linkOf([[tower, market]]));
  expect(await screen.findByText('강 건너 야경 보기 좋음')).toBeVisible();
  expect(screen.getByText('간식을 맛보기 좋음')).toBeVisible();
  expect(screen.queryByText('탑에 가는 이유')).not.toBeInTheDocument();
});
