// A trip as the end of a link: `1.20261230.21-2s_1f.0.k3x9a`. That is the version, the first day,
// the place IDs (days are parted by `_`), the notes, and a check over all of it. All its places are
// in the city of the address. A trip through several cities is version 2, which says before the
// check where the places are: `2.20261230.21-2s_1f.0.W1si…XQ.k3x9a`. Version 3 is the same with days
// that have no place yet, each as `0`: `3.20261230.21_0_1f.0.W1si…XQ.k3x9a`. Only trips that need a
// later version get it, so that the others also open in an older app. Only characters that
// messengers keep in a link, and never one at the end that they take for punctuation.
//
// Whoever opens it did not write it: everything is read as untrusted. Names and reasons come from
// the API, never from the link.
import { citiesOf } from './cities';
import { isDate } from './dates';
import type { Trip } from './types';

const ONE_CITY = '1';
const SEVERAL_CITIES = '2';
const EMPTY_DAYS = '3';
/** Stands for no date, for no notes and for no place on a day */
const NONE = '0';

/** Few enough to look up one by one: the server takes 100 requests a minute. */
export const MAX_PLACES = 80;
/** Longer ones are cut or not made a link by some messengers */
const MAX_LENGTH = 4000;
/** The API has 32-bit IDs */
const MAX_ID = 2 ** 31 - 1;
const MAX_CITY_LENGTH = 40;

/** What the link says of a place */
export interface SharedStop {
  id: number;
  city: string;
}

export interface SharedTrip {
  days: SharedStop[][];
  /** `YYYY-MM-DD`, or empty */
  date: string;
  /** By place ID, only of places in `days` */
  notes: Record<string, string>;
}

/** `newer`: made by a later version of the app. `broken`: cut off or changed. */
export type LinkProblem = 'newer' | 'broken';

/** Why the route does not fit into a link */
export type LinkLimit = 'places' | 'notes';

/** `city` is for the address of the link. */
export function encodeTrip(
  { days, date, notes }: Pick<Trip, 'days' | 'date' | 'notes'>,
  withNotes: boolean,
): { city: string; code: string } | { limit: LinkLimit } {
  const places = days.flat();
  if (places.length > MAX_PLACES) return { limit: 'places' };
  const texts = withNotes ? places.map((place) => notes[place.id] ?? '') : [];
  const cities = citiesOf(places);
  const [city = ''] = cities;
  const hasEmpty = days.some((day) => day.length === 0);
  const isOneCity = cities.length < 2 && !hasEmpty;
  const body = [
    hasEmpty ? EMPTY_DAYS : isOneCity ? ONE_CITY : SEVERAL_CITIES,
    date.replaceAll('-', '') || NONE,
    days.map((day) => day.map((place) => place.id.toString(36)).join('-') || NONE).join('_'),
    texts.some(Boolean) ? toBase64(JSON.stringify(texts)) : NONE,
    ...(isOneCity ? [] : [toBase64(JSON.stringify(runsOf(places.map((place) => place.city))))]),
  ].join('.');
  const code = `${body}.${check(city + body)}`;
  return code.length > MAX_LENGTH ? { limit: 'notes' } : { city, code };
}

export function decodeTrip(city: string, code: string): SharedTrip | LinkProblem {
  const version = /^([1-9]\d{0,3})\./.exec(code)?.[1];
  if (!version) return 'broken';
  if (![ONE_CITY, SEVERAL_CITIES, EMPTY_DAYS].includes(version)) return 'newer';
  const parts = code.split('.');
  const sum = parts.pop();
  const [, date = '', places = '', notes = '', where = ''] = parts;
  const isWhole = parts.length === (version === ONE_CITY ? 4 : 5);
  if (code.length > MAX_LENGTH || !isWhole || sum !== check(city + parts.join('.'))) {
    return 'broken';
  }

  // The check finds accidents. Someone can still make a link by hand that passes it.
  const days = places
    .split('_')
    .map((day) => (version === EMPTY_DAYS && day === NONE ? [] : day.split('-').map(readId)));
  const ids = days.flat();
  const isValid = ids.length <= MAX_PLACES && new Set(ids).size === ids.length && !ids.includes(0);
  const day = date === NONE ? '' : readDate(date);
  const texts = notes === NONE ? [] : readNotes(notes);
  const cities = version === ONE_CITY ? ids.map(() => city) : readCities(where, ids.length);
  // Only dates give a day without a place its meaning.
  const isKnown = version !== EMPTY_DAYS || (day !== '' && ids.length > 0);
  if (!isValid || !isKnown || day === null || !texts || !cities) return 'broken';
  const cityOf = new Map(ids.map((id, i) => [id, cities[i] ?? city]));
  return {
    days: days.map((dayIds) => dayIds.map((id) => ({ id, city: cityOf.get(id) ?? city }))),
    date: day,
    notes: Object.fromEntries(ids.flatMap((id, i) => (texts[i] ? [[id, texts[i]]] : []))),
  };
}

/** `[["오사카", 3], ["교토", 2]]`: the first three places, then two */
type Run = [city: string, count: number];

const runsOf = (cities: string[]) =>
  cities.reduce<Run[]>((runs, city) => {
    const last = runs.at(-1);
    if (last?.[0] === city) last[1]++;
    else runs.push([city, 1]);
    return runs;
  }, []);

/** The city of each place, or null when it is not one for each */
function readCities(text: string, count: number): string[] | null {
  const runs = readList(text);
  if (!runs || runs.length > count) return null;
  const cities: string[] = [];
  for (const run of runs) {
    const [name, length] = Array.isArray(run) ? (run as unknown[]) : [];
    if (typeof name !== 'string' || !isCityName(name)) return null;
    if (typeof length !== 'number' || !Number.isInteger(length)) return null;
    if (length < 1 || cities.length + length > count) return null;
    cities.push(...Array<string>(length).fill(name));
  }
  return cities.length === count ? cities : null;
}

const isCityName = (text: string) =>
  text.trim() !== '' && text.length <= MAX_CITY_LENGTH && text.replace(HIDDEN, '') === text;

/** 0 when it is none */
function readId(text: string) {
  const id = /^[1-9a-z][0-9a-z]{0,5}$/.test(text) ? parseInt(text, 36) : 0;
  return id <= MAX_ID ? id : 0;
}

function readDate(text: string) {
  if (!/^\d{8}$/.test(text)) return null;
  const date = `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}`;
  return isDate(date) ? date : null;
}

/** What nobody sees, and what turns the direction of the text to disguise an address */
const HIDDEN = /[^\P{Cc}\n]|[\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

const readNotes = (text: string) =>
  readList(text)?.map((note) =>
    typeof note === 'string' ? note.replace(HIDDEN, '').trim() : '',
  ) ?? null;

function readList(text: string): unknown[] | null {
  try {
    const list: unknown = JSON.parse(fromBase64(text));
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

const toBase64 = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const fromBase64 = (text: string) =>
  new TextDecoder('utf-8', { fatal: true }).decode(
    Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)),
  );

/** FNV-1a, for links that were cut off or changed by accident. It keeps nobody out. */
function check(text: string) {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 0x01000193);
  return (hash >>> 0).toString(36);
}
