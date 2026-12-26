import type { PicksPage, View } from '../../lib/api/types';
import type { ThemeKey } from '../../lib/themes';
import { themeLabel } from '../../lib/themes';
import { VIEW_LABEL, companionOf } from '../../lib/words';

/** One line on how the list was chosen. */
export function summary({ view: status, places, themes: counts }: PicksPage, themes: ThemeKey[]) {
  const count = places.length;
  if (count === 0) return `여행자 ${status.authorCount}명의 후기에서 찾아봤어요`;
  const companion = companionOf(status.view);
  const what = themes.length ? `'${themeLabel(themes)}' 테마 ${count}곳` : `${count}곳`;
  if (companion) return `${VIEW_LABEL[companion]} 간 후기에 특히 자주 나오는 ${what}`;
  if (status.view === 'first') return `처음이라면 여기부터, ${what}`;
  // A server that counts themes also orders by them. With several themes, places with more of them
  // come first: too much to explain in one line.
  if (themes.length === 1) {
    return counts?.length ? `'${themeLabel(themes)}' 후기가 많은 ${count}곳` : what;
  }
  if (themes.length) return `여행자 ${status.authorCount}명의 후기에서 고른 ${what}`;
  return `여행자 ${status.authorCount}명이 많이 찾은 ${what}`;
}

export const emptyTitle = (view: View, themes: ThemeKey[]) =>
  view === 'top'
    ? `'${themeLabel(themes)}' 테마 추천은 아직 없어요`
    : `'${VIEW_LABEL[view]}' 탭에는 '${themeLabel(themes)}' 테마 추천이 아직 없어요`;

/** Of a view without enough reviews in the city. */
export const closedTitle = (city: string, view: View) =>
  view === 'top'
    ? `${city} 추천은 아직 없어요`
    : `${city}의 '${VIEW_LABEL[view]}' 추천은 아직 없어요`;
