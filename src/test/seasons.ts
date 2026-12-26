// Two cities with season labels. The places exist, what is said about them is made up.
import type { PickedPlace, PicksPage, SeasonLabel, SeasonalPlaces } from '../lib/api/types';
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
export const KYOTO: PicksPage = picks([at(88, '니시키 시장', 23), kiyomizu, heian, eikando], {
  city: '교토',
  hasMore: true,
  total: 6,
  seasonal: [
    group('봄', '벚꽃', maruyama, heian),
    group('가을', '단풍', eikando, kiyomizu, tofukuji),
  ],
});
export const KYOTO_MORE: PicksPage = picks([maruyama, tofukuji], {
  city: '교토',
  total: 6,
  seasonal: [],
});

const ohori = at(181, '오호리공원', 34, label('봄', '벚꽃', 3), label('가을', '단풍', 2));
const nakasu = at(
  1326,
  '나카스강변',
  4,
  label('겨울', '크리스마스 마켓', 3),
  label('겨울', '일루미네이션', 2),
);
const canalCity = at(176, '캐널시티', 47, label('겨울', '일루미네이션', 2));
export const FUKUOKA: PicksPage = picks([canalCity, ohori], {
  city: '후쿠오카',
  seasonal: [
    group('봄', '벚꽃', ohori),
    group('가을', '단풍', ohori),
    group('겨울', '일루미네이션', canalCity, nakasu),
    group('겨울', '크리스마스 마켓', nakasu),
  ],
});
