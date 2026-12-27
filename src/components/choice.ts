import { useSyncExternalStore } from 'react';

interface Option {
  label: string;
  run: () => void;
}

/** One short question with two answers. Closing it changes nothing. */
export interface Choice {
  title: string;
  text: string;
  options: [Option, Option];
}

let choice: Choice | null = null;
const listeners = new Set<() => void>();

/** Asks, or takes the question away with null. */
export function ask(next: Choice | null) {
  choice = next;
  listeners.forEach((listener) => {
    listener();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useChoice = () => useSyncExternalStore(subscribe, () => choice);
