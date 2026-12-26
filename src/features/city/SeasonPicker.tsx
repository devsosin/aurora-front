import type { SeasonalPlaces } from '../../lib/api/types';
import { seasonKey } from '../../lib/seasons';
import type { ThemeKey } from '../../lib/themes';
import { themeLabel } from '../../lib/themes';
import styles from './city.module.css';

interface SeasonPickerProps {
  /** Undefined from older servers */
  seasonal?: SeasonalPlaces[];
  chosen?: string;
  themes: ThemeKey[];
  onChange: (season: string | undefined) => void;
  /** The pressed button is about to go away */
  onGone: () => void;
}

/** Puts the places of one season on top. It hides none. */
export function SeasonPicker({ seasonal, chosen, themes, onChange, onGone }: SeasonPickerProps) {
  if (!seasonal) return null;
  const labels = seasonal.map((group) => ({ key: seasonKey(group), count: group.places.length }));
  // The theme can leave the chosen label without places: it must still be possible to turn it off.
  const isMissing =
    chosen !== undefined && themes.length > 0 && !labels.some(({ key }) => key === chosen);
  if (isMissing) labels.push({ key: chosen, count: 0 });
  if (labels.length === 0) return null;
  return (
    <>
      <div className={styles.seasons} role="group" aria-labelledby="seasons">
        <span id="seasons">때를 맞추면</span>
        {labels.map(({ key, count }) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === chosen}
            onClick={() => {
              if (count === 0) onGone();
              onChange(key === chosen ? undefined : key);
            }}
          >
            <span>{key}</span> <small>{count}곳</small>
          </button>
        ))}
      </div>
      {isMissing && (
        <p className={styles.noSeason}>
          {themeLabel(themes)} 장소 중에는 {chosen}에 맞춰 갈 곳이 없어요.
        </p>
      )}
    </>
  );
}
