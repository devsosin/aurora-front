import { useSyncExternalStore } from 'react';
import { loadTrips, newId, saveTrips, watchTrips } from './storage';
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

export const currentTrip = (of: TripData): Trip =>
  of.trips.find((trip) => trip.id === of.currentId) ?? EMPTY_TRIP;

/** False when the change lasts only until the page is closed. */
export function updateTrips(change: Partial<TripData>): boolean {
  const next = { ...data, ...change };
  // A trip that lost its places goes when it is left, unless it has a name.
  const trips = next.trips.filter(
    (trip) => trip.days.length > 0 || trip.name || trip.id === next.currentId,
  );
  set({ ...next, trips });
  return saveTrips(data);
}

/**
 * Changes a trip and makes it the current one. `EMPTY_TRIP` becomes a new one. `places`: what is left
 * without a day by the same change.
 */
export function updateTrip(
  change: Partial<Trip>,
  of = currentTrip(data),
  places = data.places,
): boolean {
  const trip = { ...of, ...change, id: of.id || newId() };
  const ids = new Set(trip.days.flat().map((place) => String(place.id)));
  trip.notes = Object.fromEntries(Object.entries(trip.notes).filter(([id]) => ids.has(id)));
  const trips = data.trips.some(({ id }) => id === trip.id)
    ? data.trips.map((other) => (other.id === trip.id ? trip : other))
    : [...data.trips, trip];
  return updateTrips({ trips, currentId: trip.id, places });
}

export const useTrips = () => useSyncExternalStore(subscribe, getTrips);
/** The current one */
export const useTrip = () => currentTrip(useTrips());
