// Where the user's own things are kept: this browser. An account can take its place by offering the
// same three functions. Nothing else reads or writes these keys.
import type { Companion, PlacePin } from '../api/types';
import { isCompanion } from '../words';
import type { SavedPlace, TravellerRoute, Trip, TripData, TripPlace } from './types';
import { CHECK_ITEMS, EMPTY_DATA, EMPTY_TRIP } from './types';
import { isDate, today } from './dates';
import { hasPlace, withoutEmpty } from './days';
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
const VERSION = 3;

/** Where the last `loadTrips` brought what belonged to all trips before */
let moved: Moved | null = null;

type Fields = Record<string, unknown>;

export function loadTrips(): TripData {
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
  if (text === null) saveTrips(result.data);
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

/** False when the browser did not keep it. */
export function saveTrips(data: TripData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: VERSION, ...data }));
    return true;
  } catch {
    return false;
  }
}

/** Calls back when another tab changed something. */
export function watchTrips(onChange: () => void) {
  window.addEventListener('storage', (event) => {
    if (event.key === KEY || event.key === null) onChange();
  });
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

function readTrip(value: unknown): Trip | null {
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
