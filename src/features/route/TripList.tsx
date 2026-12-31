import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { askDates } from '../../components/dateChoice';
import { InstallRow } from '../../components/install/InstallRow';
import { LoginOffer } from '../../components/LoginLinks';
import { coverOf, openTrip, startTrip } from '../../components/tripActions';
import { secondaryButton } from '../../components/ui';
import { NEW_TRIP, namedByCities, tripName } from '../../lib/trip/cities';
import { inOrder, whenLabel } from '../../lib/trip/dates';
import { isEmpty, keptLabel } from '../../lib/trip/kept';
import { useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { UNDATED } from '../../lib/words';
import { TripMenu } from './TripMenu';
import styles from './route.module.css';

interface TripListProps {
  /** One was chosen, the open one too, or null for the new one. It is open by now. */
  onOpen: (trip: Trip | null) => void;
}

/** All trips: the next ones first, and those that are over folded at the end */
export function TripList({ onOpen }: TripListProps) {
  const { trips, currentId } = useTrips();
  const { next, past } = inOrder(trips);
  const [showsPast, setShowsPast] = useState(() => past.some(({ id }) => id === currentId));
  const open = (trip: Trip) => {
    if (trip.id !== currentId) openTrip(trip.id);
    onOpen(trip);
  };
  const rows = (some: Trip[]) =>
    some.map((trip) => (
      <Row
        key={trip.id}
        trip={trip}
        name={tripName(trip, trips)}
        isOpen={trip.id === currentId}
        onOpen={open}
      />
    ));
  return (
    <>
      <ul className={styles.trips}>
        {currentId === '' && (
          <li>
            <button
              type="button"
              className={styles.trip}
              aria-current="true"
              onClick={() => {
                onOpen(null);
              }}
            >
              <span className={styles.cover}>
                <Icon name="plus" />
              </span>
              <span>
                <b>{NEW_TRIP}</b>
                <small>{UNDATED}</small>
                <small>장소를 담거나 날짜를 정하면 일정이 만들어져요</small>
                <em>담을 일정</em>
              </span>
            </button>
          </li>
        )}
        {rows(next)}
      </ul>
      {past.length > 0 && (
        <button
          type="button"
          className={styles.fold}
          aria-expanded={showsPast}
          onClick={() => {
            setShowsPast(!showsPast);
          }}
        >
          지난 일정 {past.length}개
          <Icon name={showsPast ? 'up' : 'down'} />
        </button>
      )}
      {showsPast && past.length > 0 && <ul className={styles.trips}>{rows(past)}</ul>}
      <LoginOffer />
      <InstallRow />
    </>
  );
}

/**
 * Beside the title of the list, and where there is no trip yet. The dates are offered at once. The
 * trip is kept from its dates or its first place on.
 */
export function NewTripButton({ onStart }: { onStart?: () => void }) {
  return (
    <button
      type="button"
      className={`${secondaryButton} ${styles.newTrip}`}
      onClick={() => {
        startTrip();
        onStart?.();
        askDates({ tripId: '', isOffer: true });
      }}
    >
      <Icon name="plus" />새 일정 만들기
    </button>
  );
}

interface RowProps {
  trip: Trip;
  name: string;
  isOpen: boolean;
  onOpen: (trip: Trip) => void;
}

function Row({ trip, name, isOpen, onOpen }: RowProps) {
  const cover = coverOf(trip);
  // A name of its own does not say where the trip goes.
  const about = [trip.name && !isEmpty(trip) && namedByCities(trip), keptLabel(trip)];
  return (
    <li>
      <button
        type="button"
        className={styles.trip}
        aria-current={isOpen ? 'true' : undefined}
        onClick={() => {
          onOpen(trip);
        }}
      >
        {cover ? (
          <img className={styles.cover} src={cover} alt="" loading="lazy" />
        ) : (
          <span className={styles.cover}>
            <Icon name="bag" />
          </span>
        )}
        <span>
          <b>{name}</b>{' '}
          <small className={trip.date ? styles.dated : undefined}>{whenLabel(trip)}</small>{' '}
          <small>{about.filter(Boolean).join(', ') || '아직 담은 곳이 없어요'}</small>{' '}
          {isOpen && <em>담을 일정</em>}
        </span>
      </button>
      <TripMenu trip={trip} isInList />
    </li>
  );
}
