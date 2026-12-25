import type { ThemeCount } from './api/types';

/**
 * The themes that the API accepts (`THEMES` in aurora-back `src/services/theme.rs`): the key for
 * URLs, the name for the API, and a short label. In the order they are offered.
 */
export const THEMES = [
  { key: 'sights', name: '관광/명소', label: '명소' },
  { key: 'food', name: '식도락', label: '식도락' },
  { key: 'night', name: '야경/도시', label: '야경' },
  { key: 'nature', name: '자연/풍경', label: '자연' },
  { key: 'cafe', name: '카페투어', label: '카페' },
  { key: 'shopping', name: '쇼핑', label: '쇼핑' },
  { key: 'culture', name: '문화/역사', label: '문화, 역사' },
  { key: 'activity', name: '액티비티/테마파크', label: '액티비티' },
  { key: 'rest', name: '휴양/호캉스', label: '휴양' },
] as const;

export type ThemeKey = (typeof THEMES)[number]['key'];

/**
 * Themes that lead to a place, and the chosen ones: a change of the view must not take away the
 * button that turns them off. Without counts it is not known which are empty.
 */
export const offeredThemes = (counts: ThemeCount[] = [], keys: readonly ThemeKey[] = []) => {
  const empty = counts.filter((count) => count.placeCount === 0).map((count) => count.name);
  return THEMES.filter(({ key, name }) => keys.includes(key) || !empty.includes(name));
};

const chosen = (keys: readonly string[]) => THEMES.filter((theme) => keys.includes(theme.key));

/** Known keys once each, in the order of `THEMES`: the same choice is always the same URL. */
export const parseThemes = (keys: readonly string[]): ThemeKey[] => chosen(keys).map((t) => t.key);

/** As the API wants them. A place with any of them matches, those with more come first. */
export const themeNames = (keys: readonly ThemeKey[]) =>
  chosen(keys)
    .map((t) => t.name)
    .join(',');

export const themeLabel = (keys: readonly ThemeKey[]) =>
  chosen(keys)
    .map((t) => t.label)
    .join(', ');
