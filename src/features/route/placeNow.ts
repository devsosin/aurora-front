import type { QueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { placeQuery } from '../../lib/api/queries';
import { stateOf } from '../../lib/facts';

/** So long a row must be in sight: whoever scrolls past it does not ask. */
const REST_MS = 300;

/**
 * What the API says today about a place that is kept: it may have closed since. It is asked only for
 * rows that are seen, and says nothing when it does not know. `ref` goes on the row.
 */
export function usePlaceNow(id: number) {
  const [isSeen, setIsSeen] = useState(false);
  const ref = useCallback((row: Element | null) => {
    if (!row) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sight = new IntersectionObserver((entries) => {
      clearTimeout(timer);
      if (!entries.at(-1)?.isIntersecting) return;
      timer = setTimeout(() => {
        sight.disconnect();
        setIsSeen(true);
      }, REST_MS);
    });
    sight.observe(row);
    return () => {
      clearTimeout(timer);
      sight.disconnect();
    };
  }, []);
  const { data } = useQuery({ ...placeQuery(id, undefined), enabled: isSeen, retry: false });
  return {
    ref,
    status: data && stateOf(data.facts ?? []),
    reason: data && (data.line ?? data.reasons[0]?.text),
  };
}

/** As far as it was asked: `usePlaceNow` */
export const isClosedNow = (client: QueryClient, id: number) =>
  stateOf(client.getQueryData(placeQuery(id, undefined).queryKey)?.facts ?? [])?.kind === 'closed';
