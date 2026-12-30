import { createContext, use } from 'react';

/** On the page of the trip its links say where they lead back to. The card on the map stays open. */
export const FromTripContext = createContext(false);

export const useFromTrip = () => (use(FromTripContext) ? { isFromTrip: true as const } : undefined);
