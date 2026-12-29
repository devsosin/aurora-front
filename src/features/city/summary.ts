import type { Listed } from '../../components/area';
import { seasonPlaces } from '../../lib/seasons';
import { themeLabel } from '../../lib/themes';
import { VIEW_LABEL, companionOf } from '../../lib/words';

/** One line on what the list has. `isFew`: in a city with few places, where not many go anywhere */
export function summary({ choice, places, total, isInstead }: Listed, isFew = false) {
  const { themes, view, season } = choice;
  if (places.length === 0) {
    if (season) return `이 지역에서는 아직 ${seasonPlaces(season)}을 찾지 못했어요`;
    if (themes.length) return `이 지역에는 아직 소개할 '${themeLabel(themes)}' 테마 장소가 없어요`;
    return '이 지역에는 아직 소개할 곳이 없어요';
  }
  if (season) return `${seasonPlaces(season)}, ${total}곳`;
  const what = themes.length ? `'${themeLabel(themes)}' 테마 ${total}곳` : `${total}곳`;
  const companion = companionOf(view);
  if (companion && !isInstead) return `${VIEW_LABEL[companion]} 간 후기에 특히 자주 나오는 ${what}`;
  if (view === 'first' && !isInstead) return `처음이라면 여기부터, ${what}`;
  if (isFew && !themes.length) return `이 지역 추천 장소 ${total}곳`;
  return themes.length ? `이 지역의 ${what}` : `이 지역에서 많이 찾는 ${what}`;
}
