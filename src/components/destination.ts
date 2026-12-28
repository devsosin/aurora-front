import { useParams } from '@tanstack/react-router';
import type { City } from '../lib/api/types';
import type { ListSearch } from '../lib/search';
import { citiesOf } from '../lib/trip/cities';
import { currentTrip, getTrips } from '../lib/trip/store';

const KEY = 'aurora-city';

/**
 * The city in the address: of the courses and what is saved, and where the map starts. The list of
 * places follows the map, and takes the address along to the city that the map is in
 * (`components/area.ts`).
 */
export const useCity = (): string => useParams({ strict: false }).city ?? '';

/** The one that was open last, or else one of the user's trip. Undefined on a first visit. */
export function lastCity(): string | undefined {
  try {
    const city = localStorage.getItem(KEY);
    if (city) return city;
  } catch {
    // Blocked storage
  }
  return citiesOf(currentTrip(getTrips()).days.flat())[0];
}

export function rememberCity(city: string) {
  try {
    localStorage.setItem(KEY, city);
  } catch {
    // The next visit starts with the question where to go.
  }
}

const PAGES = { routes: '/city/$city/routes', saved: '/city/$city/saved' } as const;

/**
 * The same page in another city, seen as a whole. It keeps what was chosen, as moving the map does. A
 * name that was searched and a duration belong to the city that was left.
 */
export const cityLink = (city: City, search: ListSearch) => ({
  to: search.page ? PAGES[search.page] : ('/city/$city' as const),
  params: { city: city.city },
  search: {
    theme: search.theme,
    view: search.view,
    season: search.season,
    with: search.with,
    topic: search.topic,
  } satisfies ListSearch,
});
