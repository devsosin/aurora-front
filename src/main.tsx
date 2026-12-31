import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createQueryClient } from './app/queryClient';
import { followReleases, startServiceWorker } from './app/release';
import { createAppRouter } from './app/router';
import { startSync } from './lib/trip/sync';
import { reopenCode } from './features/account/pending';
import './styles/base.css';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root');

const router = createAppRouter();
followReleases(router);
startServiceWorker();
startSync();
// An iPhone may have closed the app while its mail was read.
if (window.location.pathname === '/') void reopenCode(router);

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
