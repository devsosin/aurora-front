import type { Companion, PlaceDetail, Reason } from '../../lib/api/types';

/** The server's own test for a line that advises against a place (`REASON_ORDER_SQL`). */
const advisesAgainst = (reason: Reason) => /비추천|추천하지/.test(reason.text);

/** Whether the server sends reasons page by page. The older one sends all of them at once. */
export const isPaged = (place: PlaceDetail): place is PlaceDetail & { reasonCount: number } =>
  place.reasonCount !== undefined;

/**
 * The order of the paged server, for all reasons of the older one, which has the best articles
 * first: those of the companion, then no line that advises against the place.
 */
export function inServerOrder(reasons: Reason[], companion?: Companion): Reason[] {
  const rank = (reason: Reason) =>
    (companion && !reason.companions.includes(companion) ? 2 : 0) +
    (advisesAgainst(reason) ? 1 : 0);
  return reasons.toSorted((a, b) => rank(a) - rank(b));
}

export interface Warning {
  companion: Companion;
  reason: Reason;
}

/** One line per companion that advises against the place, the companion one looks for first. */
export function warningsOf(reasons: Reason[], wanted?: Companion): Warning[] {
  const warnings = new Map<Companion, Reason>();
  for (const reason of reasons.filter(advisesAgainst)) {
    for (const companion of reason.companions) {
      if (!warnings.has(companion)) warnings.set(companion, reason);
    }
  }
  return [...warnings]
    .map(([companion, reason]) => ({ companion, reason }))
    .sort((a, b) => Number(b.companion === wanted) - Number(a.companion === wanted));
}

const MAX_PAGE_SIZE = 50;

/**
 * The page with the end of all reasons, where the server puts lines that advise against the place.
 * The page size is the one that leaves the most reasons on that last page.
 */
export function lastPage(count: number): { page: number; pageSize: number } {
  let best = { page: 0, pageSize: MAX_PAGE_SIZE };
  let most = 0;
  for (let pageSize = 1; pageSize <= MAX_PAGE_SIZE; pageSize += 1) {
    const page = Math.ceil(count / pageSize) - 1;
    const onPage = count - page * pageSize;
    if (onPage >= most) {
      most = onPage;
      best = { page, pageSize };
    }
  }
  return best;
}
