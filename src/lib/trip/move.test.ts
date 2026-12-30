import { describe, expect, it } from 'vitest';
import { stop, undated } from '../../test/fixtures';
import { putDayIn, takeOut, withDates, withDays } from './move';
import type { Trip } from './types';
import { EMPTY_TRIP } from './types';

const [a, b, c, d] = [stop(1, 'a'), stop(2, 'b'), stop(3, 'c'), stop(4, 'd')];
const ids = ({ days, places }: Trip) => [
  days.map((day) => day.map(({ id }) => id)),
  places.map(({ id }) => id),
];
const trip = (over: Partial<Trip>): Trip => ({ ...EMPTY_TRIP, id: 'x', ...over });
const DATE = '2027-01-16';

describe('the dates of a trip', () => {
  const plan = trip({
    days: [[a], [b, c]],
    places: [undated(4, 'd')],
    notes: { 1: '하나', 3: '셋' },
  });

  it('give it all days from the first to the last', () => {
    const dated = withDates(plan, DATE, 4);
    expect(ids(dated)).toEqual([[[1], [2, 3], [], []], [4]]);
    expect(dated).toMatchObject({ date: DATE, notes: plan.notes });
  });

  it('let the places of days that are gone wait, with their notes', () => {
    const short = withDates(withDates(plan, DATE, 4), '2027-02-01', 1);
    expect(ids(short)).toEqual([[[1]], [4, 2, 3]]);
    expect(short.notes).toEqual({ 1: '하나' });
    expect(short.places[2]).toMatchObject({ id: 3, note: '셋', city: '가상시' });
  });

  it('leave no empty day behind when they go', () => {
    expect(ids(withDates(trip({ date: DATE, days: [[a], [], [b], []] }), ''))).toEqual([
      [[1], [2]],
      [],
    ]);
  });
});

it('keeps empty days only between two dates', () => {
  const days = [[a], [b]];
  expect(ids(takeOut(trip({ days }), 1))).toEqual([[[2]], []]);
  expect(ids(takeOut(trip({ days, date: DATE }), 1))).toEqual([[[], [2]], []]);
  expect(ids(withDays(trip({}), [[], [a]]))).toEqual([[[1]], []]);
});

it('puts a day of another trip on the first free one', () => {
  const from = trip({ id: 'y', days: [[c, d]], notes: { 3: '셋' } });
  const free = putDayIn(trip({ date: DATE, days: [[a], [], [b]] }), from, [c, d]);
  expect(ids(free.trip)).toEqual([[[1], [3, 4], [2]], []]);
  expect(free.trip.notes).toEqual({ 3: '셋' });
  expect(ids(putDayIn(trip({ days: [[a]] }), from, [c, d]).trip)).toEqual([[[1], [3, 4]], []]);
});
