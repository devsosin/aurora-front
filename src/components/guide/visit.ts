import { isFirst } from '../../lib/once';
import { hasKept } from '../../lib/trip/kept';
import { getTrips } from '../../lib/trip/store';
import { hasOpenedCity } from '../destination';

/** Kept from the moment the guide shows. Set it to see the pages without the guide. */
export const GUIDE_KEY = 'aurora-guide';

/** Nothing in this browser says that someone was here before. False when it keeps nothing. */
export function isFirstVisit() {
  try {
    return localStorage.getItem(GUIDE_KEY) === null && !hasOpenedCity() && !hasKept(getTrips());
  } catch {
    return false;
  }
}

/** True once: the guide may show now, and never again. */
export const startGuide = () => isFirstVisit() && isFirst(GUIDE_KEY);
