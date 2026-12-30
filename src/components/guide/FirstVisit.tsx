import type { ComponentType } from 'react';
import { useEffect, useState } from 'react';
import type { GuideProps } from './Guide';
import { isFirstVisit, startGuide } from './visit';

interface FirstVisitProps {
  way: GuideProps['way'];
  /** False while it is not known whether the page has what its address promises */
  isReady?: boolean;
}

/** The guide, for whoever is here for the first time. Nobody else loads it, and no page waits for it. */
export function FirstVisit({ way, isReady = true }: FirstVisitProps) {
  const [isDue] = useState(isFirstVisit);
  const [Guide, setGuide] = useState<ComponentType<GuideProps> | null>(null);
  useEffect(() => {
    if (!isDue) return;
    let isLeft = false;
    import('./Guide').then(
      ({ default: Loaded }) => {
        if (isReady && !isLeft && startGuide()) setGuide(() => Loaded);
      },
      () => undefined, // Without the guide the page is still whole.
    );
    return () => {
      isLeft = true;
    };
  }, [isDue, isReady]);
  return (
    Guide && (
      <Guide
        way={way}
        onEnd={() => {
          setGuide(null);
        }}
      />
    )
  );
}
