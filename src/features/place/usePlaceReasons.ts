import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { REASONS_PER_PAGE, getReasons } from '../../lib/api/queries';
import type { Companion, PlaceDetail } from '../../lib/api/types';
import { inServerOrder, isPaged, lastPage, warningsOf } from './reasons';

/** The reasons of a place page by page, whether the server has pages of them or not. */
export function usePlaceReasons(place: PlaceDetail, companion?: Companion) {
  const paged = isPaged(place);
  const total = paged ? place.reasonCount : place.reasons.length;
  const ordered = useMemo(
    () => (paged ? place.reasons : inServerOrder(place.reasons, companion)),
    [paged, place.reasons, companion],
  );

  const [localPages, setLocalPages] = useState(1);
  const [wantsMore, setWantsMore] = useState(false);
  const more = useInfiniteQuery({
    queryKey: ['reasons', place.id, companion ?? null],
    queryFn: ({ pageParam, signal }) =>
      getReasons(place.id, { companion, page: pageParam, pageSize: REASONS_PER_PAGE }, signal),
    initialPageParam: 1, // The place itself has page 0.
    getNextPageParam: (last, _pages, page) => (last.hasMore ? page + 1 : undefined),
    enabled: paged && wantsMore,
  });

  const end = lastPage(total);
  const tail = useQuery({
    queryKey: ['reasons-end', place.id, total],
    queryFn: ({ signal }) => getReasons(place.id, end, signal),
    enabled: paged && total > place.reasons.length,
  });

  const reasons = paged
    ? [...ordered, ...(more.data?.pages.flatMap((page) => page.reasons) ?? [])]
    : ordered.slice(0, localPages * REASONS_PER_PAGE);

  return {
    reasons,
    total,
    warnings: warningsOf([...ordered, ...(tail.data?.reasons ?? [])], companion),
    hasMore: reasons.length < total,
    isLoadingMore: more.isFetching,
    isMoreError: more.isError,
    loadMore: () => {
      if (!paged) setLocalPages((pages) => pages + 1);
      else if (!wantsMore) setWantsMore(true);
      else if (more.data) void more.fetchNextPage();
      else void more.refetch();
    },
  };
}
