import type { MapPickedPlace, PickedPlace } from './api/types';

/**
 * The places of the map with the day trips of a city among them. The API counts a day trip to the
 * area that it is in, so the places around the city come without it. `picks` are the lists of the
 * city itself, in their order: a day trip follows the place that it follows there. `isWhole`: the
 * map looks at the city as a whole. Otherwise only those that it shows anyway are marked.
 */
export function withDayTrips(
  places: MapPickedPlace[],
  picks: PickedPlace[],
  city: string,
  isWhole: boolean,
): MapPickedPlace[] {
  const trips = new Map(picks.flatMap((pick) => (pick.dayTrip ? [[pick.id, pick] as const] : [])));
  if (trips.size === 0) return places;
  // It is listed for this city, also when it is in another one: to open it is not to go there.
  const all = places.map((place) => {
    const dayTrip = trips.get(place.id)?.dayTrip;
    return dayTrip ? { ...place, city, dayTrip } : place;
  });
  if (!isWhole) return all;
  let last = -1;
  for (const pick of picks) {
    const index = all.findIndex(({ id }) => id === pick.id);
    if (index >= 0) last = index;
    else if (pick.dayTrip) all.splice(++last, 0, { ...pick, city });
  }
  return all;
}
