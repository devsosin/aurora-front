import { useLocation } from '@tanstack/react-router';

// What an entry of the history knows beside its address. Whoever opens the address anew, or gets it
// as a link, has none of it.
declare module '@tanstack/react-router' {
  interface HistoryState {
    /** On the page of the trip: the list of all trips. The entry before it is the trip */
    isTripList?: true;
    /** The entry before it is the page of the trip */
    isFromTrip?: true;
  }
}

export const useIsTripList = () =>
  useLocation({ select: ({ state }) => state.isTripList === true });
export const useIsFromTrip = () =>
  useLocation({ select: ({ state }) => state.isFromTrip === true });
