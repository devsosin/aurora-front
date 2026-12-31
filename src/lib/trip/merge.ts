// Trips of an account that were changed here while something else changed them too: another tab, or
// the exchange with the server.
import type { Slot } from './storage';
import type { Trip, TripData } from './types';

type HashOf = (trip: Trip) => string;

const byId = ({ trips }: TripData, id: string) => trips.find((trip) => trip.id === id);

const idsOf = (...all: TripData[]) => [
  ...new Set(all.flatMap(({ trips }) => trips.map(({ id }) => id))),
];

const isSame = (a: Trip | undefined, b: Trip | undefined, hashOf: HashOf) =>
  a === b || (a !== undefined && b !== undefined && hashOf(a) === hashOf(b));

/**
 * Brings the changes from `base` to `mine` into `stored`, which has changed since `base` too. Of a
 * trip that both have changed, mine stays with the old revision, so the server finds the conflict;
 * if the server does not have the other one yet, that stays as a trip of its own.
 */
export function mergeSlots(
  base: Slot,
  mine: TripData,
  stored: Slot,
  hashOf: HashOf,
  newId: () => string,
): Slot {
  const trips: Trip[] = [];
  const synced = { ...stored.synced };
  for (const id of idsOf(mine, stored)) {
    const [was, my, other] = [byId(base, id), byId(mine, id), byId(stored, id)];
    if (isSame(was, my, hashOf) || (!my && !isSame(was, other, hashOf))) {
      if (other) trips.push({ ...other, opened: Math.max(other.opened, my?.opened ?? 0) });
      continue;
    }
    if (!my) continue;
    trips.push(my);
    if (!other || isSame(was, other, hashOf) || isSame(my, other, hashOf)) continue;
    if (synced[id]?.hash !== hashOf(other)) {
      trips.push({ ...other, id: newId() });
    } else if (base.synced[id]) {
      synced[id] = base.synced[id];
    } else {
      // `rev` 0: the server answers with what it has.
      Reflect.deleteProperty(synced, id);
    }
  }
  const isKnown = trips.some(({ id }) => id === mine.currentId);
  return { trips, synced, currentId: isKnown ? mine.currentId : '' };
}

/** Takes back the change from `old` to `done`, except for trips that have changed since. */
export function undone(old: TripData, done: TripData, now: TripData, hashOf: HashOf): TripData {
  const trips = idsOf(old, now).flatMap((id) => {
    const current = byId(now, id);
    const trip = isSame(byId(done, id), current, hashOf) ? undoneTrip(id) : current;
    return trip ? [trip] : [];
  });
  function undoneTrip(id: string) {
    const isTouched = !isSame(byId(old, id), byId(done, id), hashOf);
    return byId(isTouched ? old : now, id);
  }
  const isKnown = trips.some(({ id }) => id === old.currentId);
  return { trips, currentId: isKnown ? old.currentId : '' };
}
