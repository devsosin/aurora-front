import type { City } from '../../lib/api/types';

const EUROPE = '유럽';
const OTHER = '그 밖';
const REGIONS: Record<string, string[]> = {
  일본: ['일본'],
  중화권: ['대만', '중국', '홍콩', '마카오'],
  동남아: [
    '태국',
    '베트남',
    '싱가포르',
    '인도네시아',
    '필리핀',
    '말레이시아',
    '라오스',
    '캄보디아',
  ],
  [EUROPE]: [
    '스페인',
    '덴마크',
    '프랑스',
    '이탈리아',
    '영국',
    '독일',
    '체코',
    '오스트리아',
    '스위스',
    '포르투갈',
    '헝가리',
    '네덜란드',
  ],
};

export const ALL = '전체';

export const regionOf = (city: City) =>
  Object.entries(REGIONS).find(([, countries]) => countries.includes(city.country ?? ''))?.[0] ??
  OTHER;

/** Those with a city, in the order of the list */
export const regionsOf = (cities: City[]) =>
  [...Object.keys(REGIONS), OTHER].filter((name) => cities.some((city) => regionOf(city) === name));

/** What the map shows of a region. All cities at once would make each too small: Europe waits. */
export function inView(cities: City[], region: string) {
  if (region !== ALL) return cities.filter((city) => regionOf(city) === region);
  const near = cities.filter((city) => regionOf(city) !== EUROPE);
  return near.length > 0 ? near : cities;
}
