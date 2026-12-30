import { Link } from '@tanstack/react-router';
import { primaryButton, secondaryButton } from '../../components/ui';
import type { ListSearch } from '../../lib/search';
import { toRoutesSearch } from '../../lib/search';
import { datedCount, isEmpty, placeCount } from '../../lib/trip/kept';
import { currentTrip, useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { CHECK_TITLE } from '../../lib/words';
import { DragHint } from './DragHint';
import { KeptRoutes } from './KeptRoutes';
import { PickFromTrip } from './PickFromTrip';
import { RouteDays } from './RouteDays';
import { OtherTrip } from './TripHead';
import { NewTripButton } from './TripList';
import { useFromTrip } from './fromTrip';
import styles from './route.module.css';

interface TripBodyProps {
  city: string;
  search: ListSearch;
  onOpen?: (trip: Trip) => void;
}

/** All that is in the open trip, the same in the panel and in the card on the map */
export function TripBody({ city, search, onOpen }: TripBodyProps) {
  const data = useTrips();
  const trip = currentTrip(data);
  return (
    <>
      {datedCount(trip) > 1 && <DragHint key={`hint-${trip.id}`} />}
      <OtherTrip city={city} onOpen={onOpen} />
      {(placeCount(trip) > 0 || trip.days.length > 0) && (
        <RouteDays key={trip.id} city={city} search={search} />
      )}
      <KeptRoutes />
      {isEmpty(trip) && (
        <>
          <p className={styles.summary}>마음에 드는 장소나 다른 여행자의 코스를 담아 보세요.</p>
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
          {data.trips.length === 0 && <NewTripButton />}
          {trip.days.length === 0 && <PickFromTrip />}
        </>
      )}
    </>
  );
}

/** Only what is on a day can be checked. */
export function CheckLink({ city, search }: Pick<TripBodyProps, 'city' | 'search'>) {
  return (
    <Link
      className={primaryButton}
      to="/city/$city/check"
      params={{ city }}
      search={search}
      state={useFromTrip()}
    >
      {CHECK_TITLE}
    </Link>
  );
}
