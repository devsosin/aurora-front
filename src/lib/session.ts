// Begins and ends a login. The cookie belongs to all tabs, so whatever depends on whose it is takes
// its turn: no trip is sent while another tab changes the account.
import type { Account } from './api/account';
import { getServerTrips, logOut } from './api/account';
import type { Leaving, Opened } from './trip/slots';
import { beginAccount, endLogin, leaveAccount, openAccount, whyStay } from './trip/slots';
import { readAccount } from './trip/storage';

/** One at a time among all tabs. Not again inside of `run`: it would wait for itself. */
export const inTurn = <T>(run: () => Promise<T>): Promise<T> =>
  // Missing in old browsers and on pages without HTTPS
  'locks' in navigator ? navigator.locks.request('aurora-account', run) : run();

export interface Entered {
  account: Account;
  /** Null while the trips of the account have not come: the exchange tries again. */
  opened: Opened | null;
  /** Trips of the account before that its server does not have. They stay here, out of sight. */
  unsentOfOther: number;
}

/** This browser keeps nothing, so nobody can stay logged in. */
export class NoStorageError extends Error {}

/** `enter(() => logIn(email, password))`, and the same with a sign-up and a new password */
export const enter = (request: () => Promise<Account>): Promise<Entered> =>
  inTurn(async () => {
    const account = await request();
    const begun = beginAccount(account.accountId);
    if (!begun) {
      await logOut().catch(() => undefined);
      throw new NoStorageError();
    }
    const list = await getServerTrips().catch(() => null);
    const opened = list && openAccount(account.accountId, list.trips);
    return { account, opened, ...begun };
  });

/**
 * `leave(logOut, 'forget')`, and the same with `logOutAll` and `deleteAccount`. Returns why nothing
 * was done, or an empty text. If the request fails, its error is thrown and nothing has changed.
 */
export const leave = (request: () => Promise<void>, how: Leaving) =>
  inTurn(async () => {
    const accountId = readAccount()?.accountId;
    if (accountId === undefined) return 'other account';
    const why = whyStay(accountId, how);
    if (why) return why;
    await request();
    // Changed in the meantime: the trips stay, and only the login is over.
    if (!leaveAccount(accountId, how)) {
      const now = whyStay(accountId, how);
      endLogin(accountId, false);
      return now || 'full';
    }
    return '';
  });
