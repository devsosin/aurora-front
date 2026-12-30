import { UNDATED } from '../words';
import type { Trip } from './types';

type Dated = Pick<Trip, 'date' | 'days'>;

const DAY_MS = 86_400_000;
/** So long a trip can be made with the calendar. */
export const MAX_DAYS = 60;

const isoDate = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

function partsOf(date: string) {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return { year, month, day };
}

/** Where the user is, `YYYY-MM-DD` */
export const today = () => isoDate(new Date());

export function addDays(date: string, count: number) {
  const { year, month, day } = partsOf(date);
  return isoDate(new Date(year, month - 1, day + count));
}

/** Not February 30, which would become a day in March */
export const isDate = (text: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && addDays(text, 0) === text;

/** Both ends count. */
export function countDays(first: string, last: string) {
  const [from, to] = [first, last].map((date) => {
    const { year, month, day } = partsOf(date);
    return Date.UTC(year, month - 1, day);
  });
  return ((to ?? 0) - (from ?? 0)) / DAY_MS + 1;
}

/** The day of the return. A trip without days is over after its first one. */
export const lastDate = ({ date, days }: Dated) => addDays(date, Math.max(0, days.length - 1));

export const isPast = (trip: Dated, now = today()) => trip.date !== '' && lastDate(trip) < now;

const weekday = (date: string) => {
  const { year, month, day } = partsOf(date);
  return '일월화수목금토'[new Date(year, month - 1, day).getDay()] ?? '';
};

/** "3월 2일" */
export const monthDay = (date: string) => {
  const { month, day } = partsOf(date);
  return `${month}월 ${day}일`;
};

/** "2027년 3월 2일" */
export const longDate = (date: string) => `${partsOf(date).year}년 ${monthDay(date)}`;

/** "3월 2일 (월)" */
export const shortDay = (date: string) => `${monthDay(date)} (${weekday(date)})`;

/** "3월 2일 월요일", so many days after the first */
export const dayLabel = (first: string, days: number) => {
  const date = addDays(first, days);
  return `${monthDay(date)} ${weekday(date)}요일`;
};

/** "2027년 3월": when a trip starts */
export const monthLabel = (date: string) => {
  const { year, month } = partsOf(date);
  return `${year}년 ${month}월`;
};

/** What both ends share is said once. */
function rangeText(first: string, last: string, hasYear: boolean) {
  const start = hasYear ? longDate(first) : monthDay(first);
  if (first === last) return start;
  const [from, to] = [partsOf(first), partsOf(last)];
  if (from.year !== to.year) return `${start}~${hasYear ? longDate(last) : monthDay(last)}`;
  return `${start}~${from.month === to.month ? `${to.day}일` : monthDay(last)}`;
}

/** "2027년 1월 16일~18일" */
export const whenLabel = (trip: Dated) =>
  trip.date ? rangeText(trip.date, lastDate(trip), true) : UNDATED;

/** "1월 16일~18일", without the year however far it is */
export const shortRange = (first: string, last: string) => rangeText(first, last, false);

/** "1월 16일~18일". With the year where it is not the next time that this day comes */
export function whenNext(first: string, last: string, now = today()) {
  const { year } = partsOf(now);
  const isNear = last >= now && first < `${year + 1}${now.slice(4)}`;
  return rangeText(first, last, !isNear);
}

/** "1월 16일~18일 · 3일" */
export const rangeLabel = (first: string, last: string, now?: string) =>
  `${whenNext(first, last, now)} · ${countDays(first, last)}일`;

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
