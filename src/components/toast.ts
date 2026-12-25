import { useSyncExternalStore } from 'react';

export interface Toast {
  id: number;
  text: string;
  undo?: () => void;
}

let toast: Toast | null = null;
let count = 0;
const listeners = new Set<() => void>();

function set(next: Toast | null) {
  toast = next;
  listeners.forEach((listener) => {
    listener();
  });
}

/** Tells what was done, for a moment. */
export function showToast(text: string, undo?: () => void) {
  set({ id: ++count, text, undo });
}

export function hideToast() {
  if (toast) set(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useToast = () => useSyncExternalStore(subscribe, () => toast);
