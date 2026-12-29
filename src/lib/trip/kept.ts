// What the user keeps, seen from the current trip: on its days, or without a day ("날짜 미정").
import { countLabel } from '../words';
import { citiesOf } from './cities';
import { hasPlace } from './days';
import { currentTrip } from './store';
import type { SavedPlace, TripData } from './types';

/** All trips share them. One that is on a day of the current trip shows only there. */
export const undatedOf = (data: TripData): SavedPlace[] => {
  const { days } = currentTrip(data);
  return data.places.filter(({ id }) => !hasPlace(days, id));
};

export const placeCount = (data: TripData) =>
  currentTrip(data).days.flat().length + undatedOf(data).length;

/** A trip that lost its places and has no name is nothing to come back to. */
export const hasKept = ({ trips, places, routes }: TripData) =>
  places.length + routes.length > 0 || trips.some(({ days, name }) => days.length > 0 || name);

/** "3일, 14곳", "3곳" while no day is known, or the courses. Empty without any of them */
export function keptLabel(data: TripData) {
  const { days } = currentTrip(data);
  const count = placeCount(data);
  if (days.length > 0) return countLabel(days, count);
  if (count > 0) return `${count}곳`;
  return data.routes.length > 0 ? `여행 코스 ${data.routes.length}개` : '';
}

/**
 * Those that may go with this trip: of its cities, and of the city that is open. When there are none
 * and the trip has no day yet, all of them, or the list would have nothing but a fold.
 */
export function splitUndated(data: TripData, openCity: string) {
  const all = undatedOf(data);
  const { days } = currentTrip(data);
  const cities = new Set([...citiesOf(days.flat()), openCity]);
  const near = all.filter(({ city }) => cities.has(city));
  if (near.length === 0 && days.length === 0) return { near: all, far: [] };
  return { near, far: all.filter(({ city }) => !cities.has(city)) };
}
