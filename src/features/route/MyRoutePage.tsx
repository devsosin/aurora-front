import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { useCity } from '../../components/destination';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { primaryButton, secondaryButton } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { toRoutesSearch } from '../../lib/search';
import { CHECK_TITLE, countLabel } from '../../lib/words';
import { useTrip } from '../../lib/trip/store';
import { citiesOf } from '../../lib/trip/cities';
import type { Trip } from '../../lib/trip/types';
import { RouteDays } from './RouteDays';
import { ShareButton } from './ShareButton';
import styles from './route.module.css';
import { TripHead, TripsButton } from './TripList';
import { EMPTY_TEXT } from './words';

/** The user's route where the map has no room for the card. */
export function MyRoutePage(): ReactNode {
  const city = useCity();
  const navigate = useNavigate();
  const search = useSearch({ from: '__root__' });
  const { id, days } = useTrip();
  const places = useMemo(() => days.flat(), [days]);
  useShowOnMap({ places, frame: `my-route|${id}`, whole: true });
  usePageTitle('내 일정');
  usePanelPage(`my-route|${city}`, {
    title: '내 일정',
    note: days.length ? countLabel(days) : undefined,
  });

  // The rest of the app goes on in a city of the trip.
  const goAlong = (trip: Trip) => {
    const cities = citiesOf(trip.days.flat());
    const [first] = cities;
    if (!first || cities.includes(city)) return;
    void navigate({ to: '/city/$city/my-route', params: { city: first }, replace: true });
  };

  const isEmpty = days.length === 0;
  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 tabIndex={-1}>내 일정</h1>
        {!isEmpty && <ShareButton />}
      </div>
      <TripHead city={city} onOpen={goAlong} />
      <p className={styles.summary}>{isEmpty ? EMPTY_TEXT : countLabel(days)}</p>
      {!isEmpty && <RouteDays city={city} search={search} />}
      {!isEmpty && <TripsButton onOpen={goAlong} />}
      {isEmpty ? (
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
      ) : (
        <Link
          className={`${primaryButton} ${styles.check}`}
          to="/city/$city/check"
          params={{ city }}
          search={search}
        >
          {CHECK_TITLE}
        </Link>
      )}
    </div>
  );
}
