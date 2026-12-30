import { useQueries } from '@tanstack/react-query';
import { isNotFound } from '../../lib/api/client';
import { placeQuery, popularQuery } from '../../lib/api/queries';
import type { PickedPlace, PlaceDetail } from '../../lib/api/types';
import { toPin, withoutEmpty } from '../../lib/trip/days';
import { citiesOf } from '../../lib/trip/cities';
import type { SharedStop, SharedTrip } from '../../lib/trip/link';
import type { TripPlace } from '../../lib/trip/types';

/** A place of a shared route as it is now */
export interface SharedPlace {
  pin: TripPlace;
  authorCount: number;
  /** The line written for it, or what a review says: nothing can be chosen here */
  reason?: string;
}

type Found = SharedPlace | 'gone' | 'failed';

export interface SharedRoute {
  /** A day is empty only in a trip with dates. A place is in it once */
  days: SharedPlace[][];
  /** By the ID that the place has now */
  notes: Record<string, string>;
  /** Places that are no longer there */
  gone: number;
  /** Places that did not load */
  failed: number;
}

const fromPicked = (place: PickedPlace, city: string): SharedPlace => ({
  pin: { ...toPin(place), city },
  authorCount: place.authorCount,
  reason: place.line ?? place.reason?.text,
});

const fromDetail = (place: PlaceDetail, city: string): SharedPlace => ({
  pin: { ...toPin(place), city: place.inCity?.city ?? city },
  authorCount: place.inCity?.authorCount ?? place.authorCount,
  reason: place.line ?? place.reasons[0]?.text,
});

/** Two requests each: a link that names more cities gets their places one by one. */
const MAX_LISTS = 10;

/** What the API knows today about the places of the link: some were merged or removed since. */
export function useSharedRoute(trip: SharedTrip) {
  const stops = trip.days.flat();
  const lists = useQueries({
    queries: citiesOf(stops).slice(0, MAX_LISTS).map(popularQuery),
    combine: (results) => {
      // A city without a list has none of the places. That is an answer too.
      const failed = results.filter(({ error }) => error && !isNotFound(error));
      return {
        isPending: results.some((result) => result.isPending),
        isUnknown: results.every(({ error }) => isNotFound(error)),
        isError: failed.length > 0,
        places: results.map(({ data }) => data ?? []),
        retry: () => {
          for (const result of failed) void result.refetch();
        },
      };
    },
  });
  const known = new Map(
    citiesOf(stops).flatMap((city, i) =>
      (lists.places[i] ?? []).map((place) => [place.id, fromPicked(place, city)] as const),
    ),
  );
  const isListed = !lists.isPending && !lists.isError && !lists.isUnknown;
  const others = isListed ? stops.filter(({ id }) => !known.has(id)) : [];
  const details = useQueries({
    queries: others.map(({ id }) => placeQuery(id, undefined)),
    combine: (results) => ({
      isPending: results.some((result) => result.isPending),
      isFetching: results.some((result) => result.isFetching),
      found: results.map(({ data, error }, i): Found =>
        data ? fromDetail(data, others[i]?.city ?? '') : isNotFound(error) ? 'gone' : 'failed',
      ),
      retry: () => {
        for (const result of results) {
          if (result.isError && !isNotFound(result.error)) void result.refetch();
        }
      },
    }),
  });

  const asked = new Map(others.map(({ id }, i) => [id, details.found[i]]));
  return {
    lists,
    isPending: details.isPending,
    isRetrying: details.isFetching,
    retry: details.retry,
    route: joinPlaces(trip, (id) => known.get(id) ?? asked.get(id) ?? 'failed'),
  };
}

export function joinPlaces(trip: SharedTrip, find: (id: number) => Found): SharedRoute {
  const notes: Record<string, string> = {};
  const seen = new Set<number>();
  let gone = 0;
  let failed = 0;
  const days = trip.days.map((day) =>
    day.flatMap(({ id: oldId }: SharedStop) => {
      const place = find(oldId);
      if (place === 'gone') gone++;
      if (place === 'failed') failed++;
      if (typeof place === 'string') return [];
      const { id } = place.pin;
      const note = trip.notes[oldId];
      if (note) notes[id] = notes[id] ? `${notes[id]}\n${note}` : note;
      // Two places of the link can be one by now.
      if (seen.has(id)) return [];
      seen.add(id);
      return [place];
    }),
  );
  // Dates belong to their days: one that has lost its places keeps the others on theirs.
  return { days: trip.date ? days : withoutEmpty(days), notes, gone, failed };
}
