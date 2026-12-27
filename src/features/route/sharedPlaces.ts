import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { isNotFound } from '../../lib/api/client';
import { placeQuery, popularQuery } from '../../lib/api/queries';
import type { PickedPlace, PlaceDetail, PlacePin } from '../../lib/api/types';
import { toPin } from '../../lib/trip/days';
import type { SharedTrip } from '../../lib/trip/link';

/** A place of a shared route as it is now */
export interface SharedPlace {
  pin: PlacePin;
  authorCount: number;
  /** The line written for it, or what a review says: nothing can be chosen here */
  reason?: string;
}

type Found = SharedPlace | 'gone' | 'failed';

export interface SharedRoute {
  /** No day is empty. A place is in it once */
  days: SharedPlace[][];
  /** By the ID that the place has now */
  notes: Record<string, string>;
  /** Places that are no longer there */
  gone: number;
  /** Places that did not load */
  failed: number;
}

const fromPicked = (place: PickedPlace): SharedPlace => ({
  pin: toPin(place),
  authorCount: place.authorCount,
  reason: place.line ?? place.reason?.text,
});

const fromDetail = (place: PlaceDetail): SharedPlace => ({
  pin: toPin(place),
  authorCount: place.inCity?.authorCount ?? place.authorCount,
  reason: place.line ?? place.reasons[0]?.text,
});

/** What the API knows today about the places of the link: some were merged or removed since. */
export function useSharedRoute(city: string, trip: SharedTrip) {
  const popular = useQuery(popularQuery(city));
  const known = useMemo(
    () => new Map(popular.data?.map((place) => [place.id, fromPicked(place)])),
    [popular.data],
  );
  const others = popular.data ? trip.days.flat().filter((id) => !known.has(id)) : [];
  const details = useQueries({
    queries: others.map((id) => placeQuery(id, undefined)),
    combine: (results) => ({
      isPending: results.some((result) => result.isPending),
      isFetching: results.some((result) => result.isFetching),
      found: results.map(({ data, error }): Found =>
        data ? fromDetail(data) : isNotFound(error) ? 'gone' : 'failed',
      ),
      retry: () => {
        for (const result of results) {
          if (result.isError && !isNotFound(result.error)) void result.refetch();
        }
      },
    }),
  });

  const asked = new Map(others.map((id, i) => [id, details.found[i]]));
  return {
    popular,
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
    day.flatMap((oldId) => {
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
  return { days: days.filter((day) => day.length > 0), notes, gone, failed };
}
