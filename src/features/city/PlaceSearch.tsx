import { useEffect, useEffectEvent, useState } from 'react';
import { Icon } from '../../components/Icon';
import styles from './city.module.css';

const WAIT_MS = 300;
/** Longest name the API accepts */
const MAX_LENGTH = 255;

interface PlaceSearchProps {
  /** The searched name, from the URL */
  value: string;
  /** What else chooses the list: another one ends the search. */
  scope: string;
  onSearch: (name: string) => void;
}

/**
 * Searches when the typing pauses, also within a Korean syllable that is still being composed. The
 * input stays the same element, and its own searches never write to it: a new element or text would
 * take the focus, close the keyboard of a phone and break the syllable.
 */
export function PlaceSearch({ value, scope, onSearch }: PlaceSearchProps) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState({ value, scope });
  /** Searches from here that are not in the URL yet */
  const [sent, setSent] = useState<string[]>([]);
  if (seen.value !== value || seen.scope !== scope) {
    setSeen({ value, scope });
    const own = seen.scope === scope ? sent.indexOf(value) : -1;
    setSent(own < 0 ? [] : sent.slice(own + 1));
    if (own < 0) setText(value);
  }
  const search = useEffectEvent((name: string) => {
    if (name === (sent.at(-1) ?? value)) return;
    setSent([...sent, name]);
    onSearch(name);
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      search(text.trim());
    }, WAIT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text]);
  return (
    <label className={styles.find}>
      <Icon name="search" />
      <input
        type="search"
        placeholder="장소 이름"
        aria-label="장소 이름 검색"
        autoComplete="off"
        maxLength={MAX_LENGTH}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
    </label>
  );
}
