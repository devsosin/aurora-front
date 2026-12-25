import { useSyncExternalStore } from 'react';
import { loadTrips, saveTrips, watchTrips } from './storage';
import type { Trip, TripData } from './types';
import { EMPTY_TRIP } from './types';

let data = loadTrips();
const listeners = new Set<() => void>();

function set(next: TripData) {
  data = next;
  listeners.forEach((listener) => {
    listener();
  });
}

watchTrips(() => {
  set(loadTrips());
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getTrips = () => data;

export const tripOf = (of: TripData, city: string): Trip =>
  (Object.hasOwn(of.trips, city) && of.trips[city]) || EMPTY_TRIP;

/** False when the change lasts only until the page is closed. */
export function updateTrips(change: Partial<TripData>): boolean {
  set({ ...data, ...change });
  return saveTrips(data);
}

export function updateTrip(city: string, change: Partial<Trip>): boolean {
  const trip = { ...tripOf(data, city), ...change };
  const ids = new Set(trip.days.flat().map((place) => String(place.id)));
  const notes = Object.fromEntries(Object.entries(trip.notes).filter(([id]) => ids.has(id)));
  return updateTrips({ trips: { ...data.trips, [city]: { ...trip, notes } } });
}

export const useTrips = () => useSyncExternalStore(subscribe, getTrips);
export const useTrip = (city: string) => tripOf(useTrips(), city);
