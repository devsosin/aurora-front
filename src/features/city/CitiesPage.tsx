import { useQuery } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { usePanelPage } from '../../components/panel';
import { LoadError, LoadingRows } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { citiesQuery } from '../../lib/api/queries';
import type { City } from '../../lib/api/types';
import type { ListSearch } from '../../lib/search';
import styles from './city.module.css';

const REGIONS = [
  { name: '일본', countries: ['일본'] },
  { name: '중화권', countries: ['대만', '중국', '홍콩', '마카오'] },
  {
    name: '동남아',
    countries: [
      '태국',
      '베트남',
      '싱가포르',
      '인도네시아',
      '필리핀',
      '말레이시아',
      '라오스',
      '캄보디아',
    ],
  },
];
const EUROPE = [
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
];
const ALL_REGIONS = [...REGIONS, { name: '유럽', countries: EUROPE }];
const OTHER = '그 밖';

const regionOf = (city: City) =>
  ALL_REGIONS.find((region) => region.countries.includes(city.country ?? ''))?.name ?? OTHER;

/** Keeps the theme. Keeps the view only where it is open. */
const searchFor = (city: City, { theme, view }: ListSearch): ListSearch => ({
  theme,
  view: city.views.some((status) => status.view === view && status.open) ? view : undefined,
});

export function CitiesPage(): ReactNode {
  const search = useSearch({ from: '__root__' });
  const cities = useQuery(citiesQuery);
  usePageTitle('도시 고르기');
  usePanelPage('cities', { title: '도시 고르기' });

  const groups = [...ALL_REGIONS.map((region) => region.name), OTHER]
    .map((name) => ({ name, cities: cities.data?.filter((c) => regionOf(c) === name) ?? [] }))
    .filter((group) => group.cities.length > 0);

  return (
    <>
      <div className={styles.head}>
        <h1 tabIndex={-1}>어디로 가세요?</h1>
      </div>
      {cities.isPending && <LoadingRows />}
      {cities.isError && <LoadError what="도시를" onRetry={() => void cities.refetch()} />}
      {groups.map((group) => (
        <section key={group.name} className={styles.region}>
          <h2>{group.name}</h2>
          <ul>
            {group.cities.map((city) => (
              <li key={city.city}>
                <Link
                  to="/city/$city"
                  params={{ city: city.city }}
                  search={searchFor(city, search)}
                >
                  <span>{city.city}</span> <span>{city.placeCount}곳</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {cities.isSuccess && <p className={styles.foot}>후기가 충분히 모인 도시만 보여 드려요.</p>}
    </>
  );
}
