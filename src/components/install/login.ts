// What the install scene of an iPhone needs to know about the login, which is not built yet. An app
// on an iPhone starts with nothing of what Safari keeps, so people are led to log in first.
//
// To connect the login: `isAvailable` returns true (the switch), `useIsSignedIn` returns whether
// somebody is signed in, and `open` goes to the login screen and calls `onSignedIn` after that screen
// has left: the scene with the steps opens then, and closes with a step to another page.
interface Login {
  /** While false, an iPhone has no install scene and no entry for it. */
  isAvailable: () => boolean;
  useIsSignedIn: () => boolean;
  open: (onSignedIn: () => void) => void;
}

export const login: Login = {
  isAvailable: () => false,
  useIsSignedIn: () => false,
  open: () => undefined,
};
