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

/** One step earlier (-1) or later (1). The first and last of a day go on to the next day. */
export function movePlace<P extends PlacePin>(
  days: readonly P[][],
  id: number,
  step: -1 | 1,
): P[][] {
  const next = days.map((day) => [...day]);
  const at = next.findIndex((day) => day.some((place) => place.id === id));
  const day = next[at];
  if (!day) return next;
  const from = day.findIndex((place) => place.id === id);
  const neighbour = day[from + step];
  const otherDay = next[at + step];
  const [place] = day.slice(from, from + 1);
  if (!place) return next;
  if (neighbour) {
    day[from] = neighbour;
    day[from + step] = place;
  } else if (otherDay) {
    day.splice(from, 1);
    if (step < 0) otherDay.push(place);
    else otherDay.unshift(place);
  }
  return withoutEmpty(next);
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
