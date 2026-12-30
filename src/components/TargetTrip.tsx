import { tripName } from '../lib/trip/cities';
import { hasSeveral } from '../lib/trip/kept';
import { currentTrip, useTrips } from '../lib/trip/store';
import { Icon } from './Icon';
import styles from './TargetTrip.module.css';
import { chooseTarget } from './tripActions';

/** Into which of several trips a place goes, and the way to another one */
export function TargetTrip() {
  const data = useTrips();
  if (!hasSeveral(data)) return null;
  const name = tripName(currentTrip(data), data.trips);
  return (
    <button
      type="button"
      className={styles.target}
      aria-label={`담을 일정 ${name}, 바꾸기`}
      aria-haspopup="dialog"
      onClick={(event) => {
        chooseTarget(event.currentTarget);
      }}
    >
      <span>담을 일정</span>
      <b>{name}</b>
      <Icon name="down" />
    </button>
  );
}
