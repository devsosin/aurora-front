// The two places of the trips, the device and the account, and the ways between them. A trip is
// written to its new place before it leaves the old one, and nothing moves if that fails.
import { isKept } from './kept';
import type { ServerTrip } from '../api/account';
import type { Slot } from './storage';
import {
  hashOf,
  hasRoomForCopy,
  isDeviceNewer,
  isSlot,
  loadDevice,
  newId,
  notify,
  notifyWhenFree,
  readAccount,
  readLeft,
  readSlot,
  readTrip,
  removeAside,
  removeSlot,
  saveDevice,
  saveUnsaved,
  setSlotAside,
  VERSION,
  writeAccount,
  writeLeft,
  writeSlot,
} from './storage';
import type { Trip, TripData } from './types';
import { EMPTY_DATA } from './types';

/** Null if it cannot be read or a newer app has written it: then the trip must be left alone. */
export function readDoc({ id, doc }: Pick<ServerTrip, 'id' | 'doc'>): Trip | null {
  const isKnown = typeof doc === 'object' && doc !== null && (doc as { v?: unknown }).v === VERSION;
  return isKnown ? readTrip({ ...doc, id }) : null;
}

/** Trips that the server does not have like this. Empty ones do not count. */
export const unsentTrips = ({ trips, synced }: Slot) =>
  trips.filter((trip) => isKept(trip) && synced[trip.id]?.hash !== hashOf(trip));

/** `Synced.sending` while a deletion is on its way */
export const GONE = 'gone';

export interface Change {
  id: string;
  /** `GONE` for a deletion */
  hash: string;
}

/** All that the server does not know. Deletions first: they make room. An empty trip is none. */
export const unsentChanges = (slot: Slot): Change[] => [
  ...Object.keys(slot.synced)
    .filter((id) => !slot.trips.some((trip) => trip.id === id && isKept(trip)))
    .map((id) => ({ id, hash: GONE })),
  ...unsentTrips(slot).map((trip) => ({ id: trip.id, hash: hashOf(trip) })),
];

/** Null while the trips of this account are not in this browser */
export function readAccountTrips(accountId: number): Slot | null {
  const slot = readSlot(accountId);
  return isSlot(slot) ? slot : null;
}

/** For the exchange with the server. `change` gets what is stored now. False: nothing changed. */
export function changeAccountTrips(accountId: number, change: (slot: Slot) => Slot) {
  if (!saveUnsaved()) return false;
  const slot = readSlot(accountId);
  if (!isSlot(slot)) return false;
  const next = change(slot);
  if (!writeSlot(accountId, next)) return false;
  if (next.trips === slot.trips) notifyWhenFree();
  else notify();
  return true;
}

/**
 * After a login. The trips that are here from the last time are shown at once; otherwise those of
 * the device stay until `openAccount`. Null if the browser keeps nothing.
 */
export function beginAccount(accountId: number): { unsentOfOther: number } | null {
  if (!saveUnsaved()) return null;
  const last = readAccount();
  const other = last && last.accountId !== accountId ? readAccountTrips(last.accountId) : null;
  if (last && last.accountId !== accountId && !markDevice(last.accountId)) return null;
  if (!writeAccount({ accountId, isLoggedIn: true })) return null;
  notify();
  return { unsentOfOther: other ? unsentTrips(other).length : 0 };
}

/**
 * While the place of an account could not be made, its user went on with the device. These trips
 * must not go into the next account without a question.
 */
function markDevice(accountId: number) {
  const { trips } = deviceData();
  if (readAccountTrips(accountId) || trips.length === 0) return true;
  const marks = trips.map(({ id }) => [id, accountId] as const);
  return writeLeft({ ...Object.fromEntries(marks), ...readLeft() });
}

/**
 * The login is over without a log-out, and the trips stay as they are. `isToTell`: the server has
 * ended it, so the user has to hear of it, once.
 */
export function endLogin(accountId: number, isToTell = true) {
  const account = readAccount();
  if (account?.accountId !== accountId || (isToTell && !account.isLoggedIn)) return;
  writeAccount({ accountId, isLoggedIn: false, ...(isToTell && { isUntold: true }) });
  notify();
}

/** True once for each end of a login by the server, among all tabs. */
export function takeLoginEnd() {
  const account = readAccount();
  if (!account?.isUntold) return false;
  if (!writeAccount({ accountId: account.accountId, isLoggedIn: false })) return false;
  notify();
  return true;
}

/** `moved`: went into the empty account. `waiting`: the user has to choose from `deviceTrips`. */
export interface Opened {
  moved: number;
  waiting: number;
}

/**
 * Makes the place of the account from the whole list of the server, if there is none yet. Null: it
 * could not be made, and the trips of the device are still shown.
 */
export function openAccount(accountId: number, server: ServerTrip[]): Opened | null {
  if (readAccount()?.accountId !== accountId || !saveUnsaved()) return null;
  const last = readSlot(accountId);
  if (last === 'newer') return null;
  if (isSlot(last)) return { moved: 0, waiting: deviceTrips(accountId).length };
  if (last === 'broken' && !setSlotAside(accountId)) return null;

  const slot: Slot = { trips: [], currentId: '', synced: {} };
  for (const item of server) {
    const trip = readDoc(item);
    if (!trip) continue;
    slot.trips.push(trip);
    slot.synced[trip.id] = { rev: item.rev, hash: hashOf(trip) };
  }
  const device = deviceData();
  const left = readLeft();
  const isOwn = device.trips.every(({ id }) => (left[id] ?? accountId) === accountId);
  if (server.length > 0 || !isOwn) {
    if (!writeSlot(accountId, slot)) return null;
    notify();
    return { moved: 0, waiting: deviceTrips(accountId).length };
  }
  if (!writeSlot(accountId, { ...slot, ...device })) return null;
  if (device.trips.length > 0) saveDevice(EMPTY_DATA);
  notify();
  return { moved: device.trips.filter(isKept).length, waiting: 0 };
}

/** What a newer app has written stays alone: here it could only be written over. */
const deviceData = () => (isDeviceNewer() ? EMPTY_DATA : loadDevice());

/** Trips that are only on this device, while an account is shown */
export function deviceTrips(accountId: number): Trip[] {
  const trips = readAccountTrips(accountId)?.trips ?? [];
  return deviceData().trips.filter((trip) => isKept(trip) && !trips.some(isSame(trip)));
}

const isSame = (trip: Trip) => (other: Trip) =>
  other.id === trip.id && hashOf(other) === hashOf(trip);

/** From the device into the account. Returns how many, null if the browser could not keep them. */
export function moveToAccount(accountId: number, ids: string[]): number | null {
  if (readAccount()?.accountId !== accountId || !saveUnsaved()) return null;
  const slot = readSlot(accountId);
  if (!isSlot(slot)) return null;
  const device = deviceData();
  const chosen = device.trips.filter(({ id }) => ids.includes(id));
  if (chosen.length === 0) return 0;
  const { trips } = join(slot, chosen);
  if (!writeSlot(accountId, { ...slot, trips })) return null;
  const rest = device.trips.filter(({ id }) => !ids.includes(id));
  const isCurrentHere = rest.some(({ id }) => id === device.currentId);
  saveDevice({ trips: rest, currentId: isCurrentHere ? device.currentId : '' });
  notify();
  return chosen.length;
}

/** Adds trips. One with a known ID and other content gets a new ID: both stay. */
function join(to: Pick<Slot, 'trips'> & { synced?: Slot['synced'] }, added: Trip[]) {
  const trips = [...to.trips];
  const ids: Record<string, string> = {};
  for (const trip of added) {
    ids[trip.id] = trip.id;
    if (trips.some(isSame(trip))) continue;
    // Also one that was deleted in the account: the server would take it for a change of that.
    const isTaken = trips.some(({ id }) => id === trip.id) || to.synced?.[trip.id];
    const id = isTaken ? newId() : trip.id;
    ids[trip.id] = id;
    trips.push({ ...trip, id });
  }
  return { trips, ids };
}

/**
 * What happens to the trips of the account in this browser at the end:
 * `keep` moves them to the device, `forget` removes them if the server has them all, and
 * `forget unsent` removes them in any case.
 */
export type Leaving = 'keep' | 'forget' | 'forget unsent';

/** Why the account cannot be left like this. Empty if it can. */
export function whyStay(accountId: number, how: Leaving): '' | 'other account' | 'unsent' | 'full' {
  if (readAccount()?.accountId !== accountId) return 'other account';
  if (how === 'forget unsent') return '';
  if (!saveUnsaved()) return 'full';
  const slot = readSlot(accountId);
  if (slot === 'none') return '';
  if (how === 'forget') return isSlot(slot) && unsentChanges(slot).length === 0 ? '' : 'unsent';
  return isSlot(slot) && !isDeviceNewer() && hasRoomForCopy(accountId) ? '' : 'full';
}

/** After the server has ended the login. False: the trips are still here, as after `endLogin`. */
export function leaveAccount(accountId: number, how: Leaving): boolean {
  if (whyStay(accountId, how) !== '') return false;
  const slot = readAccountTrips(accountId);
  if (how === 'keep' && slot && !keepOnDevice(accountId, slot)) return false;
  if (!markDevice(accountId)) return false;
  if (how === 'forget unsent') removeAside(accountId);
  if (!writeAccount(null) || !removeSlot(accountId)) return false;
  notify();
  return true;
}

function keepOnDevice(accountId: number, slot: TripData) {
  const device = deviceData();
  const kept = slot.trips.filter(isKept);
  if (kept.length === 0) return true;
  const { trips, ids } = join(device, kept);
  // Who left them comes first: without it they would go into the account of the next one.
  const left = readLeft();
  for (const { id } of kept) left[ids[id] ?? id] = accountId;
  if (!writeLeft(left)) return false;
  return saveDevice({ trips, currentId: ids[slot.currentId] ?? device.currentId });
}
