import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createQueryClient } from '../app/queryClient';
import { GUIDE_KEY } from '../components/guide/visit';
import { createAppRouter } from '../app/router';

/** The whole app at a URL. Its guide shows only when a test asks for a first visit. */
export function renderApp(url: string, { isFirstVisit = false } = {}) {
  try {
    if (!isFirstVisit) localStorage.setItem(GUIDE_KEY, 'shown');
  } catch {
    // The test is about a storage that keeps nothing: there is no guide either.
  }
  const router = createAppRouter(createMemoryHistory({ initialEntries: [url] }));
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return {
    user: userEvent.setup(),
    url: () => decodeURIComponent(router.state.location.href),
    back: () => {
      router.history.back();
    },
    forward: () => {
      router.history.forward();
    },
    /** How many steps there are, and at which of them one is */
    steps: () => [router.history.length, router.state.location.state.__TSR_index + 1],
  };
}
