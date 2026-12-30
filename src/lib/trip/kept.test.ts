import { expect, it } from 'vitest';
import { stop, undated } from '../../test/fixtures';
import { tripName } from './cities';
import { inOrder, isPast, rangeLabel, shortRange, whenLabel } from './dates';
import { hasKept, hasSeveral, keptLabel } from './kept';
import type { Trip } from './types';
import { EMPTY_DATA, EMPTY_TRIP } from './types';

const trip = (over: Partial<Trip> = {}): Trip => ({ ...EMPTY_TRIP, id: 'x', ...over });
const days = (count: number) => Array.from({ length: count }, (_, i) => [stop(i + 1, `곳${i}`)]);

it('names what there is, and nothing while nothing is kept', () => {
  expect(keptLabel(trip())).toBe('');
  expect(keptLabel(trip({ places: [undated(1, '탑')] }))).toBe('1곳');
  expect(keptLabel(trip({ days: days(2), places: [undated(3, '탑')] }))).toBe('2일, 3곳');
  expect(hasKept(EMPTY_DATA)).toBe(false);
  // What is left of a trip that lost its places
  expect(hasKept({ trips: [trip()], currentId: 'x' })).toBe(false);
  expect(hasKept({ trips: [trip({ date: '2027-01-01' })], currentId: 'x' })).toBe(true);
});

it('counts a new trip beside another one', () => {
  expect(hasSeveral(EMPTY_DATA)).toBe(false);
  expect(hasSeveral({ trips: [trip()], currentId: 'x' })).toBe(false);
  expect(hasSeveral({ trips: [trip()], currentId: '' })).toBe(true);
});

it('says when a trip is', () => {
  const when = (date: string, count: number) => whenLabel(trip({ date, days: days(count) }));
  expect(when('', 3)).toBe('날짜 미정');
  expect(when('2027-01-16', 0)).toBe('2027년 1월 16일');
  expect(when('2027-01-16', 3)).toBe('2027년 1월 16일~18일');
  expect(when('2027-01-31', 2)).toBe('2027년 1월 31일~2월 1일');
  expect(when('2026-12-31', 2)).toBe('2026년 12월 31일~2027년 1월 1일');
  const range = (first: string, last: string) => rangeLabel(first, last, '2026-12-30');
  expect(range('2027-01-16', '2027-01-18')).toBe('1월 16일~18일 · 3일');
  expect(range('2026-12-31', '2027-01-01')).toBe('12월 31일~1월 1일 · 2일');
  expect(range('2027-01-16', '2027-01-16')).toBe('1월 16일 · 1일');
  expect(shortRange('2028-12-31', '2029-01-02')).toBe('12월 31일~1월 2일');
  // Not the next January, or over
  expect(range('2028-01-16', '2028-02-01')).toBe('2028년 1월 16일~2월 1일 · 17일');
  expect(range('2026-04-10', '2026-04-12')).toBe('2026년 4월 10일~12일 · 3일');
});

it('has the next trips first, then those without a date, and those that are over apart', () => {
  const all = [
    trip({ id: 'old', date: '2026-08-01' }),
    trip({ id: 'free', opened: 1 }),
    trip({ id: 'late', date: '2027-05-01' }),
    trip({ id: 'freer', opened: 9 }),
    trip({ id: 'soon', date: '2027-01-01' }),
    trip({ id: 'older', date: '2025-08-01' }),
  ];
  const { next, past } = inOrder(all, '2026-12-30');
  expect(next.map(({ id }) => id)).toEqual(['soon', 'late', 'freer', 'free']);
  expect(past.map(({ id }) => id)).toEqual(['old', 'older']);
});

it('is not over before its last day has passed', () => {
  const short = trip({ date: '2026-12-29', days: days(2) });
  expect(isPast(short, '2026-12-30')).toBe(false);
  expect(isPast(short, '2026-12-31')).toBe(true);
});

it('tells trips through the same cities apart', () => {
  const same = { places: [undated(1, '탑')] };
  const trips = [
    trip({ id: 'a', ...same }),
    trip({ id: 'b', name: '봄' }),
    trip({ id: 'c', ...same }),
  ];
  expect(trips.map((one) => tripName(one, trips))).toEqual(['가상시', '봄', '가상시 2']);
});
