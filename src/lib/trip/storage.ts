// Where the user's own things are kept in this browser: in the place of the device, or in the place of
// the account that is logged in here. The app sees one of them. Nothing else reads or writes these
// keys; `slots.ts` moves trips between the two.
import type { Companion, PlacePin } from '../api/types';
import { isCompanion } from '../words';
import type { SavedPlace, TravellerRoute, Trip, TripData, TripPlace } from './types';
import { CHECK_ITEMS, EMPTY_DATA, EMPTY_TRIP } from './types';
import { isBusy } from './busy';
import { isDate, today } from './dates';
import { hasPlace, withoutEmpty } from './days';
import { mergeSlots, mergeSynced } from './merge';
import { fromVersion1 } from './version1';
import type { Moved, Version2 } from './version2';
import { fromVersion2 } from './version2';

const KEY = 'aurora-trips-v3';
/**
 * Of the versions before. They are only read, and stay as they were: a tab that is still open with
 * the old app writes to them, and so would the old app if it had to come back.
 */
const KEY_2 = 'aurora-trips-v2';
const KEY_1 = 'aurora-trips';
/** What could not be read is copied here before it is overwritten */
const UNREAD_KEY = 'aurora-trips-v3-unread';
/** The account of this browser, as `BrowserAccount`. Without a login it does not exist. */
const ACCOUNT_KEY = 'aurora-account';
/** With the ID of the account behind it: its trips and what the server has of them, as `Slot` */
const SLOT_KEY = 'aurora-account-trips:';
const slotKey = (accountId: number) => `${SLOT_KEY}${accountId}`;
/** The account that left a trip on the device, by trip ID */
const LEFT_KEY = 'aurora-trips-from';
export const VERSION = 3;

/** Stays after the login has ended: the trips can still be seen and changed. */
export interface BrowserAccount {
  accountId: number;
  isLoggedIn: boolean;
  /** The server has ended the login, and nobody has been told yet. */
  isUntold?: true;
}

/** What the server had last of a trip */
export interface Synced {
  rev: number;
  /** `hashOf` that content */
  hash: string;
  /** `hashOf` what was sent and has no answer yet */
  sending?: string;
}

/** The trips of an account in this browser */
export interface Slot extends TripData {
  /** By trip ID. One without a trip here was deleted here, and the server does not know it yet. */
  synced: Record<string, Synced>;
}

/** The account whose trips `loadTrips` returned last. Null: those of the device */
let shown: number | null = null;
/** What was in that place when this tab read or wrote it last */
let last: { text: string | null; slot: Slot } | null = null;
/** What the browser did not keep. It is only in the memory of this tab. */
let unsaved: TripData | null = null;
const watchers = new Set<() => void>();
/** Looks whether the open window is closed, to show what has changed behind it */
let behind: number | undefined;

/** Where the last `loadTrips` brought what belonged to all trips before */
let moved: Moved | null = null;

type Fields = Record<string, unknown>;

export function loadTrips(): TripData {
  // Nothing that is only in the memory goes because something else has changed.
  if (unsaved && shown !== null && !saveUnsaved() && isPlaceOf(shown)) return unsaved;
  unsaved = null;
  const account = readAccount();
  const slot = account && readSlot(account.accountId);
  if (account && isSlot(slot)) {
    moved = null;
    shown = account.accountId;
    last = { text: read(slotKey(shown)), slot };
    return { trips: slot.trips, currentId: slot.currentId };
  }
  // Also while the trips of the account have not come yet
  shown = null;
  return loadDevice();
}

const isPlaceOf = (accountId: number) =>
  readAccount()?.accountId === accountId && isSlot(readSlot(accountId));

/** The account whose trips are shown, null for those of the device */
export const shownAccount = () => shown;

/** The trips of the device, whichever are shown */
export function loadDevice(): TripData {
  moved = null;
  let text: string | null;
  let old: Version2 | null;
  try {
    text = localStorage.getItem(KEY);
    const stored = text === null ? null : parseJson(text);
    if (isFields(stored) && stored.version === VERSION) return readData(stored);
    old = readOld(localStorage.getItem(KEY_2), localStorage.getItem(KEY_1));
  } catch {
    return EMPTY_DATA; // Blocked storage
  }
  if (text !== null) {
    try {
      localStorage.setItem(UNREAD_KEY, text);
    } catch {
      // Full storage: the copy is only a courtesy.
    }
  }
  if (!old) return EMPTY_DATA;
  const result = fromVersion2(old, newId, today());
  moved = result.moved;
  // Not kept: the old data is still there and is converted again the next time.
  if (text === null) saveDevice(result.data);
  return result.data;
}

/** Once: what is to be said about the change to this version, if there is anything */
export function takeMoved() {
  const last = moved;
  moved = null;
  return last;
}

function readOld(text2: string | null, text1: string | null): Version2 | null {
  const second = text2 === null ? null : parseJson(text2);
  if (isFields(second) && second.version === 2) return readVersion2(second);
  const first = text1 === null ? null : parseJson(text1);
  if (!isFields(first) || first.version !== 1) return null;
  return readVersion2(fromVersion1(first, openCity(), newId));
}

/**
 * Keeps them where they were loaded from, also if another tab has logged in or out since: trips never
 * get into the place of someone else. False when the browser did not keep them.
 */
export function saveTrips(data: TripData): boolean {
  const isSaved = shown === null ? saveShownDevice(data) : saveShownSlot(shown, data);
  unsaved = isSaved ? null : data;
  return isSaved;
}

/** False if something is only in the memory of this tab and cannot be kept: then nothing may move. */
export const saveUnsaved = () => bringLostWrite() && (unsaved === null || saveTrips(unsaved));

export const saveDevice = (data: TripData) =>
  write(KEY, JSON.stringify({ version: VERSION, ...data }));

function saveShownDevice(data: TripData) {
  const account = readAccount();
  // Another tab has logged in and this one is behind: these must not go on into a third account.
  if (account && isSlot(readSlot(account.accountId))) {
    const marks = data.trips.map(({ id }) => [id, account.accountId] as const);
    if (!writeLeft({ ...Object.fromEntries(marks), ...readLeft() })) return false;
  }
  return saveDevice(data);
}

function saveShownSlot(accountId: number, data: TripData) {
  if (!bringLostWrite()) return false;
  const stored = readSlot(accountId);
  // Logged out in another tab, or a newer app is in use there
  if (stored === 'none' || stored === 'newer') return false;
  const isStale = isSlot(stored) && last !== null && read(slotKey(accountId)) !== last.text;
  const slot = isStale
    ? mergeSlots(last?.slot ?? stored, data, stored, hashOf, newId)
    : { ...data, synced: isSlot(stored) ? stored.synced : (last?.slot.synced ?? {}) };
  if (!writeSlot(accountId, slot)) return false;
  last = { text: read(slotKey(accountId)), slot };
  if (isStale) {
    unsaved = null;
    notify(); // The memory follows what was merged.
  }
  return true;
}

/** The account of this browser, logged in or not any more. Null: nobody has logged in. */
export function readAccount(): BrowserAccount | null {
  const stored = parseJson(read(ACCOUNT_KEY) ?? '');
  if (!isFields(stored) || !isNumber(stored.accountId)) return null;
  const { accountId, isLoggedIn, isUntold } = stored;
  return { accountId, isLoggedIn: isLoggedIn === true, ...(isUntold === true && { isUntold }) };
}

export const writeAccount = (account: BrowserAccount | null) =>
  account ? write(ACCOUNT_KEY, JSON.stringify(account)) : remove(ACCOUNT_KEY);

export function readSlot(accountId: number): Slot | 'none' | 'newer' | 'broken' {
  const text = read(slotKey(accountId));
  if (text === null) return 'none';
  const stored = parseJson(text);
  if (isNewer(stored)) return 'newer';
  if (!isFields(stored) || stored.version !== VERSION || !Array.isArray(stored.trips)) {
    return 'broken';
  }
  const data = readData(stored);
  const synced = Object.entries(isFields(stored.synced) ? stored.synced : {}).filter(
    (entry): entry is [string, Synced] =>
      isFields(entry[1]) && isNumber(entry[1].rev) && typeof entry[1].hash === 'string',
  );
  // A trip that got lost in a broken place must not look like a deleted one.
  const isWhole = stored.trips.every((trip, i) => isFields(trip) && trip.id === data.trips[i]?.id);
  const ofTrips = synced.filter(([id]) => isWhole || data.trips.some((trip) => trip.id === id));
  return { ...data, synced: Object.fromEntries(ofTrips) };
}

export const isSlot = (slot: ReturnType<typeof readSlot> | null): slot is Slot =>
  typeof slot === 'object' && slot !== null;

/** Which writes a place has in it: the number of the last one of each tab */
interface Seen {
  /** Of this place. After a log-out and a login it is another one. */
  place: string;
  /** The latest writer is the last one. */
  tabs: [string, number][];
}

interface Writes {
  accountId: number;
  /** As the last write has left it */
  seen: Seen;
  items: { n: number; slot: Slot }[];
}

const MAX_TABS = 20;
const MAX_WRITES = 50;
let tab = '';
let writeCount = 0;
/** What this tab has written since another one did, after what was there before */
let writes: Writes | null = null;
let written: string | null = null;

function readSeen(text: string | null): Seen | null {
  const stored = parseJson(text ?? '');
  const seen = isFields(stored) ? stored.seen : null;
  if (!isFields(seen) || typeof seen.place !== 'string') return null;
  const isTab = (item: unknown): item is [string, number] =>
    Array.isArray(item) && typeof item[0] === 'string' && isNumber(item[1]);
  return { place: seen.place, tabs: list(seen.tabs).filter(isTab) };
}

export function writeSlot(accountId: number, slot: Slot) {
  const key = slotKey(accountId);
  const before = read(key);
  const { place, tabs } = readSeen(before) ?? { place: newId(), tabs: [] };
  let items = writes?.items ?? [];
  if (writes?.accountId !== accountId || writes.seen.place !== place || written !== before) {
    const stored = readSlot(accountId);
    const base = isSlot(stored) ? stored : { ...EMPTY_DATA, synced: {} };
    items = [{ n: writeCount, slot: base }];
  }
  tab ||= newId();
  const n = writeCount + 1;
  const others = tabs.filter(([id]) => id !== tab).slice(1 - MAX_TABS);
  const seen: Seen = { place, tabs: [...others, [tab, n]] };
  const text = JSON.stringify({ version: VERSION, ...slot, seen });
  // Until it is kept, `writes` stays: it may be the only place of a lost write.
  if (!write(key, text)) return false;
  writeCount = n;
  written = text;
  writes = { accountId, seen, items: [...items.slice(1 - MAX_WRITES), { n, slot }] };
  return true;
}

/**
 * Two tabs that write at the same moment: Chrome gives each its own copy of the storage for some
 * milliseconds, so the later one writes over the other without having seen it. The other one finds
 * that its write is missing and brings it in again. False if the browser did not keep it.
 */
function bringLostWrite() {
  if (!writes) return true;
  const { accountId, items } = writes;
  const text = read(slotKey(accountId));
  const seen = text === written ? null : readSeen(text);
  if (seen?.place !== writes.seen.place || isPushedOut(seen, writes.seen)) return true;
  const known = seen.tabs.find(([id]) => id === tab)?.[1] ?? 0;
  const stored = readSlot(accountId);
  const mine = items.at(-1);
  if (!mine || known >= mine.n || !isSlot(stored)) return true;
  const base = items.findLast(({ n }) => n <= known) ?? items[0] ?? mine;
  const synced = mergeSynced(base.slot.synced, mine.slot.synced, stored.synced);
  const slot = mergeSlots(base.slot, mine.slot, { ...stored, synced }, hashOf, newId);
  return writeSlot(accountId, slot);
}

/**
 * Whether this tab is missing only because so many others have written after it. Then all that were
 * there before it are gone too, or have written again.
 */
const isPushedOut = ({ tabs }: Seen, last: Seen) =>
  tabs.length >= MAX_TABS &&
  !tabs.some(
    ([id, n]) => id === tab || last.tabs.some((other) => other[0] === id && other[1] === n),
  );

export const removeSlot = (accountId: number) => remove(slotKey(accountId));

/** Copies what cannot be read, so that its place can be used again. */
export function setSlotAside(accountId: number) {
  const text = read(slotKey(accountId));
  return text === null || write(`${UNREAD_KEY}:${accountId}`, text);
}

export const removeAside = (accountId: number) => remove(`${UNREAD_KEY}:${accountId}`);

/** Whether the browser has room for the trips of the account once more */
export function hasRoomForCopy(accountId: number) {
  const key = `${SLOT_KEY}copy`;
  const hasRoom = write(key, read(slotKey(accountId)) ?? '');
  remove(key);
  return hasRoom;
}

/** A newer app has written the trips of the device: this one must not write over them. */
export const isDeviceNewer = () => isNewer(parseJson(read(KEY) ?? ''));

export function readLeft(): Record<string, number> {
  const stored = parseJson(read(LEFT_KEY) ?? '');
  const entries = Object.entries(isFields(stored) ? stored : {});
  return Object.fromEntries(
    entries.filter((entry): entry is [string, number] => isNumber(entry[1])),
  );
}

export const writeLeft = (left: Record<string, number>) => write(LEFT_KEY, JSON.stringify(left));

/** A trip as the server keeps it: without what is different on each device */
export type TripDoc = Omit<Trip, 'opened'> & { v: number };

/** Read again, so that the same content always has the same order of keys. */
export function docOf(trip: Trip): TripDoc {
  const doc: Partial<Trip> & TripDoc = { v: VERSION, ...(readTrip(trip) ?? trip) };
  delete doc.opened;
  return doc;
}

/** 53 bits of the content (cyrb53), to see whether a trip was changed */
export function hashOf(trip: Trip) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const char of JSON.stringify(docOf(trip))) {
    const code = char.codePointAt(0) ?? 0;
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Calls back when another tab, or `notify` in this one, changed something. */
export function watchTrips(onChange: () => void) {
  watchers.add(onChange);
  window.addEventListener('storage', ({ key }) => {
    const isAccount = key === ACCOUNT_KEY || (key?.startsWith(SLOT_KEY) ?? false);
    // The place that is shown may change: first keep what belongs to the last one.
    if (isAccount) saveUnsaved();
    if (!isAccount && key !== KEY && key !== null) return;
    if (key !== null && (shown !== null || readAccount())) notifyWhenFree();
    else onChange();
  });
}

/**
 * With an account: a window would write the trip that it was opened with over a newer one, or into
 * another account. Until it is closed this tab stays as it is, and what it saves is merged.
 */
export function notifyWhenFree() {
  window.clearTimeout(behind);
  if (isBusy()) behind = window.setTimeout(notifyWhenFree, 300);
  else notify();
}

export function notify() {
  watchers.forEach((onChange) => {
    onChange();
  });
}

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Blocked storage
  }
}

function write(key: string, text: string) {
  try {
    localStorage.setItem(key, text);
    return true;
  } catch {
    return false; // Blocked or full
  }
}

function remove(key: string) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** Unique among all browsers. `crypto.randomUUID` is missing on pages without HTTPS. */
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

function openCity() {
  try {
    return decodeURIComponent(/^\/city\/([^/]+)/.exec(window.location.pathname)?.[1] ?? '');
  } catch {
    return null; // A broken address
  }
}

// Reading: a broken part is left out, the rest stays.

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const isNewer = (stored: unknown) =>
  isFields(stored) && isNumber(stored.version) && stored.version > VERSION;

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const isNumber = (value: unknown): value is number => Number.isFinite(value);
const isPresent = <T>(value: T | null): value is T => value !== null;

const uniqueBy = <T>(items: T[], key: (item: T) => unknown) => {
  const seen = new Set<unknown>();
  return items.filter((item) => !seen.has(key(item)) && seen.add(key(item)));
};

function readPin(value: unknown): PlacePin | null {
  if (!isFields(value)) return null;
  const { id, name, category, lat, lng } = value;
  const isValid =
    isNumber(id) && typeof name === 'string' && isNumber(lat) && isNumber(lng) && inWorld(lat, lng);
  return isValid ? { id, name, category: text(category), lat, lng } : null;
}

/** The map throws outside of it. */
const inWorld = (lat: number, lng: number) => Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

const readPins = (value: unknown) =>
  uniqueBy(list(value).map(readPin).filter(isPresent), (place) => place.id);

function readTripPlace(value: unknown): TripPlace | null {
  const pin = readPin(value);
  return pin && isFields(value) && text(value.city) ? { ...pin, city: text(value.city) } : null;
}

const readCompanions = (value: unknown): Companion[] => list(value).filter(isCompanion);

export function readTrip(value: unknown): Trip | null {
  if (!isFields(value)) return null;
  const seen = new Set<number>();
  const all = list(value.days).map((day) =>
    list(day)
      .map(readTripPlace)
      .filter(isPresent)
      .filter(({ id }) => !seen.has(id) && seen.add(id)),
  );
  const date = isDate(text(value.date)) ? text(value.date) : '';
  // Between two dates a day can be empty. What had only a first day gets its last one from its days.
  const days = !date ? withoutEmpty(all) : all.length > 0 ? all : [[]];
  const notes = Object.entries(isFields(value.notes) ? value.notes : {}).filter(
    (entry): entry is [string, string] =>
      seen.has(Number(entry[0])) && typeof entry[1] === 'string',
  );
  const items = list(value.items);
  const waiting = list(value.places).map(readSavedPlace).filter(isPresent);
  return {
    id: text(value.id) || newId(),
    name: text(value.name),
    days,
    places: uniqueBy(waiting, (p) => p.id).filter(({ id }) => !hasPlace(days, id)),
    routes: uniqueBy(list(value.routes).map(readRoute).filter(isPresent), (r) => r.articleId),
    notes: Object.fromEntries(notes),
    date,
    afterEnd: value.afterEnd === 'asked' || value.afterEnd === 'goes on' ? value.afterEnd : '',
    companion: isCompanion(value.companion) ? value.companion : null,
    items: Array.isArray(value.items)
      ? CHECK_ITEMS.map((item) => item.key).filter((key) => items.includes(key))
      : EMPTY_TRIP.items,
    answer: text(value.answer),
    asked: list(value.asked).filter(isNumber),
    opened: isNumber(value.opened) ? value.opened : 0,
  };
}

function readSavedPlace(value: unknown): SavedPlace | null {
  const pin = readPin(value);
  if (!pin || !isFields(value) || !text(value.city)) return null;
  return {
    ...pin,
    city: text(value.city),
    authorCount: isNumber(value.authorCount) ? value.authorCount : 0,
    reason: text(value.reason) || null,
    ...(text(value.note) && { note: text(value.note) }),
  };
}

function readRoute(value: unknown): TravellerRoute | null {
  if (!isFields(value)) return null;
  const { articleId, city, sourceUrl, companions, duration } = value;
  const stops = readPins(value.stops);
  const isValid =
    isNumber(articleId) && text(city) && /^https?:\/\//.test(text(sourceUrl)) && stops.length > 1;
  return isValid
    ? {
        articleId,
        city: text(city),
        sourceUrl: text(sourceUrl),
        companions: readCompanions(companions),
        duration: text(duration) || null,
        stops,
      }
    : null;
}

function readData(stored: Fields): TripData {
  const trips = uniqueBy(list(stored.trips).map(readTrip).filter(isPresent), (trip) => trip.id);
  const currentId = text(stored.currentId);
  const isKnown = currentId === '' || trips.some((trip) => trip.id === currentId);
  return {
    trips,
    currentId: isKnown ? currentId : (trips.at(-1)?.id ?? ''),
  };
}

/** Its trips had neither places without a day nor courses: all of them shared those. */
const readVersion2 = (stored: Fields): Version2 => ({
  ...readData(stored),
  places: uniqueBy(list(stored.places).map(readSavedPlace).filter(isPresent), (p) => p.id),
  routes: uniqueBy(list(stored.routes).map(readRoute).filter(isPresent), (r) => r.articleId),
});
