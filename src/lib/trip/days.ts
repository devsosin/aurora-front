import type { PlacePin } from '../api/types';
import { distanceKm } from '../geo';
import { limitsOf } from './cityLimits';
import type { TripPlace } from './types';

/** Straight. Day trips go up to about 130 km; more than this between two places is too far for one day. */
const DAY_TRIP_KM = 150;
/**
 * Six stops of an hour and a half fill nine hours without the way between them. Blog posts of three
 * days name about eight places in all.
 */
const MANY_STOPS = 6;

/** Only what a route needs of a place */
export const toPin = ({ id, name, category, lat, lng }: PlacePin): PlacePin => ({
  id,
  name,
  category,
  lat,
  lng,
});

export const hasPlace = (days: readonly PlacePin[][], id: number) =>
  days.some((day) => day.some((p) => p.id === id));

export const withoutEmpty = <P>(days: readonly P[][]) => days.filter((day) => day.length > 0);

// What changes the days leaves empty ones in: `withDays` takes them out of a trip without dates.

/** The first day without a place, or else a new one after the last */
export function freeDay(days: readonly unknown[][]) {
  const day = days.findIndex((places) => places.length === 0);
  return day < 0 ? days.length : day;
}

/** All of them together on the free day */
export function putDay<P>(days: readonly P[][], places: readonly P[]): P[][] {
  const free = freeDay(days);
  return [...days, ...(free === days.length ? [[]] : [])].map((day, i) =>
    i === free ? [...places] : day,
  );
}

/** At the end of the last day */
export function addPlace<P extends PlacePin>(days: readonly P[][], place: P): P[][] {
  if (hasPlace(days, place.id)) return [...days];
  return [...days.slice(0, -1), [...(days.at(-1) ?? []), place]];
}

export const removePlace = <P extends PlacePin>(days: readonly P[][], id: number) =>
  days.map((day) => day.filter((place) => place.id !== id));

/** Where a place goes: the day, and how many places of it come first, without the place itself */
export interface Position {
  day: number;
  index: number;
}

export function positionOf(days: readonly PlacePin[][], id: number): Position | null {
  const day = days.findIndex((places) => places.some((place) => place.id === id));
  const index = days[day]?.findIndex((place) => place.id === id) ?? -1;
  return index < 0 ? null : { day, index };
}

/** Puts a place there, wherever it was. The day after the last one is a new one. */
export function putPlace<P extends PlacePin>(
  days: readonly P[][],
  place: P,
  { day, index }: Position,
): P[][] {
  if (day > days.length) return [...days];
  const all = day === days.length ? [...days, []] : days;
  const others = all.map((places) => places.filter((other) => other.id !== place.id));
  others[day]?.splice(index, 0, place);
  return others;
}

/** One step earlier (-1) or later (1). The first and last of a day go on to the next day. */
export function nextPosition(
  days: readonly PlacePin[][],
  id: number,
  step: -1 | 1,
): Position | null {
  const from = positionOf(days, id);
  if (!from) return null;
  const { day, index } = from;
  if (days[day]?.[index + step]) return { day, index: index + step };
  const other = days[day + step];
  return other ? { day: day + step, index: step < 0 ? other.length : 0 } : null;
}

/**
 * Ends the day after its place number `last`, counted from 0. The rest goes to the next day when
 * that is empty, or else to a new one between them.
 */
export function splitDay<P>(days: readonly P[][], index: number, last: number): P[][] {
  const day = days[index] ?? [];
  const isNextFree = days[index + 1]?.length === 0;
  return [
    ...days.slice(0, index),
    day.slice(0, last + 1),
    day.slice(last + 1),
    ...days.slice(index + (isNextFree ? 2 : 1)),
  ];
}

/** Leaves the next day empty. */
export const joinNextDay = <P>(days: readonly P[][], index: number) =>
  days.map((day, i) =>
    i === index ? [...day, ...(days[i + 1] ?? [])] : i === index + 1 ? [] : day,
  );

/** Straight from place to place */
export const dayKm = (day: PlacePin[]) =>
  day.slice(1).reduce((sum, place, i) => sum + distanceKm(day[i] ?? place, place), 0);

const legs = (day: TripPlace[]) => day.slice(1).map((to, i) => [day[i] ?? to, to] as const);

/** The ways within a city together, measured by the widest of these cities */
function isFarInCities(day: TripPlace[]) {
  const inCities = legs(day).filter(([from, to]) => from.city === to.city);
  const km = inCities.reduce((sum, [from, to]) => sum + distanceKm(from, to), 0);
  return km > Math.max(0, ...inCities.map(([from]) => limitsOf(from.city).farKm));
}

const hasLongWay = (day: TripPlace[]) =>
  legs(day).some(([from, to]) => distanceKm(from, to) > DAY_TRIP_KM);

/** Why the day should be split, or null. The way to a city nearby and back is what a day trip is. */
export function splitHint(day: TripPlace[]): string | null {
  const isMany = day.length > MANY_STOPS;
  // Two places cannot be split any better, however far they are.
  const isFar = day.length > 2 && (isFarInCities(day) || hasLongWay(day));
  if (!isMany && !isFar) return null;
  const cause = !isMany
    ? '하루에 돌기엔 멀어요.'
    : isFar
      ? `하루에 ${day.length}곳은 많고 거리도 멀어요.`
      : `하루에 ${day.length}곳은 많아요.`;
  return `${cause} 이틀로 나눠 보세요.`;
}
