import { useRef } from 'react';
import type { ThemeCount } from '../../lib/api/types';
import type { ThemeKey } from '../../lib/themes';
import { offeredThemes, parseThemes } from '../../lib/themes';
import styles from './city.module.css';

interface ThemePickerProps {
  chosen: ThemeKey[];
  /** Of the open view, if known */
  counts?: ThemeCount[];
  onChange: (themes: ThemeKey[]) => void;
}

/** The first question of the page. Several themes mean places of any of them, as in the API. */
export function ThemePicker({ chosen, counts, onChange }: ThemePickerProps) {
  const all = useRef<HTMLButtonElement>(null);
  const offered = offeredThemes(counts, chosen);
  const toggle = (key: ThemeKey) => {
    // A theme without places goes away when it is turned off: the focus must not go with it.
    if (!offeredThemes(counts).some((theme) => theme.key === key)) all.current?.focus();
    onChange(
      chosen.includes(key) ? chosen.filter((k) => k !== key) : parseThemes([...chosen, key]),
    );
  };
  if (offered.length === 0) return null;
  return (
    <section className={styles.themes} aria-labelledby="themes">
      <h2 id="themes">
        무엇을 하고 싶으세요?<span>여러 개 골라도 돼요</span>
      </h2>
      <div className={styles.themeList} role="group" aria-labelledby="themes">
        <button
          ref={all}
          type="button"
          aria-pressed={chosen.length === 0}
          onClick={() => {
            onChange([]);
          }}
        >
          전체
        </button>
        {offered.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={chosen.includes(key)}
            onClick={() => {
              toggle(key);
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
