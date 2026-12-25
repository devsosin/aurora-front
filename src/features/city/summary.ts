import type { PicksPage, View } from '../../lib/api/types';
import type { ThemeKey } from '../../lib/themes';
import { themeLabel } from '../../lib/themes';
import { VIEW_LABEL, companionOf } from '../../lib/words';

/** One line on how the list was chosen. */
export function summary({ view: status, places, themes: counts }: PicksPage, themes: ThemeKey[]) {
  const count = places.length;
  if (count === 0) return `글쓴이 ${status.authorCount}명의 글에서 찾아봤어요`;
  const companion = companionOf(status.view);
  const what = themes.length ? `${themeLabel(themes)} 장소 ${count}곳` : `${count}곳`;
  if (companion) return `${VIEW_LABEL[companion]} 간 글에 유난히 많이 나오는 ${what}`;
  if (status.view === 'first') return `처음이라면 여기부터, ${what}`;
  // A server that counts themes also orders by them. With several themes, places with more of them
  // come first: too much to explain in one line.
  if (themes.length === 1 && counts?.length) {
    return `${themeLabel(themes)} 이야기를 한 사람이 많은 순서로 고른 ${count}곳`;
  }
  if (themes.length) return `글쓴이 ${status.authorCount}명의 글에서 고른 ${what}`;
  return `글쓴이 ${status.authorCount}명이 많이 찾은 순서로 고른 ${what}`;
}

export const emptyTitle = (view: View, themes: ThemeKey[]) =>
  view === 'top'
    ? `${themeLabel(themes)} 장소로 고른 곳은 아직 없어요`
    : `${VIEW_LABEL[view]} 보기에는 ${themeLabel(themes)} 장소가 아직 없어요`;
