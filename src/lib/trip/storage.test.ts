import { expect, it, vi } from 'vitest';
import { pin } from '../../test/fixtures';
import { loadTrips, saveTrips } from './storage';
import { EMPTY_DATA, EMPTY_TRIP } from './types';

const KEY = 'aurora-trips';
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
    trips: { 가상시: { ...EMPTY_TRIP, days: [[pin(1, 'a')]], notes: { 1: '메모' } } },
    places: [{ ...pin(3, 'c'), city: '가상시', authorCount: 2, reason: null }],
    routes: [route],
  };
  expect(saveTrips(data)).toBe(true);
  expect(loadTrips()).toEqual(data);
});

it.each(['{not json', '[]', 'null', '{"version":99,"trips":{}}'])(
  'starts empty from %s and keeps a copy of it',
  (text) => {
    localStorage.setItem(KEY, text);
    expect(loadTrips()).toEqual(EMPTY_DATA);
    expect(localStorage.getItem('aurora-trips-unread')).toBe(text);
  },
);

it('leaves out only the broken parts', () => {
  const broken = {
    version: 1,
    trips: {
      가상시: {
        days: [[pin(1, 'a'), { id: 2 }, null, pin(1, 'a')], 'day', [], [pin(3, 'c', { lat: 999 })]],
        notes: { 1: '메모', 2: '없는 곳', 3: 4 },
        date: 'soon',
        companion: 'dog',
        items: ['rain', 'moon'],
      },
      다른시: 3,
    },
    places: [{ ...pin(4, 'd'), city: '가상시' }, pin(5, 'no city')],
    routes: [route, { ...route, articleId: 8, sourceUrl: 'javascript:alert(1)' }],
  };
  localStorage.setItem(KEY, JSON.stringify(broken));
  expect(loadTrips()).toEqual({
    trips: {
      가상시: { ...EMPTY_TRIP, days: [[pin(1, 'a')]], notes: { 1: '메모' }, items: ['rain'] },
    },
    places: [{ ...pin(4, 'd'), city: '가상시', authorCount: 0, reason: null }],
    routes: [route],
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
