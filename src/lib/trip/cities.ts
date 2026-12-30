import type { PlacePin } from '../api/types';
import { direction, distanceKm } from '../geo';
import { monthLabel } from './dates';
import type { Trip, TripPlace } from './types';

export interface CityCentre {
  city: string;
  lat: number;
  lng: number;
}

/** So far around its middle a place is surely in the city. Kyoto is 43 km from Osaka. */
const IN_CITY_KM = 20;
/** More cities than this make no name. */
const NAMED = 3;
/** Characters of a name */
export const MAX_NAME = 30;
export const NEW_TRIP = '새 일정';

/** Each once, in the order of the visit */
export const citiesOf = (places: readonly Pick<TripPlace, 'city'>[]) => [
  ...new Set(places.map((place) => place.city)),
];

export const cityList = (places: readonly Pick<TripPlace, 'city'>[]) => citiesOf(places).join(', ');

type Content = Pick<Trip, 'days' | 'places' | 'routes'>;
type Named = Content & Pick<Trip, 'id' | 'name' | 'date'>;

/** Of its places, or else of the courses in it */
export const citiesOfTrip = ({ days, places, routes }: Content) => {
  const cities = citiesOf([...days.flat(), ...places]);
  return cities.length > 0 ? cities : citiesOf(routes);
};

/** What a trip without a name goes by. "새 일정" while nothing is in it */
export function namedByCities(trip: Content) {
  const cities = citiesOfTrip(trip);
  if (cities.length === 0) return NEW_TRIP;
  return cities.length > NAMED
    ? `${cities.slice(0, NAMED - 1).join(', ')} 외 ${cities.length - NAMED + 1}개 도시`
    : cities.join(', ');
}

/**
 * What the user called it, or its cities. Of several through the same cities those with dates say
 * when they start: "2026년 4월 오사카". The second one that is still the same is "오사카 2".
 */
export function tripName(trip: Named, trips: readonly Named[] = []) {
  if (trip.name) return trip.name;
  const cities = namedByCities(trip);
  const same = trips.filter((other) => !other.name && namedByCities(other) === cities);
  const at = same.findIndex(({ id }) => id === trip.id);
  if (same.length < 2 || at < 0) return cities;
  const nameOf = ({ date }: Named) =>
    date && cities !== NEW_TRIP ? `${monthLabel(date)} ${cities}` : cities;
  const name = nameOf(trip);
  const before = same.slice(0, at).filter((other) => nameOf(other) === name).length;
  return before > 0 ? `${name} ${before + 1}` : name;
}

/** The courses of a city also stop in others, and do not say so: the middle of a city tells. */
export function cityAt(place: PlacePin, centres: readonly CityCentre[], open: string) {
  const [nearest] = centres
    .map((centre) => ({ city: centre.city, km: distanceKm(centre, place) }))
    .filter(({ km }) => km <= IN_CITY_KM)
    .sort((a, b) => a.km - b.km);
  return nearest?.city ?? open;
}

/**
 * For someone who has only the name: the city, or how far outside of the nearest one. The city that
 * a place is listed under can be the one that visitors come from.
 */
export function whereIs(place: TripPlace, centres: readonly CityCentre[]) {
  const nearest = [...centres].sort((a, b) => distanceKm(a, place) - distanceKm(b, place))[0];
  if (!nearest) return place.city;
  const km = distanceKm(nearest, place);
  if (km <= IN_CITY_KM) return nearest.city;
  return `${nearest.city}에서 ${direction(nearest, place)}으로 ${Math.round(km)}km`;
}
