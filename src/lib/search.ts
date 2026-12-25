import type { View } from './api/types';
import type { ThemeKey } from './themes';
import { parseThemes } from './themes';
import { isView } from './words';

/** What the list shows, in the URL: `?theme=night,food&view=parents&q=101`. Defaults are left out. */
export interface ListSearch {
  theme?: ThemeKey[];
  view?: View;
  q?: string;
}

export function validateSearch(raw: Record<string, unknown>): ListSearch {
  const list = Array.isArray(raw.theme)
    ? raw.theme.map(String)
    : typeof raw.theme === 'string'
      ? raw.theme.split(',')
      : [];
  const theme = parseThemes(list);
  const view = isView(raw.view) && raw.view !== 'top' ? raw.view : undefined;
  const q = typeof raw.q === 'string' ? raw.q : '';
  return { ...(theme.length && { theme }), ...(view && { view }), ...(q && { q }) };
}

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

/** The city with the most to show */
export const DEFAULT_CITY = '타이베이';
