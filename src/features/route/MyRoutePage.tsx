import { useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef } from 'react';
import { useCity } from '../../components/destination';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { useIsTripList } from '../../components/tripSteps';
import { usePageTitle } from '../../components/usePageTitle';
import { citiesOfTrip } from '../../lib/trip/cities';
import { datedCount, keptLabel } from '../../lib/trip/kept';
import { whenLabel } from '../../lib/trip/dates';
import { useTrip, useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { CheckLink, TripBody } from './TripBody';
import { BackToList, TripAbout, TripButtons, TripTitle, useTripTitle } from './TripHead';
import { NewTripButton, TripList } from './TripList';
import { FromTripContext } from './fromTrip';
import styles from './route.module.css';

/**
 * The user's trip where the map has no room for the card, and at its old addresses. The list of all
 * trips is one step further in the history, at the same address: the way back from it leads to the
 * trip, whichever is open by then.
 */
export function MyRoutePage(): ReactNode {
  const { id, days, places } = useTrip();
  // With those that have no day yet: giving them one must not move the map.
  const shown = useMemo(() => [...days.flat(), ...places], [days, places]);
  useShowOnMap({ places: shown, frame: `my-route|${id}`, whole: true });
  usePageTitle('내 일정');
  return useIsTripList() ? <ListPage /> : <TripPage />;
}

/** The rest of the app goes on in a city of the trip. */
const cityOf = (trip: Trip | null, city: string) => {
  const cities = trip ? citiesOfTrip(trip) : [];
  return cities.includes(city) ? undefined : cities[0];
};

function TripPage() {
  const city = useCity();
  const navigate = useNavigate();
  const search = useSearch({ from: '__root__' });
  const trip = useTrip();
  const { id } = trip;
  const title = useTripTitle();
  usePanelPage(`my-route|${id}`, {
    title,
    note: [trip.date && whenLabel(trip), keptLabel(trip)].filter(Boolean).join(' · ') || undefined,
    restores: true,
  });
  return (
    <FromTripContext value={true}>
      <BackToList
        onOpen={() => {
          void navigate({
            to: '/city/$city/my-route',
            params: { city },
            search,
            state: { isTripList: true },
          });
        }}
      />
      <div className={styles.page}>
        <div className={styles.pageHead}>
          <TripTitle as="h1">{title}</TripTitle>
          <TripButtons />
        </div>
        <TripAbout />
        <TripBody city={city} search={search} />
        {datedCount(trip) > 0 && (
          <div className={styles.check}>
            <CheckLink city={city} search={search} />
          </div>
        )}
      </div>
    </FromTripContext>
  );
}

function ListPage() {
  const city = useCity();
  const navigate = useNavigate();
  const router = useRouter();
  const isNeeded = useTrips().trips.length > 0;
  usePanelPage('my-trips', { title: LIST_TITLE });

  // Once: another step back would leave the trip.
  const isLeaving = useRef(false);
  const leave = (next?: string) => {
    if (isLeaving.current) return;
    isLeaving.current = true;
    if (next) {
      const stop = router.history.subscribe(() => {
        stop();
        void navigate({ to: '/city/$city/my-route', params: { city: next }, replace: true });
      });
    }
    router.history.back();
  };
  // No trip is left, or this was opened again with the way forward.
  useEffect(() => {
    if (isNeeded || isLeaving.current) return;
    isLeaving.current = true;
    router.history.back();
  }, [isNeeded, router]);

  return (
    <div className={styles.page}>
      <div className={styles.listHead}>
        <h1 tabIndex={-1}>{LIST_TITLE}</h1>
        <NewTripButton
          onStart={() => {
            leave();
          }}
        />
      </div>
      <TripList
        onOpen={(trip) => {
          leave(cityOf(trip, city));
        }}
      />
    </div>
  );
}

const LIST_TITLE = '일정 목록';
