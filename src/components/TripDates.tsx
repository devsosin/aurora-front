import { lastDate, rangeLabel, shortRange, whenNext } from '../lib/trip/dates';
import type { Trip } from '../lib/trip/types';
import { Icon } from './Icon';
import styles from './TripDates.module.css';
import { askDates } from './dateChoice';

interface TripDatesProps {
  trip: Trip;
  /** Beside a name: the days alone. Those who listen, and the calendar, still get the year. */
  isShort?: boolean;
}

/** When a trip is, and the way to its calendar */
export function TripDates({ trip, isShort = false }: TripDatesProps) {
  const { id, date } = trip;
  const last = lastDate(trip);
  const range = date && (isShort ? whenNext(date, last) : rangeLabel(date, last));
  return (
    <button
      type="button"
      className={isShort ? `${styles.dates} ${styles.short}` : styles.dates}
      data-trip-dates
      aria-label={range ? `여행 날짜 ${range}, 바꾸기` : undefined}
      aria-haspopup="dialog"
      onClick={(event) => {
        askDates({ tripId: id, at: event.currentTarget });
      }}
    >
      <Icon name="calendar" />
      {(isShort ? date && shortRange(date, last) : range) || '여행 날짜 정하기'}
      {!isShort && <Icon name="down" />}
    </button>
  );
}
