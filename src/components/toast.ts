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

/** Tells what was done, for a moment. Returns its ID. */
export function showToast(text: string, undo?: () => void) {
  set({ id: ++count, text, undo });
  return count;
}

/** With an ID, only that one: another may have taken its place. */
export function hideToast(id = toast?.id) {
  if (toast && toast.id === id) set(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useToast = () => useSyncExternalStore(subscribe, () => toast);
