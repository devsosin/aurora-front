import type { PlacePin } from '../api/types';
import { distanceKm } from '../geo';
import type { TripPlace } from './types';

/** Within the cities of a day */
const FAR_KM = 40;
/** Straight. Day trips go up to about 130 km; more than this between two places is another trip. */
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

const withoutEmpty = <P>(days: readonly P[][]) => days.filter((day) => day.length > 0);

/** At the end of the last day */
export function addPlace<P extends PlacePin>(days: readonly P[][], place: P): P[][] {
  if (hasPlace(days, place.id)) return [...days];
  return [...days.slice(0, -1), [...(days.at(-1) ?? []), place]];
}

export const removePlace = <P extends PlacePin>(days: readonly P[][], id: number) =>
  withoutEmpty(days.map((day) => day.filter((place) => place.id !== id)));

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

/**
 * Puts a place there, wherever it was. The day after the last one is a new one, and a day that loses
 * its only place goes.
 */
export function putPlace<P extends PlacePin>(
  days: readonly P[][],
  place: P,
  { day, index }: Position,
): P[][] {
  if (day > days.length) return [...days];
  const others = [...days, []].map((places) => places.filter((other) => other.id !== place.id));
  others[day]?.splice(index, 0, place);
  return withoutEmpty(others);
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

/** Ends the day after its place number `last`, counted from 0. */
export const splitDay = <P>(days: readonly P[][], index: number, last: number) =>
  withoutEmpty(
    days.flatMap((day, i) => (i === index ? [day.slice(0, last + 1), day.slice(last + 1)] : [day])),
  );

export const joinNextDay = <P>(days: readonly P[][], index: number) =>
  withoutEmpty(
    days.map((day, i) =>
      i === index ? [...day, ...(days[i + 1] ?? [])] : i === index + 1 ? [] : day,
    ),
  );

/** Straight from place to place */
export const dayKm = (day: PlacePin[]) =>
  day.slice(1).reduce((sum, place, i) => sum + distanceKm(day[i] ?? place, place), 0);

const legs = (day: TripPlace[]) => day.slice(1).map((to, i) => [day[i] ?? to, to] as const);

const kmInCities = (day: TripPlace[]) =>
  legs(day)
    .filter(([from, to]) => from.city === to.city)
    .reduce((sum, [from, to]) => sum + distanceKm(from, to), 0);

const hasLongWay = (day: TripPlace[]) =>
  legs(day).some(([from, to]) => distanceKm(from, to) > DAY_TRIP_KM);

/** Far from every place of the trip: it probably belongs to another one. */
export const isFarFrom = (days: readonly PlacePin[][], place: PlacePin) =>
  days.length > 0 && days.flat().every((other) => distanceKm(other, place) > DAY_TRIP_KM);

/** Why the day should be split, or null. The way to a city nearby and back is what a day trip is. */
export function splitHint(day: TripPlace[]): string | null {
  const isMany = day.length > MANY_STOPS;
  // Two places cannot be split any better, however far they are.
  const isFar = day.length > 2 && (kmInCities(day) > FAR_KM || hasLongWay(day));
  if (!isMany && !isFar) return null;
  const cause = !isMany
    ? '하루에 돌기엔 멀어요.'
    : isFar
      ? `하루에 ${day.length}곳은 많고 거리도 멀어요.`
      : `하루에 ${day.length}곳은 많아요.`;
  return `${cause} 이틀로 나눠 보세요.`;
}
