import { UNDATED } from '../words';
import { longDate } from './question';
import type { Trip } from './types';

type Dated = Pick<Trip, 'date' | 'days'>;

const isoDate = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

/** Where the user is, `YYYY-MM-DD` */
export const today = () => isoDate(new Date());

/** The day of the return. A trip without days is over after its first one. */
function lastDate({ date, days }: Dated) {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return isoDate(new Date(year, month - 1, day + Math.max(0, days.length - 1)));
}

export const isPast = (trip: Dated, now = today()) => trip.date !== '' && lastDate(trip) < now;

/** "2027년 1월 16~18일". What both ends share is said once. */
export function whenLabel(trip: Dated) {
  const { date } = trip;
  if (!date) return UNDATED;
  const last = lastDate(trip);
  if (last === date) return longDate(date);
  const [, month, day] = last.split('-').map(Number);
  if (!last.startsWith(date.slice(0, 4))) return `${longDate(date)}~${longDate(last)}`;
  return last.startsWith(date.slice(0, 7))
    ? `${longDate(date).slice(0, -1)}~${day}일`
    : `${longDate(date)}~${month}월 ${day}일`;
}

/** Those that are next first, then those without a date, the one that was open last before others */
export function inOrder<T extends Pick<Trip, 'date' | 'days' | 'opened'>>(
  trips: readonly T[],
  now = today(),
) {
  const byDate = (a: T, b: T) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const coming = trips.filter((trip) => !isPast(trip, now));
  return {
    next: [
      ...coming.filter(({ date }) => date).sort(byDate),
      ...coming.filter(({ date }) => !date).sort((a, b) => b.opened - a.opened),
    ],
    past: trips.filter((trip) => isPast(trip, now)).sort((a, b) => byDate(b, a)),
  };
}
