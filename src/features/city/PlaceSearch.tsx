import { useEffect, useEffectEvent, useState } from 'react';
import { Icon } from '../../components/Icon';
import styles from './city.module.css';

const WAIT_MS = 300;
/** Longest name the API accepts */
const MAX_LENGTH = 255;

interface PlaceSearchProps {
  value: string;
  onSearch: (name: string) => void;
}

/** Searches when the typing pauses. Mount it anew (`key`) to empty it from outside. */
export function PlaceSearch({ value, onSearch }: PlaceSearchProps) {
  const [text, setText] = useState(value);
  const search = useEffectEvent((name: string) => {
    if (name !== value) onSearch(name);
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
