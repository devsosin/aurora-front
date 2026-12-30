import { tripName } from '../lib/trip/cities';
import { isPast } from '../lib/trip/dates';
import { hasSeveral } from '../lib/trip/kept';
import { isPlanned } from '../lib/trip/marks';
import { currentTrip, useTrips } from '../lib/trip/store';
import { Icon } from './Icon';
import styles from './TargetTrip.module.css';
import { chooseTarget } from './tripActions';

/** Into which of several trips a place goes, or into one that is over, and the way to another one */
export function TargetTrip() {
  const data = useTrips();
  const trip = currentTrip(data);
  if (!hasSeveral(data) && isPlanned(trip)) return null;
  const name = tripName(trip, data.trips);
  const isOver = isPast(trip);
  return (
    <button
      type="button"
      className={styles.target}
      aria-label={`담을 일정 ${name}${isOver ? ', 지난 일정' : ''}, 바꾸기`}
      aria-haspopup="dialog"
      onClick={(event) => {
        chooseTarget(event.currentTarget);
      }}
    >
      <span>담을 일정</span>
      <b>{name}</b>
      {isOver && <small>지난 일정</small>}
      <Icon name="down" />
    </button>
  );
}
