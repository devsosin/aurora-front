// Where the user's own things are kept: this browser. An account can take its place by offering the
// same three functions. Nothing else reads or writes these keys.
import type { Companion, PlacePin } from '../api/types';
import { isCompanion } from '../words';
import type { SavedPlace, TravellerRoute, Trip, TripData } from './types';
import { CHECK_ITEMS, EMPTY_DATA, EMPTY_TRIP } from './types';

const KEY = 'aurora-trips';
/** What could not be read is moved here instead of being overwritten */
const UNREAD_KEY = 'aurora-trips-unread';
const VERSION = 1;

type Fields = Record<string, unknown>;

export function loadTrips(): TripData {
  let text: string | null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    return EMPTY_DATA; // Blocked storage
  }
  if (text === null) return EMPTY_DATA;
  const stored = parseJson(text);
  // A later version gets its step from the older one here.
  if (isFields(stored) && stored.version === VERSION) return readData(stored);
  try {
    localStorage.setItem(UNREAD_KEY, text);
  } catch {
    // Full storage: the copy is only a courtesy.
  }
  return EMPTY_DATA;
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

const readCompanions = (value: unknown): Companion[] => list(value).filter(isCompanion);

function readTrip(value: unknown): Trip | null {
  if (!isFields(value)) return null;
  const seen = new Set<number>();
  const days = list(value.days)
    .map((day) => readPins(day).filter(({ id }) => !seen.has(id) && seen.add(id)))
    .filter((day) => day.length > 0);
  const notes = Object.entries(isFields(value.notes) ? value.notes : {}).filter(
    (entry): entry is [string, string] =>
      seen.has(Number(entry[0])) && typeof entry[1] === 'string',
  );
  const items = list(value.items);
  return {
    days,
    notes: Object.fromEntries(notes),
    date: /^\d{4}-\d{2}-\d{2}$/.test(text(value.date)) ? text(value.date) : '',
    companion: isCompanion(value.companion) ? value.companion : null,
    items: Array.isArray(value.items)
      ? CHECK_ITEMS.map((item) => item.key).filter((key) => items.includes(key))
      : EMPTY_TRIP.items,
    answer: text(value.answer),
    asked: list(value.asked).filter(isNumber),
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

const readData = (stored: Fields): TripData => ({
  trips: Object.fromEntries(
    Object.entries(isFields(stored.trips) ? stored.trips : {}).flatMap(([city, value]) => {
      const trip = readTrip(value);
      return trip ? [[city, trip]] : [];
    }),
  ),
  places: uniqueBy(list(stored.places).map(readSavedPlace).filter(isPresent), (p) => p.id),
  routes: uniqueBy(list(stored.routes).map(readRoute).filter(isPresent), (r) => r.articleId),
});
