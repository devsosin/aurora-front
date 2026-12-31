import { ApiError } from '../../lib/api/client';
import { endLogin } from '../../lib/trip/slots';

/** The server does not know the login any more: the app has to know that too. */
export function endIfLoggedOut(accountId: number, error: unknown) {
  if (error instanceof ApiError && error.code === 'UNAUTHORIZED') endLogin(accountId);
}
