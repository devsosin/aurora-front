import type { ReactNode, Ref } from 'react';
import { Icon } from '../../components/Icon';
import { TripDates } from '../../components/TripDates';
import { openTrip } from '../../components/tripActions';
import { citiesOfTrip, tripName } from '../../lib/trip/cities';
import { isPast } from '../../lib/trip/dates';
import { datedCount, hasSeveral, keptLabel, placeCount } from '../../lib/trip/kept';
import { currentTrip, useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { ShareButton } from './ShareButton';
import { TripMenu } from './TripMenu';
import styles from './route.module.css';

/** The way back to all trips. It is there only when there are several. */
export function BackToList({ onOpen }: { onOpen: () => void }) {
  if (!hasSeveral(useTrips())) return null;
  return (
    <button type="button" className={styles.toList} onClick={onOpen}>
      <Icon name="back" />
      일정 목록
    </button>
  );
}

/** What can be done with the open trip. The only one has its menu at the end of the list. */
export function TripButtons() {
  const data = useTrips();
  const trip = currentTrip(data);
  return (
    <>
      {datedCount(trip) > 0 && <ShareButton />}
      {hasSeveral(data) && trip.id && <TripMenu trip={trip} />}
    </>
  );
}

/** Under its name: when the trip is, and how much is in it. The dates say how many days it has. */
export function TripAbout() {
  const data = useTrips();
  const trip = currentTrip(data);
  const count = trip.date ? placeCount(trip) : 0;
  const about = count > 0 ? `${count}곳` : keptLabel(trip);
  // Before the first trip there is nothing to give dates to.
  if (data.trips.length === 0) return null;
  return (
    <div className={styles.about}>
      <TripDates trip={trip} />
      {about && <span>{about}</span>}
    </div>
  );
}

/** Of several trips it is the name of the open one. */
export function useTripTitle() {
  const data = useTrips();
  return hasSeveral(data) ? tripName(currentTrip(data), data.trips) : '내 일정';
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

interface TripTitleProps {
  ref?: Ref<HTMLHeadingElement>;
  as: 'h1' | 'h2';
  children: ReactNode;
}

/** Gets the focus when it takes the place of another one. */
export const TripTitle = ({ ref, as: Heading, children }: TripTitleProps) => (
  <Heading ref={ref} className={styles.title} tabIndex={-1}>
    {children}
  </Heading>
);
