import type { City } from '../../lib/api/types';

const EUROPE = '유럽';
const AMERICA = '미주';
const OCEANIA = '오세아니아';
const OTHER = '그 밖';
const HOME = '국내';
const HOME_COUNTRIES = ['한국', '대한민국'];
const REGIONS: Record<string, string[]> = {
  [HOME]: HOME_COUNTRIES,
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
    '그리스',
    '벨기에',
    '스웨덴',
    '노르웨이',
    '슬로베니아',
  ],
  [AMERICA]: ['미국'],
  [OCEANIA]: ['호주'],
};
/** Far from the rest of their country */
const REGION_OF_CITY: Record<string, string | undefined> = { 괌: OCEANIA };
/** Not on the map of all cities, where each would be too small: they wait for their region. */
const FAR = [EUROPE, AMERICA, OCEANIA];

export const ALL = '전체';

export const regionOf = (city: City) =>
  REGION_OF_CITY[city.city] ??
  Object.entries(REGIONS).find(([, countries]) => countries.includes(city.country ?? ''))?.[0] ??
  OTHER;

/** At home the name of the country says nothing: it is not shown. */
export const isHome = (city: City) => regionOf(city) === HOME;

/** What a search finds a city by, besides its name */
export const placesOf = (city: City) =>
  isHome(city) ? [HOME, ...HOME_COUNTRIES] : [city.country ?? ''];

/** Those with a city, in the order of the list */
export const regionsOf = (cities: City[]) =>
  [...Object.keys(REGIONS), OTHER].filter((name) => cities.some((city) => regionOf(city) === name));

export interface Country {
  name: string;
  cities: City[];
}

/**
 * The cities by country, in the order in which the countries come up. Those with one city come in
 * twos: they share a row.
 */
export function countriesOf(cities: City[]): Country[] {
  const nameOf = (city: City) => (isHome(city) ? HOME : (city.country ?? ''));
  const names = [...new Set(cities.map(nameOf))];
  const all = names.map((name) => ({
    name,
    cities: cities.filter((city) => nameOf(city) === name),
  }));
  const isSingle = ({ cities }: Country) => cities.length === 1;
  const singles = all.filter(isSingle);
  return all.flatMap((country) => {
    if (!isSingle(country)) return [country];
    const at = singles.indexOf(country);
    return at % 2 === 0 ? singles.slice(at, at + 2) : [];
  });
}

/** What the map shows of a region */
export function inView(cities: City[], region: string) {
  if (region !== ALL) return cities.filter((city) => regionOf(city) === region);
  const near = cities.filter((city) => !FAR.includes(regionOf(city)));
  return near.length > 0 ? near : cities;
}
