import { whenLabel } from '../../lib/trip/dates';
import { keptLabel } from '../../lib/trip/kept';
import type { Trip } from '../../lib/trip/types';

/** What tells one trip from another beside its name */
export const summaryOf = (trip: Trip) =>
  `${whenLabel(trip)}, ${keptLabel(trip) || '아직 담은 곳이 없어요'}`;
