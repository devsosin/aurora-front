import { positionOf } from '../lib/trip/days';
import { isPlanned } from '../lib/trip/marks';
import { useTrip } from '../lib/trip/store';
import type { SavedPlace } from '../lib/trip/types';
import { EMPTY_TRIP } from '../lib/trip/types';
import { GIVE_DAY, KEEP, KEPT } from '../lib/words';
import { Icon } from './Icon';
import { colorVar, dayColor } from './dayColor';
import { choosePlaceDay, keepPlace } from './routeActions';
import styles from './routeButtons.module.css';
import { primaryButton, secondaryButton } from './ui';

interface KeepProps {
  place: SavedPlace;
  /** That another trip has it */
  mark?: string;
  /** Closed for good: it can only be taken out */
  isClosed?: boolean;
  /** As wide as the page, with words. Without it, for a row of a list */
  isWide?: boolean;
}

/**
 * The one button of a place. The first press keeps it for the trip, the next ones open what can be
 * done with it then: another day, or out of the trip.
 */
export function KeepButton({ place, mark, isClosed = false, isWide = false }: KeepProps) {
  const trip = useTrip();
  // The places of a trip that is over can be added again.
  const { days, places } = isPlanned(trip) ? trip : EMPTY_TRIP;
  const day = positionOf(days, place.id)?.day;
  const isDated = day !== undefined;
  const isKept = isDated || places.some(({ id }) => id === place.id);
  if (isClosed && !isKept) return null;

  const next = isClosed ? '빼기' : isDated ? '날짜 바꾸기' : GIVE_DAY;
  const now = isDated ? `${day + 1}일차에 ${KEPT}` : KEPT;
  const classes = isWide
    ? [isKept ? secondaryButton : primaryButton, isKept && styles.kept]
    : [styles.icon, isKept && styles.kept];
  return (
    <button
      type="button"
      className={[...classes, isDated && styles.dated].filter(Boolean).join(' ')}
      style={isDated ? colorVar(dayColor(day)) : undefined}
      aria-label={
        isKept
          ? `${place.name}, ${now}. ${next}`
          : isWide
            ? undefined
            : `${place.name}${mark ? `, ${mark}.` : ''} ${KEEP}`
      }
      aria-haspopup={isKept ? 'dialog' : undefined}
      onClick={(event) => {
        if (isKept) choosePlaceDay(place, isClosed, event.currentTarget);
        else keepPlace(place, event.currentTarget);
      }}
    >
      {isDated ? !isWide && <span>{day + 1}일차</span> : <Icon name={isKept ? 'check' : 'plus'} />}
      {isWide && (
        <>
          {!isKept ? KEEP : isDated ? now : `${now} · ${next}`}
          {isKept && <Icon name="down" />}
        </>
      )}
    </button>
  );
}
