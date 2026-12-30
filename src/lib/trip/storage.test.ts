import { describe, expect, it, vi } from 'vitest';
import { pin, stop } from '../../test/fixtures';
import { tripName } from './cities';
import { loadTrips, saveTrips } from './storage';
import { EMPTY_DATA, EMPTY_TRIP } from './types';

const KEY = 'aurora-trips-v3';
const OLD_KEY = 'aurora-trips';
const route = {
  articleId: 7,
  city: '가상시',
  sourceUrl: 'https://blog.example/7',
  companions: ['parents' as const],
  duration: null,
  stops: [pin(1, 'a'), pin(2, 'b')],
};

it('reads what it wrote', () => {
  const data = {
    trips: [
      {
        ...EMPTY_TRIP,
        id: 'x',
        name: '봄 여행',
        days: [[stop(1, 'a'), stop(2, 'b', { city: '옛시' })]],
        notes: { 1: '메모' },
        places: [{ ...pin(3, 'c'), city: '가상시', authorCount: 2, reason: null, note: '무료' }],
        routes: [route],
        opened: 5,
      },
    ],
    currentId: 'x',
  };
  expect(saveTrips(data)).toBe(true);
  expect(loadTrips()).toEqual(data);
});

it('keeps empty days between two dates, and gives a first day alone its last one', () => {
  const keep = (...trips: object[]) => {
    localStorage.setItem(KEY, JSON.stringify({ version: 3, trips, currentId: 'a' }));
  };
  const date = '2027-01-16';
  keep(
    { id: 'a', date, days: [[], [stop(1, 'a')], []], afterEnd: 'asked' },
    // As they were kept before days could be empty
    { id: 'b', date, days: [[stop(1, 'a')], [stop(2, 'b')]] },
    { id: 'c', date, days: [] },
    { id: 'd', days: [[], [stop(1, 'a')]] },
    { id: 'e', date: '2027-02-30', days: [[]] },
  );
  const { trips } = loadTrips();
  expect(trips.map((trip) => trip.days.map((day) => day.length))).toEqual([
    [0, 1, 0],
    [1, 1],
    [0],
    [1],
    [],
  ]);
  expect(trips.map((trip) => trip.date)).toEqual([date, date, date, '', '']);
  expect(trips.map((trip) => trip.afterEnd)).toEqual(['asked', '', '', '', '']);
  saveTrips({ trips, currentId: 'a' });
  expect(loadTrips().trips).toEqual(trips);
});

it.each(['{not json', '[]', 'null', '{"version":99,"trips":[]}'])(
  'starts empty from %s and keeps a copy of it',
  (text) => {
    localStorage.setItem(KEY, text);
    expect(loadTrips()).toEqual(EMPTY_DATA);
    expect(localStorage.getItem('aurora-trips-v3-unread')).toBe(text);
  },
);

it('leaves out only the broken parts', () => {
  const broken = {
    version: 3,
    trips: [
      {
        id: 'x',
        places: [
          { ...pin(1, 'on a day'), city: '가상시' },
          { ...pin(4, 'd'), city: '가상시' },
          pin(5, 'no city'),
        ],
        routes: [route, { ...route, articleId: 8, sourceUrl: 'javascript:alert(1)' }],
        opened: 'now',
        days: [
          [stop(1, 'a'), { id: 2 }, null, stop(1, 'a')],
          'day',
          [],
          [stop(3, 'c', { lat: 999 }), pin(4, 'no city')],
        ],
        notes: { 1: '메모', 2: '없는 곳', 3: 4 },
        date: 'soon',
        companion: 'dog',
        items: ['rain', 'moon'],
      },
      3,
      { id: 'x', days: [] },
    ],
    currentId: 'gone',
  };
  localStorage.setItem(KEY, JSON.stringify(broken));
  expect(loadTrips()).toEqual({
    trips: [
      {
        ...EMPTY_TRIP,
        id: 'x',
        days: [[stop(1, 'a')]],
        notes: { 1: '메모' },
        items: ['rain'],
        places: [{ ...pin(4, 'd'), city: '가상시', authorCount: 0, reason: null }],
        routes: [route],
      },
    ],
    currentId: 'x',
  });
});

describe('what version 1 kept', () => {
  const castle = pin(10, '오사카성', { lat: 34.687, lng: 135.526 });
  const temple = pin(11, '기요미즈데라', { lat: 34.995, lng: 135.785 });
  const deer = pin(12, '나라 공원', { lat: 34.685, lng: 135.843 });
  const louvre = pin(20, '루브르', { lat: 48.861, lng: 2.336 });
  const osaka = {
    days: [[castle, deer], [temple]],
    notes: { 10: '9시부터', 11: '버스' },
    date: '2027-03-01',
    companion: 'parents',
    items: ['rain'],
    answer: '[1] 9시부터',
    asked: [11, 10, 12],
  };
  const old = {
    version: 1,
    trips: { 오사카: osaka, 파리: { ...EMPTY_TRIP, days: [[louvre]] }, 방콕: { days: [] } },
    places: [{ ...louvre, city: '파리', authorCount: 4, reason: '모나리자' }],
    routes: [route],
  };
  const keepOld = (data: unknown) => {
    localStorage.setItem(OLD_KEY, JSON.stringify(data));
  };
  const names = () => loadTrips().trips.map((trip) => tripName(trip));

  it('becomes one trip for each city, with everything in it', () => {
    keepOld(old);
    const { trips, currentId } = loadTrips();
    expect(trips).toMatchObject([
      {
        ...osaka,
        id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
        name: '',
        // The course that was taken over in Osaka went to Kyoto. Nara has no page of its own.
        days: [
          [
            { ...castle, city: '오사카' },
            { ...deer, city: '오사카' },
          ],
          [{ ...temple, city: '교토' }],
        ],
      },
      // The saved place has a day here. The course goes with the open trip: 방콕 has no place.
      { days: [[{ ...louvre, city: '파리' }]], places: [], routes: [] },
      { days: [], places: [], routes: [route] },
    ]);
    expect(currentId).toBe(trips[1]?.id);
  });

  it('is converted once, and stays as it was', () => {
    keepOld(old);
    const first = loadTrips();
    expect(localStorage.getItem(OLD_KEY)).toBe(JSON.stringify(old));
    keepOld({ version: 1, trips: {} }); // A tab with the old app
    expect(loadTrips()).toEqual(first);
  });

  it('opens with the trip of the city in the address', () => {
    keepOld(old);
    window.history.replaceState(null, '', encodeURI('/city/오사카/my-route'));
    const { trips, currentId } = loadTrips();
    expect(currentId).toBe(trips[0]?.id);
    window.history.replaceState(null, '', '/');
  });

  it('is not lost when the new one cannot be written', () => {
    keepOld(old);
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(names()).toEqual(['오사카, 교토', '파리', '가상시']);
    write.mockRestore();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(localStorage.getItem(OLD_KEY)).toBe(JSON.stringify(old));
    expect(names()).toEqual(['오사카, 교토', '파리', '가상시']);
    expect(localStorage.getItem(KEY)).not.toBeNull();
  });

  it('loses only its broken parts', () => {
    keepOld({
      version: 1,
      trips: {
        오사카: { ...osaka, days: [[castle, null, { id: 3, lat: 'x' }], 'day'], date: 5 },
        파리: 7,
        방콕: { days: 'none' },
      },
    });
    const { trips, currentId } = loadTrips();
    expect(trips).toMatchObject([{ days: [[{ id: 10 }]], notes: { 10: '9시부터' }, date: '' }]);
    expect(currentId).toBe(trips[0]?.id);
  });

  it.each(['{not json', '[]', '{"version":7,"trips":{}}'])(
    'is left alone when it is %s',
    (text) => {
      localStorage.setItem(OLD_KEY, text);
      expect(loadTrips()).toEqual(EMPTY_DATA);
      saveTrips(EMPTY_DATA);
      expect(localStorage.getItem(OLD_KEY)).toBe(text);
    },
  );

  it('comes back when the new one is unreadable', () => {
    keepOld(old);
    localStorage.setItem(KEY, '{cut off');
    expect(names()).toEqual(['오사카, 교토', '파리', '가상시']);
    expect(localStorage.getItem('aurora-trips-v3-unread')).toBe('{cut off');
  });
});

it('works without storage', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  expect(loadTrips()).toEqual(EMPTY_DATA);
  expect(saveTrips(EMPTY_DATA)).toBe(false);
});
