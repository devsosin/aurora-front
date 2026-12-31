// What the server has, brought into the trips of the account in this browser. Whatever both have
// changed stays twice: the one of the server keeps its ID, mine becomes a trip of its own.
import type { ServerTrip } from '../api/account';
import { isKept } from './kept';
import { GONE, readDoc } from './slots';
import type { Slot, Synced } from './storage';
import { hashOf, newId } from './storage';
import type { Trip } from './types';

/** One trip that was changed here and on another device. Both are there, by their IDs. */
export interface Conflict {
  mine: string;
  theirs: string;
}

export type News =
  /** Deleted on another device, and here too, because nothing was changed here: `bringBack` */
  | { kind: 'removed'; trips: Trip[] }
  /** Deleted on another device, but changed here: it is saved again. */
  | { kind: 'saved again'; ids: string[] }
  /** Deleted here, but changed on another device: it is back. */
  | { kind: 'kept'; ids: string[] }
  /** The place of the account came later than the login: as `Opened` */
  | { kind: 'opened'; moved: number; waiting: number };

export interface Received {
  slot: Slot;
  conflicts: Conflict[];
  news: News[];
  /** Written by a newer app, or broken. Nothing was done with them. */
  unread: string[];
}

/** `items` are on the server like this, and `gone` are certainly not on it. */
export function receive(slot: Slot, items: ServerTrip[], gone: string[]): Received {
  const trips = new Map(slot.trips.map((trip) => [trip.id, trip]));
  const synced = new Map(Object.entries(slot.synced));
  const conflicts: Conflict[] = [];
  const removed: Trip[] = [];
  const again: string[] = [];
  const kept: string[] = [];
  const unread: string[] = [];
  let { currentId } = slot;

  for (const item of items) {
    const { id, rev } = item;
    const mine = trips.get(id);
    const last = synced.get(id);
    // Revisions only grow: an older one is of a list from before another tab has saved it.
    if (last && rev <= last.rev) continue;
    const theirs = readDoc(item);
    if (!theirs) {
      unread.push(id);
      // Not deleted there: it was changed after this app saw it.
      if (!mine) synced.delete(id);
      continue;
    }
    const hash = hashOf(theirs);
    // What the server had, or what was sent without an answer: nobody else has changed it.
    const isOwn = last !== undefined && (hash === last.hash || hash === last.sending);
    synced.set(id, { rev, hash });
    if (isOwn || (mine && hashOf(mine) === hash)) continue;
    if (!mine) {
      trips.set(id, theirs);
      if (last) kept.push(id);
      continue;
    }
    trips.set(id, { ...theirs, opened: mine.opened });
    if (hashOf(mine) === last?.hash || !isKept(mine)) continue;
    const copy = { ...mine, id: newId() };
    trips.set(copy.id, copy);
    if (currentId === id) currentId = copy.id;
    conflicts.push({ mine: copy.id, theirs: id });
  }

  for (const id of gone) {
    const mine = trips.get(id);
    const last = synced.get(id);
    if (!last) continue;
    synced.delete(id);
    // Never arrived, or its deletion here was taken back
    if (!mine || last.rev === 0 || last.sending === GONE) continue;
    if (hashOf(mine) !== last.hash) {
      if (isKept(mine)) again.push(id);
      continue;
    }
    trips.delete(id);
    if (currentId === id) currentId = '';
    removed.push(mine);
  }

  const news: News[] = [];
  if (removed.length > 0) news.push({ kind: 'removed', trips: removed });
  if (again.length > 0) news.push({ kind: 'saved again', ids: again });
  if (kept.length > 0) news.push({ kind: 'kept', ids: kept });
  return {
    slot: { trips: [...trips.values()], synced: Object.fromEntries(synced), currentId },
    conflicts,
    news,
    unread,
  };
}

type Known = Record<string, Synced>;

/** What is not in the whole list, but was on the server already when it was asked for */
export function goneFrom(items: ServerTrip[], before: Known, now: Known) {
  const ids = new Set(items.map(({ id }) => id));
  return Object.keys(now).filter((id) => !ids.has(id) && now[id]?.rev === before[id]?.rev);
}
