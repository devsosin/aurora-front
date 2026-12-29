import { useQuery } from '@tanstack/react-query';
import { PlaceRow } from '../../components/PlaceRow';
import { LoadError, LoadingRows, Notice } from '../../components/ui';
import { citiesQuery, searchQuery } from '../../lib/api/queries';
import type { DayTrip } from '../../lib/api/types';
import type { ListSearch } from '../../lib/search';
import { cityAt } from '../../lib/trip/cities';
import { categoryLabel } from '../../lib/words';
import styles from './city.module.css';

interface FoundListProps {
  /** Where to look. Everywhere without it */
  city: string | undefined;
  /** The city of the page, for places far from all cities */
  fallback: string;
  name: string;
  search: ListSearch;
  /** Reasons of the places that a list has already shown: a search result has none */
  reasons: ReadonlyMap<number, string>;
  /** The day trips among them */
  dayTrips: ReadonlyMap<number, DayTrip>;
}

export function FoundList({ city, fallback, name, search, reasons, dayTrips }: FoundListProps) {
  const found = useQuery(searchQuery(city, name));
  const { data: cities = [] } = useQuery(citiesQuery);
  if (found.isError) return <LoadError what="검색 결과를" onRetry={() => void found.refetch()} />;
  if (!found.data) return <LoadingRows count={3} />;
  if (found.data.length === 0) {
    return <Notice title="맞는 장소가 없어요">이름의 일부만 넣거나 띄어쓰기를 바꿔 보세요.</Notice>;
  }
  return (
    <ul className={styles.list}>
      {found.data.map((place) => (
        <PlaceRow
          key={place.id}
          place={place}
          city={city ?? cityAt(place, cities, fallback)}
          search={search}
          reason={reasons.get(place.id)}
          seasons={place.seasons}
          dayTrip={dayTrips.get(place.id)}
          meta={[
            categoryLabel(place.category),
            place.matchedAlias && `다른 이름 ${place.matchedAlias}`,
          ]
            .filter(Boolean)
            .join(', ')}
        />
      ))}
    </ul>
  );
}
