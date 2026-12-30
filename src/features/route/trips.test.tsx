import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Trip } from '../../lib/trip/types';
import { mockApi } from '../../test/api';
import {
  city,
  cityRoute,
  keepTrips,
  keepVersion2,
  kept,
  keptTrip,
  picked,
  picks,
  pin,
  place,
  stop,
  undated,
} from '../../test/fixtures';
import { chooseDates, pressDay, setToday } from '../../test/dates';
import { renderApp } from '../../test/renderApp';

const OLD = '2020-01-01';
const osaka: Partial<Trip> = {
  days: [[stop(1, '성', { city: '오사카' }), stop(2, '시장', { city: '오사카' })]],
  notes: { 1: '9시부터' },
  opened: 3,
};
const paris: Partial<Trip> = {
  days: [[stop(3, '미술관', { city: '파리' })], [stop(4, '철탑', { city: '파리' })]],
  places: [undated(5, '언덕', { city: '파리' })],
  date: '2099-04-03',
  opened: 2,
};
const over: Partial<Trip> = { name: '여름휴가', date: OLD, days: [[]], opened: 1 };

const aquarium = picked(6, '수족관');
const street = picked(7, '거리', { lat: 48, lng: 2 });

beforeEach(() => {
  mockApi({
    '/cities': () => [city('오사카', '일본', ['top']), city('파리', '프랑스', ['top'])],
    '/오사카/picks': () => picks([aquarium], { city: '오사카' }),
    '/파리/picks': () => picks([street], { city: '파리' }),
    '/map/picks': ({ searchParams }: URL) =>
      Number(searchParams.get('north')) > 40
        ? picks([{ ...street, city: '파리' }], { center: { name: '파리', city: '파리' } })
        : picks([{ ...aquarium, city: '오사카' }], { center: { name: '오사카', city: '오사카' } }),
    '/routes': () => ({ routes: [cityRoute(9, [pin(2, '시장'), pin(8, '강')])], hasMore: false }),
    '/places/3': () => place({ id: 3, name: '미술관' }),
  });
});

type User = ReturnType<typeof renderApp>['user'];
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
/** Presses one after the other, the later ones in what the one before has opened */
const press = async (user: User, ...names: (string | RegExp)[]) => {
  for (const [i, name] of names.entries()) {
    const where = i > 0 ? within(await screen.findByRole('dialog')) : screen;
    await user.click(await where.findByRole('button', { name }));
  }
};
const pick = async (user: User, name: string | RegExp) => {
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));
};
/** What each trip has: its days, then what waits */
const contents = () =>
  kept().trips.map(({ days, places }) => [
    days.map((day) => day.map(({ id }) => id)),
    places.map(({ id }) => id),
  ]);
const rows = () =>
  within(screen.getByRole('main'))
    .getAllByRole('listitem')
    .map((row) => row.querySelector('b')?.textContent);

describe('the way to the list and back', () => {
  it('is a step of its own that leads back to the trip', async () => {
    keepTrips(osaka, paris);
    const { user, url, back, steps } = renderApp('/city/오사카');
    await user.click(await screen.findByRole('link', { name: '내 일정 2' }));
    expect(await heading('오사카')).toBeVisible();
    // The name is no button.
    expect(screen.queryByRole('button', { name: '오사카' })).not.toBeInTheDocument();
    expect(steps()).toEqual([2, 2]);

    await press(user, '일정 목록');
    expect(await heading('일정 목록')).toBeVisible();
    expect(url()).toBe('/city/오사카/my-route');
    expect(steps()).toEqual([3, 3]);
    back();
    expect(await heading('오사카')).toBeVisible();
    back();
    expect(await screen.findByText('수족관')).toBeVisible();
    expect(url()).toBe('/city/오사카');
  });

  it('is taken back by choosing a trip: no step leads to the list again', async () => {
    keepTrips(osaka, paris);
    const { user, url, back, steps } = renderApp('/city/오사카');
    await user.click(await screen.findByRole('link', { name: '내 일정 2' }));
    await press(user, '일정 목록');
    await press(user, /^파리 2099년 4월 3일~4일/);
    expect(await heading('파리')).toBeVisible();
    await waitFor(() => {
      expect(url()).toBe('/city/파리/my-route');
    });
    expect(steps()[1]).toBe(2);
    back();
    expect(await screen.findByText('수족관')).toBeVisible();
    expect(url()).toBe('/city/오사카');
    expect(kept().currentId).toBe('t2');
  });

  it('is the same with the open trip, the menu and a new trip', async () => {
    keepTrips(osaka, paris);
    const { user, steps } = renderApp('/city/오사카/my-route');
    await press(user, '일정 목록');
    await press(user, /^오사카 날짜 미정/);
    expect(await heading('오사카')).toBeVisible();
    expect(steps()[1]).toBe(1);
    await press(user, '일정 목록');
    await heading('일정 목록');
    await user.click(screen.getByRole('link', { name: '내 일정 2' }));
    expect(await heading('오사카')).toBeVisible();
    expect(steps()[1]).toBe(1);
    await press(user, '일정 목록');
    await press(user, '새 일정 만들기');
    expect(await heading('새 일정')).toBeVisible();
    expect(steps()[1]).toBe(1);
    await press(user, '나중에 정하기');
    expect(kept()).toMatchObject({ currentId: '', trips: [{}, {}] });
  });

  it('is there with one trip, and ends when none is left, also on the way forward', async () => {
    keepTrips(paris);
    const { user, forward, steps } = renderApp('/city/파리/my-route');
    expect(await heading('파리')).toBeVisible();
    await press(user, '일정 목록');
    await press(user, '파리 일정, 이름 바꾸기나 삭제 등', '일정 삭제');
    expect(await heading('내 일정')).toBeVisible();
    expect(steps()[1]).toBe(1);
    expect(screen.queryByRole('button', { name: '일정 목록' })).not.toBeInTheDocument();
    forward();
    await waitFor(() => {
      expect(steps()[1]).toBe(1);
    });
    expect(await heading('내 일정')).toBeVisible();
    await press(user, '되돌리기');
    expect(await button('일정 목록')).toBeVisible();
  });

  it('has the button for a new trip beside its title, before all trips', async () => {
    keepTrips(osaka, paris);
    const { user } = renderApp('/city/오사카/my-route');
    await press(user, '일정 목록');
    const title = await heading('일정 목록');
    const start = await button('새 일정 만들기');
    expect(title.parentElement).toContainElement(start);
    const [row] = screen.getAllByRole('listitem');
    expect(start.compareDocumentPosition(row as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('is not there without a trip: one can be made', async () => {
    setToday('2026-12-30');
    const { user } = renderApp('/city/오사카/my-route');
    expect(await heading('내 일정')).toBeVisible();
    expect(screen.queryByRole('button', { name: '일정 목록' })).not.toBeInTheDocument();
    await press(user, '새 일정 만들기');
    await chooseDates(user, '2027-01-16', '2027-01-17');
    expect(await button('일정 목록')).toBeVisible();
    expect(keptTrip()?.days).toEqual([[], []]);
  });

  it('leads from a place to the trip that it was opened from', async () => {
    keepTrips(paris, osaka);
    const { user, url, steps } = renderApp('/city/파리/my-route');
    await user.click(await screen.findByRole('link', { name: '미술관' }));
    expect(await heading('미술관')).toBeVisible();
    await press(user, '내 일정');
    expect(await heading('파리')).toBeVisible();
    expect(url()).toBe('/city/파리/my-route');
    expect(steps()[1]).toBe(1);
  });
});

it('lists the next trips first, and folds those that are over', async () => {
  keepTrips(osaka, over, { name: '봄에' }, paris);
  const { user } = renderApp('/city/오사카/my-route');
  await press(user, '일정 목록');
  await heading('일정 목록');
  expect(rows()).toEqual(['파리', '오사카', '봄에']);
  expect(await button('파리 2099년 4월 3일~4일 2일, 3곳')).not.toHaveAttribute('aria-current');
  expect(await button('오사카 날짜 미정 1일, 2곳 담을 일정')).toHaveAttribute('aria-current');
  expect(await button('봄에 날짜 미정 아직 담은 곳이 없어요')).toBeVisible();
  await press(user, '지난 일정 1개');
  expect(rows()).toEqual(['파리', '오사카', '봄에', '여름휴가']);
});

describe('a trip as a whole', () => {
  const menu = '오사카 일정, 공유나 이름 바꾸기 등';

  it('gets a name and dates, each with a way back', async () => {
    setToday('2026-12-30');
    keepTrips(osaka, paris);
    const { user } = renderApp('/city/오사카/my-route');
    await press(user, menu, '이름 바꾸기');
    await user.type(screen.getByRole('textbox', { name: '일정 이름' }), '신혼여행{Enter}');
    expect(await heading('신혼여행')).toBeVisible();
    await press(user, '되돌리기');
    expect(await heading('오사카')).toBeVisible();

    // The date button is beside this menu, which therefore has no item for the dates.
    await press(user, menu);
    const items = within(screen.getByRole('dialog'));
    expect(items.queryByRole('button', { name: /^여행 날짜/ })).not.toBeInTheDocument();
    await press(user, '닫기');
    await press(user, '일정 목록');
    const row = '오사카 일정, 이름 바꾸기나 삭제 등';
    await press(user, row, '여행 날짜 정하기');
    await chooseDates(user, '2027-01-16', '2027-01-18');
    expect(contents()[0]).toEqual([[[1, 2], [], []], []]);
    await press(user, row, '여행 날짜 바꾸기');
    await press(user, '날짜 지우기');
    expect(keptTrip()).toMatchObject({ date: '', days: [[{}, {}]] });
  });

  it('is shared only when a place has a day', async () => {
    keepTrips({ name: '다음에', places: [undated(1, '성')] }, osaka);
    const { user } = renderApp('/city/오사카/my-route');
    await press(user, '다음에 일정, 이름 바꾸기나 삭제 등');
    expect(screen.queryByRole('button', { name: '공유' })).not.toBeInTheDocument();
    await press(user, '닫기');
    await press(user, '일정 목록');
    await press(user, '오사카 일정, 이름 바꾸기나 삭제 등');
    expect(screen.queryByRole('button', { name: '공유' })).not.toBeInTheDocument();
  });

  it('is copied with everything but its date', async () => {
    keepTrips({ ...paris, notes: { 3: '무료' } }, osaka);
    const { user } = renderApp('/city/파리/my-route');
    await press(user, '파리 일정, 공유나 이름 바꾸기 등', '일정 복사하기');
    expect(await heading('파리 복사본')).toBeVisible();
    expect(kept().trips).toHaveLength(3);
    expect(keptTrip()).toMatchObject({ days: paris.days, places: paris.places, date: '' });
    expect(keptTrip()?.notes).toEqual({ 3: '무료' });
    // In the list it is one more row, and the open trip stays.
    await press(user, '일정 목록');
    await press(user, '오사카 일정, 이름 바꾸기나 삭제 등', '일정 복사하기');
    expect(rows()).toContain('오사카 복사본');
    expect(keptTrip()?.name).toBe('파리 복사본');
  });

  it('comes back after it was deleted', async () => {
    keepTrips(osaka, over, paris);
    const before = kept();
    const { user } = renderApp('/city/오사카/my-route');
    await press(user, menu, '일정 삭제');
    expect(screen.getByText("'오사카' 일정을 삭제했어요")).toBeVisible();
    // Not one that is over
    expect(await heading('파리')).toBeVisible();
    await press(user, '되돌리기');
    expect(await heading('오사카')).toBeVisible();
    expect(kept()).toEqual(before);
  });
});

describe('the dates of a trip', () => {
  const dated = {
    days: [[stop(1, '성')], [], [stop(2, '시장'), stop(3, '탑')]],
    date: '2027-01-16',
  };
  const plan: Partial<Trip> = { ...dated, notes: { 3: '예약함' } };
  const dates = (text: string) => button(`여행 날짜 ${text}, 바꾸기`);
  beforeEach(() => {
    setToday('2026-12-30');
  });

  it('stand beside its name, alone', async () => {
    keepTrips({ ...plan, name: '겨울', date: '2028-12-31' });
    const { user } = renderApp('/city/가상시/my-route');
    // Only those who listen get the year here.
    const when = await dates('2028년 12월 31일~2029년 1월 2일');
    expect(when).toHaveTextContent(/^12월 31일~1월 2일$/);
    expect(when.parentElement).toContainElement(await heading('겨울'));
    expect(when.nextElementSibling).toBe(await button('겨울 일정, 공유나 이름 바꾸기 등'));
    expect(when.parentElement).toHaveTextContent(/^겨울12월 31일~1월 2일$/);
    await user.click(when);
    expect(screen.getByText('2028년 12월 31일~2029년 1월 2일 · 3일')).toBeVisible();
    await press(user, '닫기');
    expect(when).toHaveFocus();
  });

  it('show every day, also those without a place', async () => {
    keepTrips(plan);
    const { user } = renderApp('/city/가상시/my-route');
    expect(await dates('1월 16일~18일')).toBeVisible();
    expect(await screen.findByRole('heading', { name: '2일차1월 17일 (일)' })).toBeVisible();
    expect(screen.getByText('아직 장소가 없어요')).toBeVisible();
    // There is nothing to join or to show on the map.
    expect(screen.queryByRole('button', { name: /다음 날과 합치기/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '2일차' })).not.toBeInTheDocument();

    await press(user, '탑, 날짜 바꾸기나 빼기', '2일차 1월 17일 (일)');
    expect(contents()).toEqual([[[[1], [3], [2]], []]]);
    await press(user, '성, 날짜 바꾸기나 빼기', '일정에서 빼기');
    expect(contents()).toEqual([[[[], [3], [2]], []]]);
    expect(await dates('1월 16일~18일')).toBeVisible();
  });

  it('get shorter without losing a place, and come back', async () => {
    keepTrips(plan);
    const { user } = renderApp('/city/가상시/my-route');
    await user.click(await dates('1월 16일~18일'));
    await pressDay(user, '2027-01-20');
    expect(await button('이 날짜로 정하기')).toBeDisabled();
    await pressDay(user, '2027-01-21');
    expect(screen.getByText(/3일차부터 담아 둔 2곳은 '날짜 미정'으로 옮겨져요/)).toBeVisible();
    await press(user, '이 날짜로 정하기');
    expect(await dates('1월 20일~21일')).toBeVisible();
    expect(contents()).toEqual([
      [
        [[1], []],
        [2, 3],
      ],
    ]);
    expect(keptTrip()?.places[1]?.note).toBe('예약함');
    expect(screen.getByText("여행 날짜를 정했어요. 2곳은 '날짜 미정'으로 옮겼어요.")).toBeVisible();
    await press(user, '되돌리기');
    expect(await dates('1월 16일~18일')).toBeVisible();
    expect(keptTrip()).toMatchObject({ ...dated, places: [], notes: { 3: '예약함' } });
  });

  it('get a later end with one more day', async () => {
    keepTrips(plan);
    const { user } = renderApp('/city/가상시/my-route');
    await press(user, '시장, 날짜 바꾸기나 빼기', '4일차 만들기 1월 19일 (화)');
    expect(screen.getByText('4일차에 담았어요. 마지막 날은 1월 19일로 바뀌었어요.')).toBeVisible();
    expect(await dates('1월 16일~19일')).toBeVisible();
    expect(contents()).toEqual([[[[1], [], [3], [2]], []]]);
  });

  it('stay when days are split and joined', async () => {
    keepTrips({ ...plan, days: [[stop(1, '성'), stop(2, '시장')], [], [stop(3, '탑')]] });
    const { user } = renderApp('/city/가상시/my-route');
    await press(user, /^성에서 .*여기서 날짜 나누기$/);
    expect(contents()).toEqual([[[[1], [2], [3]], []]]);
    await press(user, '2일차를 다음 날과 합치기');
    expect(contents()).toEqual([[[[1], [2, 3], []], []]]);
    expect(await dates('1월 16일~18일')).toBeVisible();
  });

  it('are offered with a new trip, and can wait', async () => {
    keepTrips(plan, { name: '봄에' });
    const { user } = renderApp('/city/가상시/my-route');
    const start = async () => {
      await press(user, '일정 목록');
      await press(user, '새 일정 만들기');
    };
    await start();
    expect(await screen.findByRole('dialog', { name: '언제 떠나세요?' })).toBeVisible();
    await press(user, '나중에 정하기');
    expect(await heading('새 일정')).toBeVisible();
    expect(kept()).toMatchObject({ currentId: '', trips: [{}, {}] });
    await start();
    await chooseDates(user, '2027-02-01', '2027-02-03');
    expect(await dates('2월 1일~3일')).toBeVisible();
    expect(screen.getAllByText('아직 장소가 없어요')).toHaveLength(3);
    expect(kept().trips).toHaveLength(3);
    expect(keptTrip()).toMatchObject({ date: '2027-02-01', days: [[], [], []], places: [] });
  });

  it('are chosen with the keyboard', async () => {
    keepTrips(plan);
    const { user } = renderApp('/city/가상시/my-route');
    await user.click(await dates('1월 16일~18일'));
    const focused = () => document.activeElement?.getAttribute('aria-label');
    expect(focused()).toBe('2027년 1월 16일 토요일, 출발일');
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}{ArrowRight}{ArrowDown}{Enter}');
    expect(focused()).toBe('2027년 2월 7일 일요일, 돌아오는 날');
    expect(screen.getByText('1월 30일~2월 7일 · 9일')).toBeVisible();
    await press(user, '닫기');
    expect(keptTrip()?.date).toBe('2027-01-16');
  });
});

describe('where places go', () => {
  it('stays the open trip in another city, until the user changes it', async () => {
    keepTrips(osaka, paris);
    const { user } = renderApp('/city/파리');
    expect(await button('담을 일정 오사카, 바꾸기')).toBeVisible();
    await press(user, '거리 일정에 담기');
    expect(screen.getByText("'오사카, 파리' 일정에 담았어요")).toBeVisible();
    expect(contents()).toEqual([
      [[[1, 2]], [7]],
      [[[3], [4]], [5]],
    ]);
    await press(user, '되돌리기');
    await press(user, '담을 일정 오사카, 바꾸기', /^파리/);
    expect(screen.getByText("이제부터 '파리' 일정에 담겨요")).toBeVisible();
    await press(user, '거리 일정에 담기');
    expect(contents()[1]).toEqual([
      [[3], [4]],
      [5, 7],
    ]);
    await press(user, '담을 일정 파리, 바꾸기', '새 일정');
    expect(await button('담을 일정 새 일정, 바꾸기')).toBeVisible();
    expect(kept().trips).toHaveLength(2);
  });

  it('can be another trip for one place, right after it was added', async () => {
    keepTrips(osaka, over, paris);
    const { user } = renderApp('/city/파리');
    await press(user, '거리 일정에 담기');
    await press(user, '다른 일정으로 옮기기');
    const dialog = within(screen.getByRole('dialog', { name: '거리' }));
    expect(dialog.queryByRole('button', { name: /여름휴가|오사카/ })).not.toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: /^파리/ }));
    expect(screen.getByText("'파리' 일정으로 옮겼어요")).toBeVisible();
    expect(kept().currentId).toBe('t1');
    expect(contents()).toEqual([
      [[[1, 2]], []],
      [[[]], []],
      [
        [[3], [4]],
        [5, 7],
      ],
    ]);
    expect(await button('거리, 다른 일정에 담은 곳. 일정에 담기')).toBeVisible();
  });

  it('is not asked with one trip', async () => {
    keepTrips(osaka);
    const { user } = renderApp('/city/오사카');
    await press(user, '수족관 일정에 담기');
    expect(screen.getByText(/^내 일정에 담았어요/)).toBeVisible();
    expect(screen.queryByText(/담을 일정/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /다른 일정/ })).not.toBeInTheDocument();
  });
});

describe('from one trip to another', () => {
  const place1 = '성, 날짜 바꾸기나 빼기';

  it('moves a place with its note, without a day there', async () => {
    keepTrips(osaka, paris);
    const { user } = renderApp('/city/오사카/my-route');
    await press(user, place1, '다른 일정으로 옮기기');
    await pick(user, /^파리/);
    expect(screen.getByText("'파리, 오사카' 일정으로 옮겼어요")).toBeVisible();
    expect(contents()).toEqual([
      [[[2]], []],
      [
        [[3], [4]],
        [5, 1],
      ],
    ]);
    expect(kept().trips[1]?.places[1]?.note).toBe('9시부터');
    expect(kept().trips[0]?.notes).toEqual({});
    await press(user, '되돌리기');
    expect(contents()[0]).toEqual([[[1, 2]], []]);
  });

  it('copies a place, also into a new trip', async () => {
    keepTrips(osaka, paris);
    const { user } = renderApp('/city/오사카/my-route');
    await press(user, place1, '다른 일정에도 담기');
    await press(user, '새 일정');
    expect(contents()).toEqual([
      [[[1, 2]], []],
      [[[3], [4]], [5]],
      [[], [1]],
    ]);
    expect(kept().currentId).toBe('t1');
  });

  it('moves a day behind the last one, without what has a day there', async () => {
    const both = { ...paris, days: [[stop(2, '시장', { city: '오사카' })]] };
    keepTrips(osaka, { ...both, places: [undated(1, '성', { note: '예약함' })] });
    const { user } = renderApp('/city/오사카/my-route');
    await press(user, '1일차, 다른 일정으로 옮기거나 복사하기', '다른 일정으로 옮기기');
    await pick(user, /^오사카/);
    expect(
      screen.getByText(/2일차로 옮겼어요. 그 일정에 이미 날짜가 있는 1곳은 다시 담지 않았어요\./),
    ).toBeVisible();
    // The trip that lost its last place stays while it is open.
    expect(contents()).toEqual([
      [[], []],
      [[[2], [1]], []],
    ]);
    expect(kept().trips[1]?.notes).toEqual({ 1: '예약함\n9시부터' });
    await press(user, '되돌리기');
    expect(contents()[0]).toEqual([[[1, 2]], []]);
  });

  it('copies a day, and says when all of it is there', async () => {
    keepTrips(osaka, paris);
    const { user } = renderApp('/city/오사카/my-route');
    const copy = async () => {
      await press(user, '1일차, 다른 일정으로 옮기거나 복사하기', '다른 일정에 복사하기');
      await pick(user, /^파리/);
    };
    await copy();
    expect(
      screen.getByText("'파리, 오사카' 일정 3일차로 복사했어요. 마지막 날은 4월 5일로 바뀌었어요."),
    ).toBeVisible();
    expect(contents()).toEqual([
      [[[1, 2]], []],
      [[[3], [4], [1, 2]], [5]],
    ]);
    await copy();
    expect(screen.getByText("'파리, 오사카' 일정에 이미 모두 있어요")).toBeVisible();
    expect(contents()[1]).toEqual([[[3], [4], [1, 2]], [5]]);
  });

  it('moves a course that waits for its days', async () => {
    keepTrips(osaka, paris);
    const { user } = renderApp('/city/오사카/routes');
    await press(user, '내 일정에 담기');
    expect(screen.getByText("여행 코스를 '오사카' 일정에 담았어요")).toBeVisible();
    await press(user, /담았어요. 날짜 정하기$/, '다른 일정으로 옮기기');
    await pick(user, /^파리/);
    expect(kept().trips.map(({ routes }) => routes.length)).toEqual([0, 1]);
  });
});

describe('the same city again', () => {
  const AT = '2026-12-30';
  const spring: Partial<Trip> = {
    days: [[stop(6, '수족관', { city: '오사카' })]],
    notes: { 6: '예약함' },
    date: '2026-04-10',
    opened: 1,
  };
  const other = picked(8, '전망대');
  const add = '전망대 일정에 담기';
  const ask = () => screen.findByRole('dialog', { name: '어느 일정에 담을까요?' });
  const noDialog = () => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  };
  beforeEach(() => {
    setToday(AT);
    mockApi({
      '/cities': () => [city('오사카', '일본', ['top'])],
      '/오사카/picks': () => picks([aquarium, other], { city: '오사카' }),
      '/map/picks': () =>
        picks(
          [aquarium, other].map((one) => ({ ...one, city: '오사카' })),
          { center: { name: '오사카', city: '오사카' } },
        ),
      '/routes': () => ({ routes: [cityRoute(9, [pin(2, '시장'), pin(8, '강')])], hasMore: false }),
      '/places/6': () => place({ id: 6, name: '수족관' }),
    });
  });

  it('marks the places of other trips in grey, and lets them be added again', async () => {
    keepTrips({ name: '이번에' }, spring);
    const { user } = renderApp('/city/오사카');
    const again = '수족관, 지난 일정에 담은 곳. 일정에 담기';
    expect(await button(again)).toBeVisible();
    expect(screen.getAllByText('지난 일정에 담은 곳')).toHaveLength(1);
    await press(user, again);
    // The mark of the open trip takes its place.
    expect(await button('수족관, 담았어요. 날짜 정하기')).toBeVisible();
    expect(screen.queryByText('지난 일정에 담은 곳')).not.toBeInTheDocument();
    expect(contents()).toEqual([
      [[], [6]],
      [[[6]], []],
    ]);
  });

  it('leaves them out of the list only when there are some', async () => {
    keepTrips({ name: '이번에' }, spring);
    const { user } = renderApp('/city/오사카');
    const filter = await screen.findByRole('switch', { name: '다른 일정에 담은 1곳 빼고 보기' });
    await user.click(filter);
    expect(filter).toBeChecked();
    expect(screen.queryByText('수족관')).not.toBeInTheDocument();
    expect(await button(add)).toBeVisible();
    await user.click(filter);
    expect(screen.getByText('수족관')).toBeVisible();
    keepTrips({ name: '이번에' });
    await waitFor(() => {
      expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    });
  });

  it('says on the page of a place where else it is', async () => {
    keepTrips({ name: '이번에' }, spring);
    renderApp('/city/오사카/place/6');
    const said = await screen.findByText(/^지난 .*에 담았어요$/);
    expect(said).toHaveTextContent("지난 '오사카' 일정 1일차에 담았어요");
  });

  it('asks once where to put a place after the last day, and starts a new trip', async () => {
    keepTrips(spring);
    const { user } = renderApp('/city/오사카');
    expect(await button('담을 일정 오사카, 지난 일정, 바꾸기')).toBeVisible();
    await press(user, add);
    expect(await ask()).toHaveTextContent("'오사카' 일정은 2026년 4월 10일에 끝났어요.");
    await pick(user, '새 일정에 담기');
    expect(screen.getByText('새 일정을 만들어 담았어요')).toBeVisible();
    expect(contents()).toEqual([
      [[[6]], []],
      [[], [8]],
    ]);
    expect(kept().currentId).not.toBe('t1');
    await press(user, '여행 날짜 정하기');
    await chooseDates(user, '2027-01-16', '2027-01-17');
    expect(keptTrip()).toMatchObject({ date: '2027-01-16', days: [[], []], places: [{ id: 8 }] });
  });

  it('adds nothing when the question is closed, and does not ask again', async () => {
    keepTrips(spring);
    const { user } = renderApp('/city/오사카');
    await press(user, add);
    await ask();
    await press(user, '닫기');
    expect(contents()).toEqual([[[[6]], []]]);
    expect(kept().currentId).toBe('t1');
    window.dispatchEvent(new StorageEvent('storage')); // As after a reload
    await press(user, add);
    noDialog();
    expect(contents()).toEqual([[[[6]], [8]]]);
    // It is planned again: its places have their marks, also after the step is taken back.
    expect(await button('수족관, 1일차에 담았어요. 날짜 바꾸기')).toBeVisible();
    await press(user, '되돌리기');
    await press(user, add);
    noDialog();
  });

  it('can go on with the trip that is over, or with one that comes', async () => {
    keepTrips(spring, { name: '봄에', date: '2027-04-01', days: [[]] }, over);
    const { user } = renderApp('/city/오사카');
    await press(user, add);
    const names = within(await ask())
      .getAllByRole('button')
      .map((one) => one.textContent.trim());
    expect(names).toEqual([
      '새 일정에 담기',
      "'봄에' 일정에 담기 2027년 4월 1일",
      '지난 일정에 담기 오사카',
      '',
    ]);
    await pick(user, /^'봄에'/);
    expect(screen.getByText("이제부터 '봄에' 일정에 담겨요")).toBeVisible();
    expect(kept().currentId).toBe('t2');
    await press(user, '되돌리기');
    expect(kept().currentId).toBe('t1');
  });

  it('does not ask without dates, or before the end', async () => {
    keepTrips({ ...spring, date: '' });
    const { user } = renderApp('/city/오사카');
    await press(user, add);
    noDialog();
    keepTrips({ ...spring, date: AT });
    await press(user, add);
    noDialog();
    expect(contents()).toEqual([[[[6]], [8]]]);
  });

  it('asks for a course too', async () => {
    keepTrips(spring);
    const { user } = renderApp('/city/오사카/routes');
    await press(user, '내 일정에 담기', '새 일정에 담기');
    expect(contents()).toEqual([
      [[[6]], []],
      [[[2, 8]], []],
    ]);
  });

  it('takes chosen places over with their notes, and leaves the other trip as it is', async () => {
    keepTrips({ name: '이번에' }, { ...spring, places: [undated(9, '섬', { city: '오사카' })] });
    const { user } = renderApp('/city/오사카/my-route');
    await press(user, '지난 일정에서 골라 담기');
    expect(await button('담기')).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: '수족관' }));
    await press(user, '1곳 담기');
    expect(contents()).toEqual([
      [[], [6]],
      [[[6]], [9]],
    ]);
    expect(keptTrip()?.places[0]?.note).toBe('예약함');
    await press(user, '지난 일정에서 골라 담기');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    await press(user, '취소');
  });

  it('tells trips with the same name apart by their month', async () => {
    keepTrips({ ...osaka, date: '2027-03-12' }, spring, { ...osaka, date: '' });
    const { user } = renderApp('/city/오사카/my-route');
    expect(await heading('2027년 3월 오사카')).toBeVisible();
    await press(user, '일정 목록');
    await press(user, '지난 일정 1개');
    expect(rows()).toEqual(['2027년 3월 오사카', '오사카', '2026년 4월 오사카']);
  });
});

it('has the list in the card on a wide map, without a step in the history', async () => {
  keepTrips(osaka, paris);
  const { user, url, steps } = renderApp('/city/오사카');
  await press(user, /^내 일정 1일/);
  const card = within(screen.getByRole('complementary'));
  expect(card.getByRole('heading', { name: '오사카' })).toBeVisible();
  await user.click(card.getByRole('button', { name: '일정 목록' }));
  expect(card.getByRole('heading', { name: '일정 목록' })).toHaveFocus();
  expect(steps()).toEqual([1, 1]);
  await user.keyboard('{Escape}');
  expect(card.getByRole('heading', { name: '오사카' })).toHaveFocus();
  await user.click(card.getByRole('button', { name: '일정 목록' }));
  await user.click(card.getByRole('button', { name: /^파리 2099/ }));
  expect(card.getByRole('heading', { name: '파리' })).toHaveFocus();
  await waitFor(() => {
    expect(url()).toBe('/city/파리');
  });
  // It opens with the trip again, not with the list.
  await user.click(card.getByRole('button', { name: '일정 목록' }));
  await press(user, '내 일정 접기');
  await press(user, /^내 일정 2일/);
  expect(screen.getByRole('heading', { name: '파리' })).toBeVisible();
});

it('says once where the places went that all trips had', async () => {
  const version2 = () => {
    keepVersion2({
      trips: [
        { ...osaka, id: 'o' },
        { ...paris, id: 'p' },
      ] as Trip[],
      currentId: 'o',
      places: [undated(5, '언덕', { city: '파리' }), undated(8, '섬', { city: '세부' })],
    });
  };
  version2();
  const { user } = renderApp('/city/오사카');
  expect(
    await screen.findByText("'날짜 미정'인 곳을 '파리', '세부' 일정에 나눠 담았어요."),
  ).toBeVisible();
  await press(user, '확인');
  localStorage.removeItem('aurora-trips-v3');
  version2();
  renderApp('/city/오사카');
  await screen.findAllByText('수족관');
  expect(screen.queryByText(/나눠 담았어요/)).not.toBeInTheDocument();
});
