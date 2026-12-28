import { formatView, parseView } from './area';
import type { Companion, Described, View } from './api/types';
import { isSeasonKey } from './seasons';
import type { ThemeKey } from './themes';
import { parseThemes } from './themes';
import { companionOf, isCompanion, isView } from './words';

/** What the lists show, in the URL: `?theme=night,food&view=parents&at=34.7,135.5,12`. Defaults are left out. */
export interface ListSearch {
  theme?: ThemeKey[];
  view?: View;
  /** The label whose places come first, as in "봄 벚꽃". Only the recommended places have it */
  season?: string;
  q?: string;
  /** Where the map is, as in "34.6937,135.5023,11.5". Without it, on the city as a whole */
  at?: string;
  /** Of the travellers' routes: with whom, one theme, how long */
  with?: Companion;
  topic?: ThemeKey;
  duration?: string;
  /** Of the page where one chooses a city: what opens then. Without it, the places */
  page?: 'routes' | 'saved';
}

export function validateSearch(raw: Record<string, unknown>): ListSearch {
  const list = Array.isArray(raw.theme)
    ? raw.theme.map(String)
    : typeof raw.theme === 'string'
      ? raw.theme.split(',')
      : [];
  const theme = parseThemes(list);
  const view = isView(raw.view) && raw.view !== 'top' ? raw.view : undefined;
  const season = !view && isSeasonKey(raw.season) ? raw.season : undefined;
  const q = typeof raw.q === 'string' ? raw.q : '';
  const at = parseView(typeof raw.at === 'string' ? raw.at : '');
  const companion = isCompanion(raw.with) ? raw.with : undefined;
  const [topic] = parseThemes(typeof raw.topic === 'string' ? [raw.topic] : []);
  const duration = typeof raw.duration === 'string' ? raw.duration : '';
  const page = raw.page === 'routes' || raw.page === 'saved' ? raw.page : undefined;
  return {
    ...(theme.length && { theme }),
    ...(view && { view }),
    ...(season && { season }),
    ...(q && { q }),
    ...(at && { at: formatView(at) }),
    ...(companion && { with: companion }),
    ...(topic && { topic }),
    ...(duration && { duration }),
    ...(page && { page }),
  };
}

/**
 * The line written for a place. None when a theme, companion or season is chosen: the review that
 * fits the choice says more.
 */
export const writtenLine = (
  { line }: Described,
  { theme = [], view = 'top', season }: ListSearch,
): string | undefined =>
  theme.length > 0 || companionOf(view) || season ? undefined : (line ?? undefined);

/** For the travellers' routes: the companion of the view that was open, if none was chosen yet. */
export const toRoutesSearch = (search: ListSearch): ListSearch => ({
  ...search,
  with: search.with ?? companionOf(search.view ?? 'top'),
});

// The router's own format is JSON, which would put quotes around a search for "101".
export const parseSearch = (text: string): Record<string, unknown> =>
  Object.fromEntries(new URLSearchParams(text));

export function stringifySearch(search: Record<string, unknown>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(validateSearch(search))) {
    params.set(key, String(value));
  }
  const text = params.toString().replaceAll('%2C', ',');
  return text && `?${text}`;
}

/** The city with the most to show, for whoever has none in mind */
export const DEFAULT_CITY = '타이베이';
