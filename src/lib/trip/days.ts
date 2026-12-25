import type { PlacePin } from '../api/types';
import { distanceKm } from '../geo';

type Days = readonly PlacePin[][];

const FAR_KM = 40;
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

export const hasPlace = (days: Days, id: number) =>
  days.some((day) => day.some((p) => p.id === id));

const withoutEmpty = (days: Days) => days.filter((day) => day.length > 0);

/** At the end of the last day */
export function addPlace(days: Days, place: PlacePin): PlacePin[][] {
  if (hasPlace(days, place.id)) return [...days];
  return [...days.slice(0, -1), [...(days.at(-1) ?? []), toPin(place)]];
}

export const removePlace = (days: Days, id: number) =>
  withoutEmpty(days.map((day) => day.filter((place) => place.id !== id)));

/** One step earlier (-1) or later (1). The first and last of a day go on to the next day. */
export function movePlace(days: Days, id: number, step: -1 | 1): PlacePin[][] {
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
export const splitDay = (days: Days, index: number, last: number) =>
  withoutEmpty(
    days.flatMap((day, i) => (i === index ? [day.slice(0, last + 1), day.slice(last + 1)] : [day])),
  );

export const joinNextDay = (days: Days, index: number) =>
  withoutEmpty(
    days.map((day, i) =>
      i === index ? [...day, ...(days[i + 1] ?? [])] : i === index + 1 ? [] : day,
    ),
  );

/** Straight from place to place */
export const dayKm = (day: PlacePin[]) =>
  day.slice(1).reduce((sum, place, i) => sum + distanceKm(day[i] ?? place, place), 0);

/** Why the day should be split, or null */
export function splitHint(day: PlacePin[]): string | null {
  const isMany = day.length > MANY_STOPS;
  // Two places cannot be split any better, however far they are.
  const isFar = day.length > 2 && dayKm(day) > FAR_KM;
  if (!isMany && !isFar) return null;
  const cause = !isMany
    ? '하루에 돌기엔 멀어요.'
    : isFar
      ? `하루에 ${day.length}곳은 많고 거리도 멀어요.`
      : `하루에 ${day.length}곳은 많아요.`;
  return `${cause} 중간에서 날을 나눠 보세요.`;
}
