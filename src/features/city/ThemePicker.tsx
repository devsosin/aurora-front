import type { ThemeKey } from '../../lib/themes';
import { THEMES, parseThemes } from '../../lib/themes';
import styles from './city.module.css';

interface ThemePickerProps {
  chosen: ThemeKey[];
  onChange: (themes: ThemeKey[]) => void;
}

/**
 * The first question of the page. Several themes mean places of any of them, as in the API. All of
 * them are always there: they must not come and go while the map moves.
 */
export function ThemePicker({ chosen, onChange }: ThemePickerProps) {
  return (
    <section className={styles.themes} aria-labelledby="themes">
      <h2 id="themes">
        무엇을 하고 싶으세요?<span>여러 개 골라도 돼요</span>
      </h2>
      <div className={styles.themeList} role="group" aria-labelledby="themes">
        <button
          type="button"
          aria-pressed={chosen.length === 0}
          onClick={() => {
            onChange([]);
          }}
        >
          전체
        </button>
        {THEMES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={chosen.includes(key)}
            onClick={() => {
              onChange(
                chosen.includes(key)
                  ? chosen.filter((other) => other !== key)
                  : parseThemes([...chosen, key]),
              );
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
