import { useQuery } from '@tanstack/react-query';
import { use, useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { MapStageContext } from '../../components/mapStage';
import { citiesQuery } from '../../lib/api/queries';
import type { ListSearch } from '../../lib/search';
import { citiesOfTrip } from '../../lib/trip/cities';
import { datedCount, hasSeveral, keptLabel } from '../../lib/trip/kept';
import { currentTrip, useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { CheckLink, TripBody } from './TripBody';
import { BackToList, TripAbout, TripButtons, TripTitle, useTripTitle } from './TripHead';
import { TripList } from './TripList';
import styles from './route.module.css';

interface TripOnMapProps {
  city: string;
  search: ListSearch;
  isOpen: boolean;
  onToggle: () => void;
  /** To the list of another city. Left out where the page has none */
  onGo?: (city: string) => void;
}

/** On wide screens, a button on the map that opens the trip in its place. */
export function TripOnMap({ city, search, isOpen, onToggle, onGo }: TripOnMapProps) {
  const data = useTrips();
  const trip = currentTrip(data);
  const title = useTripTitle();
  const hasOthers = hasSeveral(data);
  const { data: cities } = useQuery(citiesQuery);
  const { showDay } = use(MapStageContext);
  /** After another one was opened: to its places, and with the list to one of its cities */
  const goTo = (opened: Trip) => {
    const own = citiesOfTrip(opened);
    const next = own.find((one) => cities?.some((known) => known.city === one)) ?? own[0];
    const places = [...opened.days.flat(), ...opened.places];
    if (next && onGo && !own.includes(city)) onGo(next);
    else if (places.length > 0) showDay(places);
  };
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  // Into the card, and back to the button. One takes the place of the other.
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (wasOpen.current === isOpen) return;
    wasOpen.current = isOpen;
    button.current?.focus({ preventScroll: true });
  }, [isOpen]);

  // It always opens with the trip. The list takes its place until one is chosen.
  const [asksForList, setAsksForList] = useState(false);
  if (asksForList && !(isOpen && hasOthers)) setAsksForList(false);
  const showsList = asksForList && isOpen && hasOthers;
  const heading = useRef<HTMLHeadingElement>(null);
  const showedList = useRef(showsList);
  useEffect(() => {
    if (showedList.current === showsList) return;
    showedList.current = showsList;
    if (isOpen) heading.current?.focus({ preventScroll: true });
  }, [showsList, isOpen]);

  if (!isOpen) {
    return (
      <button
        ref={button}
        type="button"
        className={styles.folded}
        aria-expanded="false"
        onClick={onToggle}
      >
        <b>내 일정</b> <span>{keptLabel(trip) || title}</span>
        <Icon name="down" />
      </button>
    );
  }
  const hasDays = datedCount(trip) > 0;
  const fold = (
    <button
      ref={button}
      type="button"
      className={styles.dots}
      aria-label="내 일정 접기"
      aria-expanded="true"
      aria-controls={id}
      onClick={onToggle}
    >
      <Icon name="up" />
    </button>
  );
  return (
    // Escape is only another way to its button.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <aside
      id={id}
      className={styles.card}
      aria-label="내 일정"
      onKeyDown={({ key, target }) => {
        if (key !== 'Escape' || (target as Element).closest('dialog, textarea')) return;
        if (showsList) setAsksForList(false);
        else onToggle();
      }}
    >
      {showsList ? (
        <>
          <div className={styles.cardHead}>
            <TripTitle ref={heading} as="h2">
              일정 목록
            </TripTitle>
            {fold}
          </div>
          <div className={styles.cardBody}>
            <TripList
              onOpen={(chosen) => {
                setAsksForList(false);
                if (chosen) goTo(chosen);
              }}
            />
          </div>
        </>
      ) : (
        <>
          {hasOthers ? (
            <>
              <div className={`${styles.cardHead} ${styles.steps}`}>
                <BackToList
                  onOpen={() => {
                    setAsksForList(true);
                  }}
                />
                <TripButtons />
                {fold}
              </div>
              <div className={styles.cardTitle}>
                <TripTitle ref={heading} as="h2">
                  {title}
                </TripTitle>
                <TripAbout />
              </div>
            </>
          ) : (
            <div className={styles.cardHead}>
              <h2>{title}</h2>
              <TripButtons />
              {fold}
            </div>
          )}
          {!hasOthers && (
            <div className={styles.cardTitle}>
              <TripAbout />
            </div>
          )}
          <div key={trip.id} className={styles.cardBody}>
            <TripBody city={city} search={search} onOpen={goTo} />
          </div>
          {hasDays && (
            <div className={styles.cardFoot}>
              <CheckLink city={city} search={search} />
            </div>
          )}
        </>
      )}
    </aside>
  );
}
