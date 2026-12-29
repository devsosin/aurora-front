import { expect, it } from 'vitest';
import { pin, stop } from '../../test/fixtures';
import { hasKept, keptLabel, splitUndated, undatedOf } from './kept';
import { EMPTY_DATA, EMPTY_TRIP, type SavedPlace, type TripData } from './types';

const saved = (id: number, city: string): SavedPlace => ({
  ...pin(id, `곳${id}`),
  city,
  authorCount: 1,
  reason: null,
});
const data = (over: Partial<TripData>): TripData => ({ ...EMPTY_DATA, ...over });
const trip = (...days: number[][]) => ({
  trips: [
    { ...EMPTY_TRIP, id: 'x', days: days.map((ids) => ids.map((id) => stop(id, `곳${id}`))) },
  ],
  currentId: 'x',
});
const ids = (places: SavedPlace[]) => places.map(({ id }) => id);

it('shows a place once: on its day, or without one', () => {
  const both = data({ ...trip([1], [2]), places: [saved(1, '가상시'), saved(3, '가상시')] });
  expect(ids(undatedOf(both))).toEqual([3]);
  expect(keptLabel(both)).toBe('2일, 3곳');
});

it('names what there is, and nothing while nothing is kept', () => {
  expect(keptLabel(data({}))).toBe('');
  expect(hasKept(data({}))).toBe(false);
  // What is left of a trip that lost its places
  expect(hasKept(data(trip()))).toBe(false);
  expect(keptLabel(data({ places: [saved(1, '가상시')] }))).toBe('1곳');
});

it('sets apart the places of other cities, unless there is nothing else', () => {
  const places = [saved(3, '먼시'), saved(4, '가상시'), saved(5, '열린시')];
  const split = (over: Partial<TripData>, city: string) => {
    const { near, far } = splitUndated(data({ places, ...over }), city);
    return [ids(near), ids(far)];
  };
  // The trip is in 가상시.
  expect(split(trip([1]), '열린시')).toEqual([[4, 5], [3]]);
  expect(split({}, '열린시')).toEqual([[5], [3, 4]]);
  expect(split({}, '다른시')).toEqual([[3, 4, 5], []]);
});
