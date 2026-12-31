// The exchange with the server: sends what was changed here and brings what was changed elsewhere.
// Without an account it does nothing at all. A trip is always in this browser first, and it stays
// here whatever the server answers. The rules are in docs/plans/login.md.
import { useSyncExternalStore } from 'react';
import type { ServerTrip } from '../api/account';
import { deleteTrip, getMe, getServerTrips, putTrip } from '../api/account';
import { ApiError } from '../api/client';
import { inTurn } from '../session';
import type { Conflict, News, Received } from './receive';
import { goneFrom, receive } from './receive';
import type { Change } from './slots';
import {
  changeAccountTrips,
  endLogin,
  GONE,
  openAccount,
  readAccountTrips,
  unsentChanges,
} from './slots';
import { isBusy } from './busy';
import { MAX_NAME, namedByCities } from './cities';
import type { Slot, Synced } from './storage';
import { docOf, hashOf, newId, readAccount, readSlot, saveUnsaved } from './storage';
import { getTrips, subscribe as watchStore, updateTrips } from './store';
import type { Trip } from './types';

/** After the last change, and at the latest after the first one */
const PAUSE_MS = 3000;
const LONGEST_PAUSE_MS = 30_000;
/** Whoever was away this long gets what is new. */
const AWAY_MS = 60_000;
const FIRST_RETRY_MS = 5000;
const LAST_RETRY_MS = 300_000;
/** The browser takes 64 KB from a page that is closed, headers included. */
const MAX_KEEPALIVE_BYTES = 60_000;
/** A conflict changes the trip or its revision, so it is sent again. */
const MAX_ROUNDS = 3;
const LIMITS = ['TOO_LARGE', 'TOO_MANY_TRIPS', 'TRIPS_TOO_LARGE'] as const;
/** One trip is too large, the account has too many, or all together are too large. */
export type Limit = (typeof LIMITS)[number];

export type SyncStatus =
  | 'saved'
  /** Also while it waits for the user to pause */
  | 'sending'
  | 'offline'
  /** The server does not take it at the moment, or this browser is full */
  | 'failed'
  /** `refused` are only on this device: too large or too many. The others are saved. */
  | 'limit'
  /** A newer app has been here: the page has to be loaded again. */
  | 'outdated'
  | 'logged out';

export interface SyncState {
  /** Null without an account */
  status: SyncStatus | null;
  /** IDs of the trips that the server does not take as they are */
  refused: string[];
  /** Why, for each of those that are over a limit */
  limits: Limit[];
  /** To be asked about. Without an answer both stay. */
  conflicts: Conflict[];
  /** To be told once: `dismiss` */
  news: News[];
}

type Trouble = 'offline' | 'failed';
type Refusal = Limit | 'outdated' | 'failed';

const NOTHING: SyncState = { status: null, refused: [], limits: [], conflicts: [], news: [] };

let state = NOTHING;
const listeners = new Set<() => void>();

/** Whose state it is */
let accountId: number | null = null;
/** Of the last whole list. Only in the memory: a new page gets the whole list. */
let etag: string | null = null;
/** What the server refused, by trip ID. It is not sent again until it changes. */
let refusals = new Map<string, { hash: string; why: Refusal }>();
let trouble: Trouble | null = null;
let failures = 0;
/** No request before this, unless the user comes back or the connection does */
let notBefore = 0;
let changedAt: number | null = null;
let wantsList = true;
/** The list had trips that this app cannot read. */
let isOld = false;
let running: Promise<void> | null = null;
let timer: number | undefined;
let leftAt: number | null = null;

export const getSyncState = () => state;

export const useSync = () => useSyncExternalStore(subscribe, getSyncState);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function tell(change: Partial<SyncState>) {
  const next = { ...state, ...change };
  // The same object as long as nothing changes, for React
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  state = next;
  listeners.forEach((listener) => {
    listener();
  });
}

/** Once for the page. Returns how to stop it. */
export function startSync() {
  let isStopped = false;
  const onVisible = () => {
    if (isHidden()) {
      leftAt = Date.now();
      // The page may never come back.
      if (hasChanges()) void run();
      return;
    }
    if (leftAt !== null && Date.now() - leftAt > AWAY_MS) wantsList = true;
    leftAt = null;
    hurry();
  };
  const onOnline = () => {
    wantsList = true;
    hurry();
  };
  // The store tells of a change before it writes it.
  const unwatch = watchStore(() => {
    queueMicrotask(() => {
      if (!isStopped) follow();
    });
  });
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  hurry();
  return () => {
    isStopped = true;
    unwatch();
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnline);
    reset(null);
  };
}

/**
 * At once, also while a window is open: for the button that tries again, and before a log-out. Look
 * at the state afterwards.
 */
export async function syncNow() {
  await running;
  notBefore = 0;
  wantsList = true;
  await run(true);
}

export function dismiss(news: News) {
  tell({ news: state.news.filter((other) => other !== news) });
}

/** The trips that another device has deleted. False if the browser did not keep them. */
export function bringBack(news: News & { kind: 'removed' }) {
  if (!state.news.includes(news)) return true;
  const { trips } = getTrips();
  const back = news.trips.flatMap((trip) => {
    const here = trips.find(({ id }) => id === trip.id);
    // It may have come back by itself.
    if (here && hashOf(here) === hashOf(trip)) return [];
    return [here ? { ...trip, id: newId() } : trip];
  });
  dismiss(news);
  return updateTrips({ trips: [...trips, ...back] });
}

const HERE = ' (이 기기에서 고침)';

/**
 * What the user wants to have after a conflict. Returns how to take that back, nothing if there was
 * nothing to answer.
 */
export function settle(conflict: Conflict, answer: 'both' | 'mine' | 'theirs') {
  // Of another account by now, or answered already
  if (!state.conflicts.includes(conflict)) return;
  tell({ conflicts: state.conflicts.filter((other) => other !== conflict) });
  const { trips, currentId } = getTrips();
  const mine = trips.find(({ id }) => id === conflict.mine);
  const theirs = trips.find(({ id }) => id === conflict.theirs);
  // One is gone already: the other one must not go too.
  if (!mine || !theirs) return;
  const one = { ...(answer === 'mine' ? mine : theirs), id: theirs.id };
  const left = answer === 'both' ? [theirs, toldApart(mine, theirs)] : [one];
  updateTrips({
    trips: trips.flatMap((trip) => {
      if (trip === mine) return left.slice(1);
      return [trip === theirs ? (left[0] ?? trip) : trip];
    }),
    currentId: answer !== 'both' && currentId === mine.id ? theirs.id : currentId,
  });
  return () => {
    takeBack(mine, theirs, left);
  };
}

/** Two with one name could not be told apart in the list. */
function toldApart(mine: Trip, theirs: Trip) {
  if (mine.name !== theirs.name) return mine;
  const name = theirs.name || namedByCities(theirs);
  return { ...mine, name: `${name.slice(0, MAX_NAME - HERE.length)}${HERE}` };
}

/** Both versions are there again, and the question too. */
function takeBack(mine: Trip, theirs: Trip, left: Trip[]) {
  const { trips } = getTrips();
  const isAsLeft = (trip: Trip) =>
    trips.some((other) => other.id === trip.id && hashOf(other) === hashOf(trip));
  // Changed since, or of another account: nothing is written over that.
  if (!left.every(isAsLeft)) return;
  // A deleted one cannot come back under its ID: the server would take it for a change.
  const id = left.length > 1 ? mine.id : newId();
  updateTrips({
    trips: trips.flatMap((trip) => {
      if (trip.id === mine.id) return [];
      return trip.id === theirs.id ? [theirs, { ...mine, id }] : [trip];
    }),
  });
  tell({ conflicts: [...state.conflicts, { mine: id, theirs: theirs.id }] });
}

const isHidden = () => document.visibilityState === 'hidden';

function reset(next: number | null) {
  accountId = next;
  etag = null;
  wantsList = true;
  isOld = false;
  refusals = new Map();
  trouble = null;
  failures = 0;
  notBefore = 0;
  changedAt = null;
  window.clearTimeout(timer);
  tell(NOTHING);
}

const loggedIn = () => {
  const account = readAccount();
  return account?.isLoggedIn ? account.accountId : null;
};

const isRefused = ({ id, hash }: Change) => refusals.get(id)?.hash === hash;

/** An answer got lost: only the list says whether the server has what was sent. */
const isUnsure = ({ synced }: Slot) =>
  Object.values(synced).some(({ sending }) => sending !== undefined);

/** Something to send, or to find out about */
function hasChanges() {
  const id = loggedIn();
  const slot = id === null ? null : readAccountTrips(id);
  return (
    slot !== null && (isUnsure(slot) || unsentChanges(slot).some((change) => !isRefused(change)))
  );
}

function hasWork() {
  const id = loggedIn();
  if (id === null || readSlot(id) === 'newer') return false;
  return wantsList || !readAccountTrips(id) || hasChanges();
}

/** Says how things are, and plans the next exchange if there is something to do. */
function follow() {
  const account = readAccount();
  if ((account?.accountId ?? null) !== accountId) reset(account?.accountId ?? null);
  if (!account || running) return;
  window.clearTimeout(timer);
  // The next login brings what has changed until then.
  if (!account.isLoggedIn) wantsList = true;
  const isWaiting = hasWork();
  const isHere = (id: string) => getTrips().trips.some((trip) => trip.id === id);
  const conflicts = state.conflicts.filter(({ mine, theirs }) => isHere(mine) && isHere(theirs));
  tell({ ...statusOf(), conflicts });
  if (!isWaiting) changedAt = null;
  // The tab in front sends, and the others see it in the storage.
  if (!isWaiting || isHidden()) return;
  const now = Date.now();
  changedAt ??= now;
  const due = Math.min(now + PAUSE_MS, changedAt + LONGEST_PAUSE_MS);
  timer = window.setTimeout(() => void run(), Math.max(due, notBefore, now) - now);
}

function statusOf(): Pick<SyncState, 'status' | 'refused' | 'limits'> {
  const id = loggedIn();
  if (id === null) return { status: 'logged out', refused: [], limits: [] };
  const slot = readAccountTrips(id);
  const refused = slot ? unsentChanges(slot).filter(isRefused) : [];
  const has = (why: Refusal) => refused.some((change) => refusals.get(change.id)?.why === why);
  const limits = refused.flatMap((change) => {
    const why = refusals.get(change.id)?.why;
    return LIMITS.filter((limit) => limit === why);
  });
  const full = saveUnsaved() ? null : 'failed';
  const status =
    readSlot(id) === 'newer' || isOld || has('outdated')
      ? 'outdated'
      : (full ?? trouble ?? (has('failed') ? 'failed' : limits.length > 0 ? 'limit' : null));
  return {
    status: status ?? (!slot || hasChanges() ? 'sending' : 'saved'),
    refused: refused.map((change) => change.id),
    limits,
  };
}

/** Whoever comes back does not wait. */
function hurry() {
  notBefore = 0;
  follow();
  if (accountId !== null && !isHidden() && hasWork()) void run();
}

function run(isForced = false): Promise<void> {
  running ??= runOnce(isForced).finally(() => {
    running = null;
    follow();
  });
  return running;
}

async function runOnce(isForced: boolean) {
  window.clearTimeout(timer);
  const id = loggedIn();
  if (id === null || readSlot(id) === 'newer') return;
  if (id !== accountId) reset(id);
  changedAt = null;
  if (hasChanges()) tell({ status: 'sending' });
  try {
    await inTurn(() => exchange(id, isForced));
    trouble = null;
    failures = 0;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      endLogin(id);
      return;
    }
    if (error instanceof Stopped) return;
    trouble = error instanceof ApiError && error.status === 0 ? 'offline' : 'failed';
    const wait = Math.min(FIRST_RETRY_MS * 2 ** failures, LAST_RETRY_MS);
    const asked = error instanceof ApiError ? (error.retryAfter ?? 0) * 1000 : 0;
    failures += 1;
    notBefore = Date.now() + Math.max(wait, asked);
  }
}

/** The account has changed, or the user is in the middle of something. It goes on by itself. */
class Stopped extends Error {}

/** Has the turn of this browser. Everything is read again after each answer. */
async function exchange(id: number, isForced: boolean) {
  const slotNow = () => {
    if (loggedIn() !== id) throw new Stopped();
    return readAccountTrips(id);
  };
  const change = (next: (slot: Slot) => Slot) => {
    slotNow();
    if (!changeAccountTrips(id, next)) throw new Error('Not kept');
  };
  /** What the server has goes in, unless the user is in the middle of something. */
  const take = (items: ServerTrip[], goneOf: (slot: Slot) => string[]) => {
    if (!isForced && isBusy()) throw new Stopped();
    let result: Received | null = null;
    change((slot) => {
      result = receive(slot, items, goneOf(slot));
      return result.slot;
    });
    const { conflicts, news, unread } = result as unknown as Received;
    tell({
      conflicts: [...state.conflicts, ...conflicts],
      news: [...state.news, ...news],
    });
    return unread;
  };
  const refuse = ({ id: tripId, hash }: Change, why: Refusal) =>
    refusals.set(tripId, { hash, why });
  const mark = (tripId: string, next: (last: Synced) => Synced | null) => {
    change((slot) => {
      const { [tripId]: last, ...others } = slot.synced;
      const synced = next(last ?? { rev: 0, hash: '' });
      return { ...slot, synced: synced ? { ...others, [tripId]: synced } : others };
    });
  };

  // Another tab may have done it while this one waited for its turn.
  if (!hasWork()) return;
  const slot = slotNow();
  const mustList = !slot || isUnsure(slot);
  const canTake = isForced || !isBusy();
  const isListing = mustList || (wantsList && canTake && !isHidden());
  // Without a request: this is tried again and again until the window is closed.
  if (isListing ? !canTake : !hasChanges()) throw new Stopped();
  // The cookie may be of someone else by now, and then nothing may be sent.
  const me = await getMe();
  slotNow();
  if (me.accountId !== id) {
    endLogin(id);
    return;
  }

  if (isListing) {
    const list = await getServerTrips(mustList ? null : etag);
    if (list && !slotNow()) {
      if (!isForced && isBusy()) throw new Stopped();
      const opened = openAccount(id, list.trips);
      if (!opened) throw new Error('Not kept');
      if (opened.moved + opened.waiting > 0) {
        tell({ news: [...state.news, { kind: 'opened', ...opened }] });
      }
    } else if (list) {
      const unread = take(list.trips, ({ synced }) =>
        goneFrom(list.trips, slot?.synced ?? {}, synced),
      );
      isOld = unread.length > 0;
    }
    if (list) {
      etag = list.etag;
      if (slot && isUnsure(slot)) forgetSending(change);
    }
    wantsList = false;
    // There may be room again.
    refusals = new Map();
  }

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    let isAgain = false;
    // What is changed from now on waits for the next pause.
    for (const { id: tripId } of unsentChanges(slotNow() ?? NO_SLOT)) {
      const now = unsentChanges(slotNow() ?? NO_SLOT).find((other) => other.id === tripId);
      if (!now || isRefused(now)) continue;
      const answer = await sendOne(now);
      if (!answer) continue;
      const [unread] = take(
        answer.rev === 0 ? [] : [{ id: tripId, rev: answer.rev, doc: answer.doc }],
        () => (answer.rev === 0 ? [tripId] : []),
      );
      if (unread) refuse(now, 'outdated');
      isAgain = true;
    }
    if (!isAgain) return;
  }
  throw new Error('No end of conflicts');

  /** Returns what the server has instead, if someone else has changed it. */
  async function sendOne(one: Change): Promise<{ rev: number; doc: unknown } | null> {
    const trip = slotNow()?.trips.find((other) => other.id === one.id);
    let rev = 0;
    mark(one.id, (last) => {
      rev = last.rev;
      return { ...last, sending: one.hash };
    });
    try {
      if (one.hash === GONE || !trip) {
        await deleteTrip(one.id, rev, isHidden());
        mark(one.id, () => null);
        // There is room again.
        refusals = new Map();
        return null;
      }
      const doc = docOf(trip);
      const saved = await putTrip(one.id, rev, doc, isHidden() && isSmall(doc));
      if (!Number.isInteger(saved.rev)) throw new Error('No revision');
      mark(one.id, () => ({ rev: saved.rev, hash: one.hash }));
      return null;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const { status, code, body } = error;
      if (status === 409 && Number.isInteger(body.rev)) {
        return { rev: body.rev as number, doc: body.doc };
      }
      if (status < 400 || status >= 500 || [401, 403, 408, 429].includes(status)) throw error;
      // It would be refused again.
      mark(one.id, ({ rev: last, hash }) => (last === 0 ? null : { rev: last, hash }));
      const limit = LIMITS.find((other) => other === code);
      refuse(one, limit ?? (code === 'OLD_TRIP_VERSION' ? 'outdated' : 'failed'));
      return null;
    }
  }
}

const NO_SLOT: Slot = { trips: [], currentId: '', synced: {} };

const isSmall = (doc: unknown) =>
  new TextEncoder().encode(JSON.stringify(doc)).length < MAX_KEEPALIVE_BYTES;

/** The list has said what had arrived. */
function forgetSending(change: (next: (slot: Slot) => Slot) => void) {
  change((slot) => {
    const isHere = (id: string) => slot.trips.some((trip: Trip) => trip.id === id);
    const known = Object.entries(slot.synced).filter(([id, { rev }]) => rev > 0 || isHere(id));
    const synced = known.map(([id, { rev, hash }]) => [id, { rev, hash }] as const);
    return { ...slot, synced: Object.fromEntries(synced) };
  });
}
