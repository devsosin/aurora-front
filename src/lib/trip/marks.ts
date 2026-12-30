// How a place shows that it is in a trip: in colour only for the one that is planned now. Places of
// the others get a few grey words, and can be added again.
import { isPast } from './dates';
import { isInTrip } from './move';
import type { Trip, TripData } from './types';

/** A trip that is over is not planned any more, unless the user goes on with it. */
export const isPlanned = (trip: Trip, now?: string) =>
  !isPast(trip, now) || trip.afterEnd === 'goes on';

/** Those whose places are marked in grey */
export const otherTrips = ({ trips, currentId }: TripData, now?: string) =>
  trips.filter((trip) => trip.id !== currentId || !isPlanned(trip, now));

/** That have the place. Those that are still to come first */
export const othersWith = (data: TripData, id: number, now?: string) =>
  otherTrips(data, now)
    .filter((trip) => isInTrip(trip, id))
    .sort((a, b) => Number(isPast(a, now)) - Number(isPast(b, now)));

const wordFor = (trip: Trip, now?: string) =>
  isPast(trip, now) ? '지난 일정에 담은 곳' : '다른 일정에 담은 곳';

/** By place ID: what a list and the map say. Not of places that the planned trip has too */
export function otherMarks(data: TripData, now?: string): ReadonlyMap<number, string> {
  const own = data.trips.find((trip) => trip.id === data.currentId);
  const marks = new Map<number, string>();
  for (const trip of otherTrips(data, now)) {
    for (const { id } of [...trip.days.flat(), ...trip.places]) {
      if (own && isPlanned(own, now) && isInTrip(own, id)) continue;
      if (!marks.has(id) || !isPast(trip, now)) marks.set(id, wordFor(trip, now));
    }
  }
  return marks;
}

const placesOf = ({ days, places }: Trip) => [...days.flat(), ...places];

/**
 * To take places over from: the latest trip through one of the same cities, or any while this one is
 * empty. Those that are over come first.
 */
export function sourceFor(data: TripData, open: Trip, now?: string): Trip | undefined {
  if (!isPlanned(open, now)) return undefined;
  const cities = new Set(placesOf(open).map(({ city }) => city));
  return otherTrips(data, now)
    .filter(
      (trip) =>
        (cities.size === 0 || placesOf(trip).some(({ city }) => cities.has(city))) &&
        newPlaces(trip, open).length > 0,
    )
    .sort((a, b) => Number(isPast(b, now)) - Number(isPast(a, now)) || b.opened - a.opened)[0];
}

/** What `from` has and `to` has not */
export const newPlaces = (from: Trip, to: Trip) =>
  placesOf(from).filter(({ id }) => !isInTrip(to, id));
