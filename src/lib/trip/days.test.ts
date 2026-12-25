import { describe, expect, it } from 'vitest';
import { pin } from '../../test/fixtures';
import { addPlace, dayKm, isTooFar, joinNextDay, movePlace, removePlace, splitDay } from './days';

const [a, b, c, d] = [pin(1, 'a'), pin(2, 'b'), pin(3, 'c'), pin(4, 'd')];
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
      1,
      [
        [2, 1],
        [3, 4],
      ],
    ],
    ['to the next day', 2, 1, [[1], [2, 3, 4]]],
    ['to the day before', 3, -1, [[1, 2, 3], [4]]],
    [
      'nowhere before the first',
      1,
      -1,
      [
        [1, 2],
        [3, 4],
      ],
    ],
    [
      'nowhere after the last',
      4,
      1,
      [
        [1, 2],
        [3, 4],
      ],
    ],
  ] as const)('moves a place %s', (_, id, step, expected) => {
    expect(
      ids(
        movePlace(
          [
            [a, b],
            [c, d],
          ],
          id,
          step,
        ),
      ),
    ).toEqual(expected);
  });

  it('loses the day whose only place moves on', () => {
    expect(ids(movePlace([[a], [b]], 1, 1))).toEqual([[1, 2]]);
  });

  it('is split and joined between days', () => {
    expect(ids(splitDay([[a, b, c], [d]], 0, 0))).toEqual([[1], [2, 3], [4]]);
    expect(ids(joinNextDay([[a], [b], [c]], 0))).toEqual([[1, 2], [3]]);
  });

  it('is too far for one day from 40 km, if there is a place to split at', () => {
    const [near, far] = [pin(5, 'near', { lat: 1.01 }), pin(6, 'far', { lat: 1.5 })];
    const start = pin(7, 'start', { lat: 1 });
    expect(dayKm([start, near])).toBeCloseTo(1.11, 2);
    expect(isTooFar([start, near, far])).toBe(true);
    expect(isTooFar([start, far])).toBe(false);
  });
});
