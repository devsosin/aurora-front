import { citiesOf } from './cities';
import { isPast } from './dates';
import { hasPlace } from './days';
import { isEmpty } from './kept';
import { putIn, putRouteIn, withTrip } from './move';
import type { SavedPlace, TravellerRoute, Trip, TripData } from './types';
import { EMPTY_TRIP } from './types';

/** In version 2 all trips had the same places without a day, and the same courses. */
export interface Version2 extends TripData {
  places: SavedPlace[];
  routes: TravellerRoute[];
}

/** What went into which trips, to be told */
export interface Moved {
  hasPlaces: boolean;
  hasRoutes: boolean;
  tripIds: string[];
}

/**
 * Gives each of them to the trip that has places in its city: the open one, else the latest. All that
 * are left stay together, as one trip can lead through many cities: in the only trip, in the only one
 * that is empty, or in a new one.
 */
export function fromVersion2(
  { trips: old, currentId: openId, places, routes }: Version2,
  newId: () => string,
  today: string,
): { data: TripData; moved: Moved | null } {
  // The order of their start is all that is known of when they were open.
  let trips = old.map((trip, i): Trip => ({
    ...trip,
    opened: trip.id === openId ? old.length + 1 : i + 1,
  }));
  let currentId = openId;
  const latest = trips.toSorted((a, b) => b.opened - a.opened);
  const [coming, past] = [false, true].map((isOver) =>
    latest.filter((trip) => isPast(trip, today) === isOver),
  );
  const candidates = [
    ...latest.filter(({ id }) => id === openId),
    ...(coming ?? []),
    ...(past ?? []),
  ];
  const isOnly = old.length === 1 && openId !== '';
  const homeOf = (city: string, placeId?: number) => {
    if (isOnly) return openId;
    return candidates.find(
      (trip) =>
        citiesOf(trip.days.flat()).includes(city) &&
        // One was there already, and kept the place for another time.
        !(placeId && past?.includes(trip) && hasPlace(trip.days, placeId)),
    )?.id;
  };

  const homes = new Set<string>();
  const put = (id: string, change: (trip: Trip) => Trip) => {
    trips = trips.map((trip) => (trip.id === id ? change(trip) : trip));
  };
  const open = trips.find(({ id }) => id === openId);
  // On a day of the open trip a place was not shown again. Only its note may be new.
  const isShown = ({ id }: SavedPlace) => !open || !hasPlace(open.days, id);
  const left: Pick<Version2, 'places' | 'routes'> = { places: [], routes: [] };
  for (const place of places) {
    if (!isShown(place)) {
      put(openId, (trip) => putIn(trip, place));
      continue;
    }
    const home = homeOf(place.city, place.id);
    if (!home) left.places.push(place);
    else {
      homes.add(home);
      put(home, (trip) => putIn(trip, place));
    }
  }
  for (const route of routes) {
    const home = homeOf(route.city);
    if (!home) left.routes.push(route);
    else {
      homes.add(home);
      put(home, (trip) => putRouteIn(trip, route));
    }
  }

  if (left.places.length + left.routes.length > 0) {
    // Without an ID the open one is a new trip, which is empty too.
    const [only, another] = trips.filter(isEmpty);
    let home = openId && !another ? only?.id : undefined;
    if (!home) {
      home = newId();
      trips = withTrip(trips, { ...EMPTY_TRIP, id: home, opened: trips.length + 2 });
      if (!openId) currentId = home;
    }
    homes.add(home);
    put(home, (trip) => left.routes.reduce(putRouteIn, left.places.reduce(putIn, trip)));
  }

  const hasPlaces = places.some(isShown);
  const isTold = trips.length > 1 && (hasPlaces || routes.length > 0);
  return {
    data: { trips, currentId },
    moved: isTold ? { hasPlaces, hasRoutes: routes.length > 0, tripIds: [...homes] } : null,
  };
}
