import type { PlacePin } from '../api/types';
import { direction, distanceKm } from '../geo';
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

/** Each once, in the order of the visit */
export const citiesOf = (places: readonly Pick<TripPlace, 'city'>[]) => [
  ...new Set(places.map((place) => place.city)),
];

export const cityList = (places: readonly Pick<TripPlace, 'city'>[]) => citiesOf(places).join(', ');

/** What the user called it, or its cities */
export function tripName({ name, days }: Pick<Trip, 'name' | 'days'>) {
  const cities = citiesOf(days.flat());
  if (name) return name;
  if (cities.length === 0) return '새 일정';
  return cities.length > NAMED
    ? `${cities.slice(0, NAMED - 1).join(', ')} 외 ${cities.length - NAMED + 1}개 도시`
    : cities.join(', ');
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
