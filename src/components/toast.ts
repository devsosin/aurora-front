import { useSyncExternalStore } from 'react';
import { onAccountChange } from '../lib/trip/store';

export interface Toast {
  text: string;
  undo?: () => void;
  /** Something else that can be done now */
  more?: { label: string; run: () => void };
  /** Until it is pressed away or something else is said */
  stays?: boolean;
}

let toast: Toast | null = null;
const listeners = new Set<() => void>();

function set(next: Toast | null) {
  toast = next;
  listeners.forEach((listener) => {
    listener();
  });
}

/** Once, for whoever has to know it: it does not go by itself. */
export function showNews(text: string, more?: Toast['more']) {
  set({ text, more, stays: true });
}

/** Tells what was done, for a moment. */
export function showToast(text: string, undo?: () => void, more?: Toast['more']) {
  set({ text, undo, more });
}

/** Whoever opens what the news is about knows it. */
export function hideNews() {
  if (toast?.stays) set(null);
}

export function hideToast() {
  if (toast) set(null);
}

// What was said about one account is not said to another, and its undo must not be pressed there.
onAccountChange(hideToast);

/** Something is said that can still be undone or read */
export const hasToast = () => toast !== null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useToast = () => useSyncExternalStore(subscribe, () => toast);
