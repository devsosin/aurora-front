import { describe, expect, it } from 'vitest';
import { stop } from '../../test/fixtures';
import {
  addPlace,
  dayKm,
  isFarFrom,
  joinNextDay,
  nextPosition,
  putPlace,
  removePlace,
  splitDay,
  splitHint,
} from './days';

const [a, b, c, d] = [stop(1, 'a'), stop(2, 'b'), stop(3, 'c'), stop(4, 'd')];
const ids = (days: { id: number }[][]) => days.map((day) => day.map((place) => place.id));

describe('a route', () => {
  it('gets places at the end of its last day, each once', () => {
    expect(ids(addPlace([], a))).toEqual([[1]]);
    expect(ids(addPlace([[a], [b]], c))).toEqual([[1], [2, 3]]);
    expect(ids(addPlace([[a], [b]], a))).toEqual([[1], [2]]);
  });

  it('has no empty day after a removal', () => {
    expect(ids(removePlace([[a], [b, c]], 1))).toEqual([[2, 3]]);
  });

  it.each([
    [
      'later in its day',
      1,
      { day: 0, index: 1 },
      [
        [2, 1],
        [3, 4],
      ],
    ],
    [
      'earlier in its day',
      4,
      { day: 1, index: 0 },
      [
        [1, 2],
        [4, 3],
      ],
    ],
    ['between two places of another day', 1, { day: 1, index: 1 }, [[2], [3, 1, 4]]],
    [
      'nowhere',
      1,
      { day: 0, index: 0 },
      [
        [1, 2],
        [3, 4],
      ],
    ],
    [
      'to a day that is gone',
      1,
      { day: 5, index: 0 },
      [
        [1, 2],
        [3, 4],
      ],
    ],
  ])('moves a place %s', (_, id, to, expected) => {
    const days = [
      [a, b],
      [c, d],
    ];
    const place = [a, b, c, d][id - 1] ?? a;
    expect(ids(putPlace(days, place, to))).toEqual(expected);
  });

  it('loses the day whose only place moves on', () => {
    expect(ids(putPlace([[a], [b]], a, { day: 1, index: 0 }))).toEqual([[1, 2]]);
  });

  it('takes a new place, also on the day after the last', () => {
    expect(ids(putPlace([[a, b]], c, { day: 0, index: 1 }))).toEqual([[1, 3, 2]]);
    expect(ids(putPlace([[a, b]], c, { day: 1, index: 0 }))).toEqual([[1, 2], [3]]);
    expect(ids(putPlace([], a, { day: 0, index: 0 }))).toEqual([[1]]);
    // The only place of the last day is there already.
    expect(ids(putPlace([[a], [b]], b, { day: 2, index: 0 }))).toEqual([[1], [2]]);
  });

  it('is gone through step by step, across its days', () => {
    const days = [[a, b], [c]];
    expect(nextPosition(days, 1, 1)).toEqual({ day: 0, index: 1 });
    expect(nextPosition(days, 2, 1)).toEqual({ day: 1, index: 0 });
    expect(nextPosition(days, 3, -1)).toEqual({ day: 0, index: 2 });
    expect(nextPosition(days, 1, -1)).toBeNull();
    expect(nextPosition(days, 3, 1)).toBeNull();
  });

  it('is split and joined between days', () => {
    expect(ids(splitDay([[a, b, c], [d]], 0, 0))).toEqual([[1], [2, 3], [4]]);
    expect(ids(joinNextDay([[a], [b], [c]], 0))).toEqual([[1, 2], [3]]);
  });

  it('says by its cause why a day should be split', () => {
    const [near, far] = [stop(5, 'near', { lat: 1.01 }), stop(6, 'far', { lat: 1.5 })];
    const start = stop(7, 'start', { lat: 1 });
    expect(dayKm([start, near])).toBeCloseTo(1.11, 2);
    expect(splitHint([start, near, far])).toMatch(/^하루에 돌기엔 멀어요\./);
    expect(splitHint([start, far])).toBeNull();
    const close = [1, 2, 3, 4, 5, 6].map((id) => stop(10 + id, 'close', { lat: 1 }));
    expect(splitHint(close)).toBeNull();
    expect(splitHint([...close, near])).toMatch(/^하루에 7곳은 많아요\./);
    expect(splitHint([...close, far])).toMatch(/^하루에 7곳은 많고 거리도 멀어요\./);
  });
});

describe('a day through several cities', () => {
  const osaka = (id: number) =>
    stop(id, '성', { city: '오사카', lat: 34.687 + id / 1000, lng: 135.526 });
  const kyoto = (id: number) =>
    stop(id, '절', { city: '교토', lat: 34.995 + id / 1000, lng: 135.785 });
  const tokyo = stop(9, '탑', { city: '도쿄', lat: 35.659, lng: 139.745 });

  it('is a day trip in either order, not a day that is too long', () => {
    expect(splitHint([osaka(1), kyoto(2), kyoto(3), osaka(4)])).toBeNull();
    expect(splitHint([kyoto(2), kyoto(3), osaka(1)])).toBeNull();
    expect(splitHint([osaka(1), osaka(2), tokyo])).toMatch(/^하루에 돌기엔 멀어요/);
  });

  it('keeps the city of a place that moves to another day', () => {
    const moved = putPlace([[osaka(1)], [kyoto(2), osaka(3)]], kyoto(2), { day: 0, index: 1 });
    expect(moved.map((day) => day.map((place) => place.city))).toEqual([
      ['오사카', '교토'],
      ['오사카'],
    ]);
  });

  it('is far only when no place of the trip is near', () => {
    expect(isFarFrom([[osaka(1)]], kyoto(2))).toBe(false);
    expect(isFarFrom([[osaka(1)]], tokyo)).toBe(true);
    expect(isFarFrom([[osaka(1)], [tokyo]], tokyo)).toBe(false);
    expect(isFarFrom([], tokyo)).toBe(false);
  });
});
