// Which account is to be asked what of this device it takes: after a login, and from its menu.
import { useSyncExternalStore } from 'react';

let asked: number | null = null;
const listeners = new Set<() => void>();

function set(next: number | null) {
  asked = next;
  listeners.forEach((listener) => {
    listener();
  });
}

export const askToPick = (accountId: number) => {
  set(accountId);
};

export const donePicking = () => {
  set(null);
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useAskedToPick = () => useSyncExternalStore(subscribe, () => asked);
