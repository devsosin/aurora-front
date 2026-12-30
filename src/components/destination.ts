import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useMemo } from 'react';
import { citiesQuery } from '../lib/api/queries';
import type { City } from '../lib/api/types';
import type { View } from '../lib/area';
import type { ListSearch } from '../lib/search';
import { citiesOfTrip } from '../lib/trip/cities';
import { currentTrip, getTrips } from '../lib/trip/store';

const KEY = 'aurora-city';
/** For a city of which no places are on the map */
export const CENTRE_ZOOM = 11;

/**
 * The city in the address: of the courses, and where the map starts. The list of
 * places follows the map, and takes the address along to the city that the map is in
 * (`components/area.ts`).
 */
export const useCity = (): string => useParams({ strict: false }).city ?? '';

/** Where the map is to be for a page of a city that has nothing of its own to show on it */
export function useCityView(city: string): View | null {
  const { data } = useQuery(citiesQuery);
  const found = data?.find((one) => one.city === city);
  const { lat, lng } = found ?? {};
  return useMemo(
    () => (lat === undefined || lng === undefined ? null : { lat, lng, zoom: CENTRE_ZOOM }),
    [lat, lng],
  );
}

/** Whether a city was opened in this browser before, not only through a link to a place in it */
export const hasOpenedCity = () => localStorage.getItem(KEY) !== null;

/** The one that was open last, or else one of the user's trip. Undefined on a first visit. */
export function lastCity(): string | undefined {
  try {
    const city = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
    if (city) return city;
  } catch {
    // Blocked storage
  }
  return citiesOfTrip(currentTrip(getTrips()))[0];
}

/** `isChosen`: also for the next visits, and not only until the tab is closed */
export function rememberCity(city: string, isChosen: boolean) {
  try {
    (isChosen ? localStorage : sessionStorage).setItem(KEY, city);
  } catch {
    // The next visit starts with the question where to go.
  }
}

const PAGES = { routes: '/city/$city/routes' } as const;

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
