// A city with season labels. The places exist, what is said about them is made up.
import type { PickedPlace, SeasonLabel, SeasonalPlaces } from '../lib/api/types';
import { picked, picks } from './fixtures';

export const label = (
  when: string,
  what: string,
  authorCount: number,
  line = `${when}에 ${what} 보기 좋음.`,
): SeasonLabel => ({ when, what, line, authorCount });

const at = (id: number, name: string, authorCount: number, ...seasons: SeasonLabel[]) =>
  picked(id, name, { authorCount, seasons });

/** Places as the API orders them: the most people who talk about the season, then the most visitors. */
const group = (when: string, what: string, ...places: PickedPlace[]): SeasonalPlaces => ({
  when,
  what,
  places,
});

const kiyomizu = at(486, '기요미즈데라', 43, label('가을', '단풍', 2));
const eikando = at(1804, '에이칸도', 6, label('가을', '단풍', 4));
const heian = at(2423, '헤이안 신사', 7, label('봄', '벚꽃', 2));
const maruyama = at(12446, '마루야마 공원', 4, label('봄', '벚꽃', 3));
const tofukuji = at(12592, '도후쿠지', 2, label('가을', '단풍', 2));
/** 마루야마 공원 and 도후쿠지 are not on the chosen list. */
export const BLOSSOMS = [maruyama, heian];
export const KYOTO = picks([at(88, '니시키 시장', 23), kiyomizu, heian, eikando], {
  city: '교토',
  hasMore: true,
  total: 6,
  seasonal: [
    group('봄', '벚꽃', maruyama, heian),
    group('가을', '단풍', eikando, kiyomizu, tofukuji),
  ],
});
