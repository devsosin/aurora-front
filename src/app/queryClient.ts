import { QueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../lib/api/client';

const MINUTE = 60_000;

/** The data changes by the day, not while someone looks at it. */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10 * MINUTE,
        gcTime: 30 * MINUTE,
        refetchOnWindowFocus: false,
        retry: shouldRetry,
      },
    },
  });
