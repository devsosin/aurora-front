import type { ReactNode, Ref } from 'react';
import { Icon } from '../../components/Icon';
import { TripDates } from '../../components/TripDates';
import { openTrip } from '../../components/tripActions';
import { citiesOfTrip, tripName } from '../../lib/trip/cities';
import { isPast } from '../../lib/trip/dates';
import { datedCount } from '../../lib/trip/kept';
import { currentTrip, useTrip, useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { TripMenu } from './TripMenu';
import { useShare } from './share';
import styles from './route.module.css';

/** The way back to all trips, where another one is made: there is one from the first trip on. */
export function BackToList({ onOpen }: { onOpen: () => void }) {
  if (useTrips().trips.length === 0) return null;
  return (
    <button type="button" className={styles.toList} onClick={onOpen}>
      <Icon name="back" />
      일정 목록
    </button>
  );
}

/** The name of the open trip, as in the list of all */
export function useTripTitle() {
  const data = useTrips();
  return data.trips.length > 0 ? tripName(currentTrip(data), data.trips) : '내 일정';
}

interface TripNameProps {
  ref?: Ref<HTMLHeadingElement>;
  as: 'h1' | 'h2';
}

/** The name of the open trip, when it is, and what can be done with it, all in one row */
export function TripName({ ref, as }: TripNameProps) {
  const title = useTripTitle();
  const hasTrips = useTrips().trips.length > 0;
  const trip = useTrip();
  const { start, dialogs } = useShare();
  return (
    <div className={styles.nameRow}>
      <TripTitle ref={ref} as={as}>
        {title}
      </TripTitle>
      {/* Before the first trip there is nothing to give dates to. */}
      {hasTrips && <TripDates trip={trip} isShort />}
      {trip.id && <TripMenu trip={trip} onShare={datedCount(trip) > 0 ? start : undefined} />}
      {dialogs}
    </div>
  );
}

/** Tells of a trip to the city that one looks at. Nothing changes before the button is pressed. */
export function OtherTrip({ city, onOpen }: { city: string; onOpen?: (trip: Trip) => void }) {
  const data = useTrips();
  const isHere = (trip: Trip) => citiesOfTrip(trip).includes(city);
  if (isHere(currentTrip(data))) return null;
  const other = data.trips.findLast((trip) => isHere(trip) && !isPast(trip));
  if (!other) return null;
  return (
    <p className={styles.other}>
      {city} 일정이 따로 있어요.{' '}
      <button
        type="button"
        onClick={() => {
          openTrip(other.id);
          onOpen?.(other);
        }}
      >
        {city} 일정 보기
      </button>
    </p>
  );
}

interface TripTitleProps extends TripNameProps {
  children: ReactNode;
}

/** Gets the focus when it takes the place of another one. */
export const TripTitle = ({ ref, as: Heading, children }: TripTitleProps) => (
  <Heading ref={ref} className={styles.title} tabIndex={-1}>
    {children}
  </Heading>
);
