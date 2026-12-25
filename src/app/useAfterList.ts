import { useIsFetching } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/** A page starts its requests a moment after it shows. */
const START_MS = 50;
/** A slow list must not keep the map away. */
const LONGEST_WAIT_MS = 3000;

/** True once the first list is there: the large map library must not take its bandwidth. */
export function useAfterList() {
  const isLoading = useIsFetching() > 0;
  const [isDue, setIsDue] = useState(false);
  useEffect(() => {
    if (isDue) return;
    const timer = setTimeout(
      () => {
        setIsDue(true);
      },
      isLoading ? LONGEST_WAIT_MS : START_MS,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [isDue, isLoading]);
  return isDue;
}
