import { Link } from '@tanstack/react-router';
import { primaryButton, secondaryButton } from '../../components/ui';
import type { ListSearch } from '../../lib/search';
import { toRoutesSearch } from '../../lib/search';
import { placeCount } from '../../lib/trip/kept';
import { useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { CHECK_TITLE } from '../../lib/words';
import { KeptRoutes } from './KeptRoutes';
import { RouteDays } from './RouteDays';
import { TripHead, TripsButton } from './TripList';
import styles from './route.module.css';

interface TripBodyProps {
  city: string;
  search: ListSearch;
  onOpen?: (trip: Trip) => void;
}

/** All that is kept, the same in the panel and in the card on the map */
export function TripBody({ city, search, onOpen }: TripBodyProps) {
  const data = useTrips();
  const hasPlaces = placeCount(data) > 0;
  return (
    <>
      <TripHead city={city} onOpen={onOpen} />
      {hasPlaces && <RouteDays city={city} search={search} />}
      {hasPlaces && <TripsButton onOpen={onOpen} />}
      <KeptRoutes />
      {!hasPlaces && data.routes.length === 0 && (
        <>
          <p className={styles.summary}>
            마음에 드는 장소를 담거나 다른 여행자의 코스를 담아 보세요.
          </p>
          <div className={styles.links}>
            <Link className={primaryButton} to="/city/$city" params={{ city }} search={search}>
              장소 고르기
            </Link>
            <Link
              className={secondaryButton}
              to="/city/$city/routes"
              params={{ city }}
              search={toRoutesSearch(search)}
            >
              여행 코스 보기
            </Link>
          </div>
        </>
      )}
    </>
  );
}

/** Only what is on a day can be checked. */
export function CheckLink({ city, search }: Pick<TripBodyProps, 'city' | 'search'>) {
  return (
    <Link className={primaryButton} to="/city/$city/check" params={{ city }} search={search}>
      {CHECK_TITLE}
    </Link>
  );
}
