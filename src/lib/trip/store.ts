import { useSyncExternalStore } from 'react';
import { isKept } from './kept';
import { undone } from './merge';
import { withTrip } from './move';
import {
  hashOf,
  loadTrips,
  newId,
  readAccount,
  saveTrips,
  shownAccount,
  watchTrips,
} from './storage';
import type { Trip, TripData } from './types';
import { EMPTY_TRIP } from './types';

let data = loadTrips();
let account = readAccount();
const listeners = new Set<() => void>();

function set(next: TripData) {
  data = next;
  listeners.forEach((listener) => {
    listener();
  });
}

const accountListeners = new Set<() => void>();

/** Called at once when this browser gets another account, or none any more. */
export const onAccountChange = (listener: () => void) => {
  accountListeners.add(listener);
};

watchTrips(() => {
  const next = readAccount();
  const isOther = next?.accountId !== account?.accountId;
  // The same object as long as nothing changes, for React
  if (JSON.stringify(next) !== JSON.stringify(account)) account = next;
  if (isOther) {
    accountListeners.forEach((listener) => {
      listener();
    });
  }
  set(loadTrips());
});

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getTrips = () => data;

export const currentTrip = (of: TripData): Trip =>
  of.trips.find((trip) => trip.id === of.currentId) ?? EMPTY_TRIP;

/** False when the change lasts only until the page is closed. */
export function updateTrips(change: Partial<TripData>): boolean {
  const next = { ...data, ...change };
  // A trip that lost its places goes when it is left, unless something was written about it.
  const trips = next.trips.filter((trip) => isKept(trip) || trip.id === next.currentId);
  set({ ...next, trips });
  return saveTrips(data);
}

/**
 * Right after a change: how to go back to the trips before it. In an account other trips may have
 * come since, and nothing of one account goes into another one or to the device.
 */
export function undoTo(old: TripData): () => void {
  const done = data;
  const place = shownAccount();
  return () => {
    if (shownAccount() !== place) return;
    updateTrips(place === null ? old : undone(old, done, data, hashOf));
  };
}

/** Changes a trip and makes it the current one. `EMPTY_TRIP` becomes a new one. */
export function updateTrip(change: Partial<Trip>, of = currentTrip(data)): boolean {
  const isOpened = of.id !== data.currentId || of.id === '';
  const trip = {
    ...of,
    ...change,
    id: of.id || newId(),
    ...(isOpened && { opened: Date.now() }),
  };
  return updateTrips({ trips: withTrip(data.trips, trip), currentId: trip.id });
}

export const useTrips = () => useSyncExternalStore(subscribe, getTrips);
/** The current one */
export const useTrip = () => currentTrip(useTrips());

/**
 * The account as the storage has it now. A change in another tab does not reach the rest of the
 * page while a window is open, so a window asks here.
 */
export const useStoredAccountId = () =>
  useSyncExternalStore(subscribeStored, () => readAccount()?.accountId);

function subscribeStored(listener: () => void) {
  const unsubscribe = subscribe(listener);
  window.addEventListener('storage', listener);
  return () => {
    unsubscribe();
    window.removeEventListener('storage', listener);
  };
}

/** Null: nobody has logged in here. With `isLoggedIn: false` the login has ended by itself. */
export const useAccount = () => useSyncExternalStore(subscribe, () => account);
