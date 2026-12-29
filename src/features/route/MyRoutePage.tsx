import { useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { useCity } from '../../components/destination';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { usePageTitle } from '../../components/usePageTitle';
import { citiesOf } from '../../lib/trip/cities';
import { keptLabel, splitUndated } from '../../lib/trip/kept';
import { currentTrip, useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { ShareButton } from './ShareButton';
import { CheckLink, TripBody } from './TripBody';
import styles from './route.module.css';

/** The user's trip where the map has no room for the card, and at its old addresses. */
export function MyRoutePage(): ReactNode {
  const city = useCity();
  const navigate = useNavigate();
  const search = useSearch({ from: '__root__' });
  const data = useTrips();
  const { id, days } = currentTrip(data);
  // With those that have no day yet: giving them one must not move the map.
  const places = useMemo(
    () => [...days.flat(), ...splitUndated(data, city).near],
    [days, data, city],
  );
  useShowOnMap({ places, frame: `my-route|${id}`, whole: true });
  usePageTitle('내 일정');
  const summary = keptLabel(data) || undefined;
  usePanelPage(`my-route|${city}`, { title: '내 일정', note: summary });

  // The rest of the app goes on in a city of the trip.
  const goAlong = (trip: Trip) => {
    const cities = citiesOf(trip.days.flat());
    const [first] = cities;
    if (!first || cities.includes(city)) return;
    void navigate({ to: '/city/$city/my-route', params: { city: first }, replace: true });
  };

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 tabIndex={-1}>내 일정</h1>
        {days.length > 0 && <ShareButton />}
      </div>
      {summary && <p className={styles.summary}>{summary}</p>}
      <TripBody city={city} search={search} onOpen={goAlong} />
      {days.length > 0 && (
        <div className={styles.check}>
          <CheckLink city={city} search={search} />
        </div>
      )}
    </div>
  );
}
