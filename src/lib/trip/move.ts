// Between trips. Nothing here is kept: `store.ts` does that.
import { hasPlace, positionOf, removePlace, toPin } from './days';
import type { SavedPlace, TravellerRoute, Trip, TripPlace } from './types';

export const withTrip = (trips: readonly Trip[], trip: Trip) =>
  trips.some(({ id }) => id === trip.id)
    ? trips.map((other) => (other.id === trip.id ? trip : other))
    : [...trips, trip];

export const toTripPlace = (place: TripPlace): TripPlace => ({ ...toPin(place), city: place.city });

export const isInTrip = ({ days, places }: Pick<Trip, 'days' | 'places'>, id: number) =>
  hasPlace(days, id) || places.some((place) => place.id === id);

/** Both, when they say different things */
export const joinNotes = (a = '', b = '') =>
  !a || a.includes(b) ? a || b : !b || b.includes(a) ? b : `${a}\n${b}`;

const withoutNote = (notes: Trip['notes'], id: number) =>
  Object.fromEntries(Object.entries(notes).filter(([key]) => key !== String(id)));

/** The place as it waits for a day, wherever it is in the trip */
export function findPlace(trip: Trip, id: number): SavedPlace | undefined {
  const waiting = trip.places.find((place) => place.id === id);
  if (waiting) return waiting;
  const at = positionOf(trip.days, id);
  const place = at && trip.days[at.day]?.[at.index];
  const note = trip.notes[id];
  return place ? { authorCount: 0, reason: null, ...place, ...(note && { note }) } : undefined;
}

export function takeOut(trip: Trip, id: number): Trip {
  return {
    ...trip,
    days: removePlace(trip.days, id),
    places: trip.places.filter((place) => place.id !== id),
    notes: withoutNote(trip.notes, id),
  };
}

/** Without a day. One that is there already stays where it is, and gets the note. */
export function putIn(trip: Trip, place: SavedPlace): Trip {
  if (hasPlace(trip.days, place.id)) {
    const note = joinNotes(trip.notes[place.id], place.note);
    return note ? { ...trip, notes: { ...trip.notes, [place.id]: note } } : trip;
  }
  const own = trip.places.find(({ id }) => id === place.id);
  if (!own) return { ...trip, places: [...trip.places, place] };
  const note = joinNotes(own.note, place.note);
  return {
    ...trip,
    places: trip.places.map((other) => (other === own && note ? { ...own, note } : other)),
  };
}

export const putRouteIn = (trip: Trip, route: TravellerRoute): Trip =>
  trip.routes.some(({ articleId }) => articleId === route.articleId)
    ? trip
    : { ...trip, routes: [...trip.routes, route] };

export const takeRouteOut = (trip: Trip, { articleId }: TravellerRoute): Trip => ({
  ...trip,
  routes: trip.routes.filter((route) => route.articleId !== articleId),
});

/**
 * Gives a trip these days. What is new on them no longer waits for a day, and its note goes along.
 * Notes of what is no longer on a day go.
 */
export function withDays(trip: Trip, days: TripPlace[][]): Trip {
  const notes = new Map(Object.entries(trip.notes));
  for (const { id, note } of trip.places) {
    if (note && hasPlace(days, id)) notes.set(String(id), joinNotes(trip.notes[id], note));
  }
  return {
    ...trip,
    days,
    places: trip.places.filter(({ id }) => !hasPlace(days, id)),
    notes: Object.fromEntries([...notes].filter(([id]) => hasPlace(days, Number(id)))),
  };
}

/** As the last day of `to`, without the places that have a day there. Notes come along. */
export function putDayIn(to: Trip, from: Trip, day: readonly TripPlace[]) {
  const added = day.filter(({ id }) => !hasPlace(to.days, id));
  const next = withDays(to, added.length > 0 ? [...to.days, added] : to.days);
  const notes = day.flatMap(({ id }) => {
    const note = joinNotes(next.notes[id], from.notes[id]);
    return note ? [[id, note] as const] : [];
  });
  return {
    trip: { ...next, notes: { ...next.notes, ...Object.fromEntries(notes) } },
    added: added.length,
  };
}
