import { QueryClient, onlineManager } from '@tanstack/react-query';
import { shouldRetry } from '../lib/api/client';

const MINUTE = 60_000;

/** The data changes by the day, not while someone looks at it. */
export function createQueryClient() {
  // It takes the start for online: the connection would come back without being noticed.
  onlineManager.setOnline(navigator.onLine);
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10 * MINUTE,
        gcTime: 30 * MINUTE,
        refetchOnWindowFocus: false,
        // Without a connection a page says so, instead of waiting for ever. It asks again by itself later.
        networkMode: 'always',
        refetchOnReconnect: true,
        retry: shouldRetry,
      },
    },
  });
}
