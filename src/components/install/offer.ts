// When the install scene comes by itself: once, after the guide of a first visit. Android's Chrome
// may not be ready by then, and then it is asked once after a trip has got its dates.
import { useSyncExternalStore } from 'react';
import { installWay, mayOfferLater } from './way';

/** The event of Chrome and Edge that lets a page open their window for the installation */
export interface InstallPrompt extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface State {
  prompt: InstallPrompt | null;
  isSceneOpen: boolean;
}

/** `after-dates`: the question is still to come. `done`: nothing comes by itself any more. */
const KEY = 'aurora-install';

let state: State = { prompt: null, isSceneOpen: false };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => {
    listener();
  });
}

function read() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return 'done';
  }
}

function keep(value: 'after-dates' | 'done') {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // Without storage there is no guide either.
  }
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); // Our own button asks, not a bar of the browser.
  set({ prompt: event as InstallPrompt });
});
window.addEventListener('appinstalled', () => {
  keep('done');
  set({ prompt: null, isSceneOpen: false });
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useInstall = () => useSyncExternalStore(subscribe, () => state);

export const isAskDue = () => read() === 'after-dates';

/** It is asked or shown once. */
export const endOffer = () => {
  keep('done');
};

export function openScene() {
  endOffer();
  set({ isSceneOpen: true });
}

export function closeScene() {
  if (state.isSceneOpen) set({ isSceneOpen: false });
}

export const loadScene = () => import('./InstallScene');

/** Its code ahead of the end of the guide, where it can come. Its pictures come when it shows. */
export function loadSceneAhead() {
  if (installWay(true)) loadScene().catch(() => undefined);
}

/** After the last scene of the guide */
export function offerAfterGuide() {
  if (read() !== null) return;
  if (installWay(state.prompt !== null)) openScene();
  else if (mayOfferLater()) keep('after-dates');
}

/** The window of the browser. Each event opens it once. */
export async function install() {
  const { prompt } = state;
  if (!prompt) return false;
  set({ prompt: null });
  try {
    return (await prompt.prompt()).outcome === 'accepted';
  } catch {
    return false;
  }
}

/** For tests: as on a new page */
export const forgetPrompt = () => {
  set({ prompt: null, isSceneOpen: false });
};
