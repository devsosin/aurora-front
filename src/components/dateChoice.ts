import { useSyncExternalStore } from 'react';

/** Which trip gets its dates */
export interface DateChoice {
  /** Empty for the new trip */
  tripId: string;
  /** Right after the trip was started: it can wait. */
  isOffer?: boolean;
  /** The button that asked: the calendar opens next to it. Without it, in the middle */
  at?: Element;
}

let choice: DateChoice | null = null;
const listeners = new Set<() => void>();

/** Opens the calendar, or closes it with null. */
export function askDates(next: DateChoice | null) {
  choice = next;
  listeners.forEach((listener) => {
    listener();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useDateChoice = () => useSyncExternalStore(subscribe, () => choice);
