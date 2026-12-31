import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getMe } from '../../lib/api/account';
import { endIfLoggedOut } from './request';

/** The e-mail and the consent of the account, asked anew each time */
export function useMe(accountId: number, isLoggedIn: boolean) {
  const me = useQuery({
    queryKey: ['me', accountId],
    queryFn: getMe,
    enabled: isLoggedIn,
    retry: false,
    staleTime: 0,
    // Without a connection it fails and says so, and does not wait without a word.
    networkMode: 'always',
  });
  useEffect(() => {
    endIfLoggedOut(accountId, me.error);
  }, [accountId, me.error]);
  return me;
}
