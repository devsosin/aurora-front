import { Link } from '@tanstack/react-router';
import { primaryButton } from '../../components/ui';
import type { ListSearch } from '../../lib/search';
import { toRoutesSearch } from '../../lib/search';
import { CHECK_TITLE, countLabel } from '../../lib/words';
import { useTrip } from '../../lib/trip/store';
import { RouteDays } from './RouteDays';
import { ShareButton } from './ShareButton';
import styles from './route.module.css';
import { TripHead, TripsButton } from './TripList';
import { EMPTY_TEXT } from './words';

interface RouteCardProps {
  city: string;
  search: ListSearch;
  /** The travellers' routes are open: an empty card need not lead there */
  onRoutes: boolean;
}

/** The user's route on top of the map, on wide screens. */
export function RouteCard({ city, search, onRoutes }: RouteCardProps) {
  const { days } = useTrip();
  const isEmpty = days.length === 0;
  return (
    <>
      <div className={styles.cardHead}>
        <h2>내 일정</h2>
        <span>{isEmpty ? '비어 있어요' : countLabel(days)}</span>
        {!isEmpty && <ShareButton />}
      </div>
      <div className={styles.cardBody}>
        <TripHead city={city} />
        {isEmpty ? (
          <p className={styles.empty}>{EMPTY_TEXT}</p>
        ) : (
          <>
            <RouteDays city={city} search={search} />
            <TripsButton />
          </>
        )}
      </div>
      {!(isEmpty && onRoutes) && (
        <div className={styles.cardFoot}>
          {isEmpty ? (
            <Link
              className={primaryButton}
              to="/city/$city/routes"
              params={{ city }}
              search={toRoutesSearch(search)}
            >
              여행 코스 보기
            </Link>
          ) : (
            <Link
              className={primaryButton}
              to="/city/$city/check"
              params={{ city }}
              search={search}
            >
              {CHECK_TITLE}
            </Link>
          )}
        </div>
      )}
    </>
  );
}
