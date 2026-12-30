import { describe, expect, it } from 'vitest';
import { stop, undated } from '../../test/fixtures';
import { otherMarks, sourceFor } from './marks';
import { withDates } from './move';
import type { Trip } from './types';
import { EMPTY_TRIP } from './types';

const NOW = '2026-12-30';
const trip = (id: string, over: Partial<Trip> = {}): Trip => ({ ...EMPTY_TRIP, id, ...over });
const data = (...trips: Trip[]) => ({ trips, currentId: 'open' });
const past = trip('past', { date: '2026-04-10', days: [[stop(1, '탑'), stop(2, '강')]] });

describe('grey marks', () => {
  const PAST = '지난 일정에 담은 곳';
  const OTHER = '다른 일정에 담은 곳';

  it('are for places that only other trips have', () => {
    const next = trip('next', { places: [undated(2, '강'), undated(3, '산')] });
    const open = trip('open', { places: [undated(3, '산')] });
    expect([...otherMarks(data(open, past, next), NOW)]).toEqual([
      [1, PAST],
      [2, OTHER],
    ]);
  });

  it('are for those of the open trip too when it is over, until the user goes on with it', () => {
    const open = { ...past, id: 'open' };
    expect([...otherMarks(data(open), NOW).keys()]).toEqual([1, 2]);
    expect(otherMarks(data({ ...open, afterEnd: 'asked' }), NOW).size).toBe(2);
    expect(otherMarks(data({ ...open, afterEnd: 'goes on' }), NOW).size).toBe(0);
    // Its last day is not past
    expect(otherMarks(data(open), '2026-04-10').size).toBe(0);
  });
});

it('takes places over from the last trip in the same city that has something new', () => {
  const older = trip('older', { ...past, id: 'older', opened: 1 });
  const newer = trip('newer', { ...past, id: 'newer', opened: 2 });
  const far = trip('far', { places: [undated(9, '섬', { city: '먼시' })], opened: 3 });
  const from = (open: Partial<Trip>, ...others: Trip[]) =>
    sourceFor(data(trip('open', open), ...others), trip('open', open), NOW)?.id;
  expect(from({}, older, newer)).toBe('newer');
  expect(from({ places: [undated(5, '숲')] }, older, newer, far)).toBe('newer');
  expect(from({ places: [undated(5, '숲')] }, far)).toBeUndefined();
  expect(from({ days: past.days }, newer)).toBeUndefined();
  expect(from({ ...past }, newer)).toBeUndefined();
});

it('asks again only after another end', () => {
  const asked: Trip = { ...past, afterEnd: 'asked' };
  expect(withDates(asked, '2026-04-11', 1).afterEnd).toBe('asked');
  expect(withDates(asked, '2999-01-01', 1).afterEnd).toBe('');
  expect(withDates(asked, '').afterEnd).toBe('');
});
