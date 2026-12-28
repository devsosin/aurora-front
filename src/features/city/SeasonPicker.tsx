import type { SeasonalPlaces } from '../../lib/api/types';
import { seasonKey, seasonName } from '../../lib/seasons';
import styles from './city.module.css';

interface SeasonPickerProps {
  /** What the city is known for. Undefined between cities and from older servers */
  seasonal?: SeasonalPlaces[];
  chosen?: string;
  onChange: (season: string | undefined) => void;
}

/** Only the places of one season. The chosen one stays while the map moves to other cities. */
export function SeasonPicker({ seasonal = [], chosen, onChange }: SeasonPickerProps) {
  const labels = seasonal.map(seasonKey);
  if (chosen && !labels.includes(chosen)) labels.push(chosen);
  if (labels.length === 0) return null;
  return (
    <div className={styles.seasons} role="group" aria-labelledby="seasons">
      <span id="seasons">특별 시즌</span>
      {labels.map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === chosen}
          onClick={() => {
            onChange(key === chosen ? undefined : key);
          }}
        >
          <span>{seasonName(key)}</span>
        </button>
      ))}
    </div>
  );
}
