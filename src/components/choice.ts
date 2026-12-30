import { useSyncExternalStore } from 'react';
import type { IconName } from './Icon';

export interface Option {
  label: string;
  /** Smaller, next to it */
  detail?: string;
  icon?: IconName;
  /** Instead of the icon */
  photo?: string;
  /** Counted from 0: shows the number of the day in its colour */
  day?: number;
  /** What it is now */
  isChosen?: boolean;
  /** Below a line: not one of the others */
  isApart?: boolean;
  run: () => void;
}

/** What can be done next with one thing. Closing it changes nothing. */
export interface Choice {
  title: string;
  text?: string;
  options: Option[];
  /** The button that asked: the choice opens next to it. Without it, in the middle */
  at?: Element;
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
