import type { PlacePin } from '../lib/api/types';
import { hasPlace } from '../lib/trip/days';
import { useTrip } from '../lib/trip/store';
import { Icon } from './Icon';
import { togglePlace } from './routeActions';
import styles from './routeButtons.module.css';
import { Button } from './ui';

interface AddProps {
  city: string;
  place: PlacePin;
}

export function AddButton({ city, place }: AddProps) {
  const isIn = hasPlace(useTrip(city).days, place.id);
  return (
    <Button
      primary={!isIn}
      pressed={isIn}
      onClick={() => {
        togglePlace(city, place);
      }}
    >
      <Icon name={isIn ? 'check' : 'plus'} />
      {isIn ? '경로에 담았어요' : '경로에 담기'}
    </Button>
  );
}

/** The same for a row of a list */
export function AddIconButton({ city, place }: AddProps) {
  const isIn = hasPlace(useTrip(city).days, place.id);
  return (
    <button
      type="button"
      className={isIn ? `${styles.icon} ${styles.on}` : styles.icon}
      aria-label={`${place.name} ${isIn ? '경로에서 빼기' : '경로에 담기'}`}
      onClick={() => {
        togglePlace(city, place);
      }}
    >
      <Icon name={isIn ? 'check' : 'plus'} />
    </button>
  );
}

interface SaveProps {
  name: string;
  saved: boolean;
  onToggle: () => void;
}

export function SaveButton({ name, saved, onToggle }: SaveProps) {
  return (
    <button
      type="button"
      className={saved ? `${styles.save} ${styles.filled}` : styles.save}
      aria-label={`${name} 저장`}
      aria-pressed={saved}
      onClick={onToggle}
    >
      <Icon name="bookmark" />
    </button>
  );
}
