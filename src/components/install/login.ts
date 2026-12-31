// The switch of the login, and what the rest of the app needs to know about it. An app on an iPhone
// starts with nothing of what Safari keeps, so its install scene leads people to log in first.
import { useAccount } from '../../lib/trip/store';

interface Login {
  /** While false, there is no way to any screen of the login, and an iPhone has no install scene. */
  isAvailable: () => boolean;
  useIsSignedIn: () => boolean;
  /** `onSignedIn` comes after the screens of the login have left: with a login or a sign-up. */
  open: (onSignedIn: () => void) => void;
}

let goToLogin: (() => void) | null = null;
let waiting: (() => void) | null = null;

/** The app tells how to get to the login screen. */
export function connectLogin(go: () => void) {
  goToLogin = go;
}

/** What was to follow a login, once. Null without any. */
export function takeAfterSignIn() {
  const next = waiting;
  waiting = null;
  return next;
}

export const login: Login = {
  isAvailable: () => false,
  useIsSignedIn: () => useAccount()?.isLoggedIn ?? false,
  open: (onSignedIn) => {
    waiting = onSignedIn;
    goToLogin?.();
  },
};
