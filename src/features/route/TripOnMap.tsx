import { useEffect, useId, useRef } from 'react';
import { Icon } from '../../components/Icon';
import type { ListSearch } from '../../lib/search';
import { tripName } from '../../lib/trip/cities';
import { keptLabel } from '../../lib/trip/kept';
import { currentTrip, useTrips } from '../../lib/trip/store';
import { ShareButton } from './ShareButton';
import { CheckLink, TripBody } from './TripBody';
import styles from './route.module.css';

interface TripOnMapProps {
  city: string;
  search: ListSearch;
  isOpen: boolean;
  onToggle: () => void;
}

/** On wide screens, a button on the map that opens the trip in its place. */
export function TripOnMap({ city, search, isOpen, onToggle }: TripOnMapProps) {
  const data = useTrips();
  const trip = currentTrip(data);
  const hasDays = trip.days.length > 0;
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  // Into the card, and back to the button. One takes the place of the other.
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (wasOpen.current === isOpen) return;
    wasOpen.current = isOpen;
    button.current?.focus({ preventScroll: true });
  }, [isOpen]);

  if (!isOpen) {
    return (
      <button
        ref={button}
        type="button"
        className={styles.folded}
        aria-expanded="false"
        onClick={onToggle}
      >
        <b>내 일정</b> <span>{keptLabel(data) || tripName(trip)}</span>
        <Icon name="down" />
      </button>
    );
  }
  return (
    // Escape is only another way to its button.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <aside
      id={id}
      className={styles.card}
      aria-label="내 일정"
      onKeyDown={({ key, target }) => {
        if (key === 'Escape' && !(target as Element).closest('dialog, textarea')) onToggle();
      }}
    >
      <div className={styles.cardHead}>
        <h2>내 일정</h2>
        <span>{keptLabel(data)}</span>
        {hasDays && <ShareButton />}
        <button
          ref={button}
          type="button"
          className={styles.dots}
          aria-label="내 일정 접기"
          aria-expanded="true"
          aria-controls={id}
          onClick={onToggle}
        >
          <Icon name="up" />
        </button>
      </div>
      <div className={styles.cardBody}>
        <TripBody city={city} search={search} />
      </div>
      {hasDays && (
        <div className={styles.cardFoot}>
          <CheckLink city={city} search={search} />
        </div>
      )}
    </aside>
  );
}
