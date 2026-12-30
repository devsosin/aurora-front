// What the user keeps in a trip: on its days, or without a day ("날짜 미정").
import { countLabel } from '../words';
import type { Trip, TripData } from './types';

type Content = Pick<Trip, 'days' | 'places' | 'routes'>;

/** Places that have a day. Days alone can be neither shared nor checked. */
export const datedCount = ({ days }: Pick<Trip, 'days'>) => days.flat().length;

export const placeCount = ({ days, places }: Content) => days.flat().length + places.length;

export const isEmpty = (trip: Content) => placeCount(trip) + trip.routes.length === 0;

/** Something to come back to */
export const isKept = (trip: Trip) => !isEmpty(trip) || trip.name !== '' || trip.date !== '';

export const hasKept = ({ trips }: TripData) => trips.some(isKept);

/**
 * More than one trip to choose from: only then they need names and a list. A new one counts before it
 * has a place.
 */
export const hasSeveral = ({ trips, currentId }: TripData) =>
  trips.length > (currentId === '' ? 0 : 1);

/** "3일, 14곳", "3곳" while no day is known, or the courses. Empty without any of them */
export function keptLabel(trip: Content) {
  const count = placeCount(trip);
  if (count > 0) return trip.days.length > 0 ? countLabel(trip.days, count) : `${count}곳`;
  return trip.routes.length > 0 ? `여행 코스 ${trip.routes.length}개` : '';
}
