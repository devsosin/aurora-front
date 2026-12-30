// One month of a calendar. Days are `YYYY-MM-DD`, months `YYYY-MM`.
import { addDays, monthLabel } from './dates';

const WEEKS = 6;
const WEEK = 7;

export const monthOf = (date: string) => date.slice(0, 7);

export function addMonths(month: string, count: number) {
  const [year = 0, number = 1] = month.split('-').map(Number);
  const months = year * 12 + number - 1 + count;
  return `${String(Math.floor(months / 12)).padStart(4, '0')}-${String((months % 12) + 1).padStart(2, '0')}`;
}

export const titleOf = (month: string) => monthLabel(`${month}-01`);

const weekdayOf = (date: string) => {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(year, month - 1, day).getDay();
};

/** From Sunday on, null outside of the month. Always six weeks: the buttons below must not move. */
export function weeksOf(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const start = addDays(first, -weekdayOf(first));
  return Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: WEEK }, (_, day) => {
      const date = addDays(start, week * WEEK + day);
      return monthOf(date) === month ? date : null;
    }),
  );
}

/** Where a key leads to from a day, or null for keys that do something else */
export function dayAfterKey(date: string, key: string): string | null {
  switch (key) {
    case 'ArrowLeft':
      return addDays(date, -1);
    case 'ArrowRight':
      return addDays(date, 1);
    case 'ArrowUp':
      return addDays(date, -WEEK);
    case 'ArrowDown':
      return addDays(date, WEEK);
    case 'Home':
      return addDays(date, -weekdayOf(date));
    case 'End':
      return addDays(date, WEEK - 1 - weekdayOf(date));
    case 'PageUp':
      return sameDay(date, -1);
    case 'PageDown':
      return sameDay(date, 1);
    default:
      return null;
  }
}

/** In another month, or its last day where that is shorter */
export function sameDay(date: string, months: number) {
  const month = addMonths(monthOf(date), months);
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const same = `${month}${date.slice(7)}`;
  return same > last ? last : same;
}
