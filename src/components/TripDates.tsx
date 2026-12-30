import { lastDate, rangeLabel } from '../lib/trip/dates';
import type { Trip } from '../lib/trip/types';
import { Icon } from './Icon';
import styles from './TripDates.module.css';
import { askDates } from './dateChoice';

/** When a trip is, and the way to its calendar */
export function TripDates({ trip }: { trip: Trip }) {
  const { id, date } = trip;
  const range = date && rangeLabel(date, lastDate(trip));
  return (
    <button
      type="button"
      className={styles.dates}
      data-trip-dates
      aria-label={range ? `여행 날짜 ${range}, 바꾸기` : undefined}
      aria-haspopup="dialog"
      onClick={(event) => {
        askDates({ tripId: id, at: event.currentTarget });
      }}
    >
      <Icon name="calendar" />
      {range || '여행 날짜 정하기'}
      <Icon name="down" />
    </button>
  );
}
