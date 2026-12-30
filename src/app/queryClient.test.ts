import { QueryObserver, onlineManager } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api/client';
import { createQueryClient } from './queryClient';

it('fails without a connection, and asks again when it is back', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const client = createQueryClient();
  client.mount();
  let answer: () => Promise<string> = () => Promise.reject(new ApiError(0, 'No answer'));
  const observer = new QueryObserver(client, {
    queryKey: ['x'],
    queryFn: () => answer(),
    retry: false,
  });
  const stop = observer.subscribe(() => undefined);
  await vi.waitFor(() => {
    expect(observer.getCurrentResult().isError).toBe(true);
  });
  answer = () => Promise.resolve('there');
  online.mockReturnValue(true);
  window.dispatchEvent(new Event('online'));
  await vi.waitFor(() => {
    expect(observer.getCurrentResult().data).toBe('there');
  });
  stop();
  client.unmount();
  onlineManager.setOnline(true);
});
