import { expect, it } from 'vitest';
import { addMonths, dayAfterKey, sameDay, weeksOf } from './calendar';
import { addDays, countDays, isDate } from './dates';

it('has six weeks from Sunday on', () => {
  const weeks = weeksOf('2027-01');
  expect(weeks).toHaveLength(6);
  expect(weeks[0]).toEqual([null, null, null, null, null, '2027-01-01', '2027-01-02']);
  expect(weeks[5]?.[0]).toBe('2027-01-31');
  expect(weeksOf('2026-02')[0]?.[0]).toBe('2026-02-01');
});

it('goes on over the ends of months and years', () => {
  expect(addMonths('2026-12', 1)).toBe('2027-01');
  expect(addMonths('2027-01', -1)).toBe('2026-12');
  expect(sameDay('2027-01-31', 1)).toBe('2027-02-28');
  expect(dayAfterKey('2026-12-31', 'ArrowRight')).toBe('2027-01-01');
  expect(dayAfterKey('2027-01-02', 'ArrowUp')).toBe('2026-12-26');
  expect(dayAfterKey('2027-01-13', 'Home')).toBe('2027-01-10');
  expect(dayAfterKey('2027-01-13', 'End')).toBe('2027-01-16');
  expect(dayAfterKey('2027-01-13', 'a')).toBeNull();
});

it('counts days, also where the clock changes', () => {
  expect(countDays('2027-01-16', '2027-01-18')).toBe(3);
  expect(countDays('2027-03-01', '2027-04-01')).toBe(32);
  expect(addDays('2028-02-28', 2)).toBe('2028-03-01');
  expect(isDate('2027-02-30')).toBe(false);
  expect(isDate('2027-02-28')).toBe(true);
});
