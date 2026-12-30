import { Link } from '@tanstack/react-router';
import { useMemo } from 'react';
import type { Checked, DayTrip, PlacePin, SeasonLabel } from '../lib/api/types';
import { statusLine } from '../lib/facts';
import type { ListSearch } from '../lib/search';
import { toPin } from '../lib/trip/days';
import { seasonLine } from '../lib/seasons';
import { dayTripBy, line } from '../lib/words';
import { Icon, categoryIcon } from './Icon';
import { otherMarks } from '../lib/trip/marks';
import { useTrips } from '../lib/trip/store';
import { useHoveredPlace } from './mapStage';
import { photoOf } from './photos';
import { KeepButton } from './routeButtons';
import { hidden } from './ui';
import styles from './PlaceRow.module.css';

interface PlaceRowProps {
  place: PlacePin & Checked & { authorCount?: number };
  /** Of its page */
  city: string;
  /** What it goes by in a trip: the name of its region where there is no city */
  home?: string;
  search: ListSearch;
  reason?: string;
  seasons?: SeasonLabel[];
  /** In a list of the city it is a trip from */
  dayTrip?: DayTrip;
  meta: string;
  /** In a route that is only looked at: the place cannot be added from here */
  order?: number;
  /** Under the row, as plain text */
  note?: string;
}

/** One place of a list, linked with its pin on the map by hover and focus. */
export function PlaceRow({
  place,
  city,
  home = city,
  search,
  reason,
  seasons = [],
  dayTrip,
  meta,
  order,
  note,
}: PlaceRowProps) {
  const [hovered, setHovered] = useHoveredPlace();
  const data = useTrips();
  const mark = useMemo(() => otherMarks(data), [data]).get(place.id);
  const photo = photoOf(place.id);
  const { status } = place;
  const isClosed = status?.kind === 'closed';
  const enter = () => {
    setHovered(place.id);
  };
  const leave = () => {
    setHovered(null);
  };
  return (
    <li
      className={hovered === place.id ? `${styles.row} ${styles.on}` : styles.row}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') enter();
      }}
      onPointerLeave={leave}
    >
      <Link
        className={styles.link}
        to="/city/$city/place/$placeId"
        params={{ city, placeId: String(place.id) }}
        search={search}
        onFocus={enter}
        onBlur={leave}
      >
        {photo ? (
          <img
            className={isClosed ? `${styles.thumb} ${styles.closed}` : styles.thumb}
            src={photo.small}
            alt=""
            loading="lazy"
          />
        ) : (
          <span className={styles.thumb}>
            <Icon name={categoryIcon(place.category)} />
          </span>
        )}
        {order && <span className={styles.order}>{order}</span>}
        <span>
          <span className={styles.name}>{place.name}</span>
          {dayTrip && <CardDayTrip dayTrip={dayTrip} />}
          {status && <span className={styles.status}>{statusLine(status)}</span>}
          {reason && <span className={styles.reason}>{line(reason)}</span>}
          {seasons.length > 0 && <span className={styles.season}>{seasonLine(seasons)}</span>}
          <span className={styles.meta}>{meta}</span>
          {!order && mark && (
            <span className={styles.mark}>
              <Icon name="bag" />
              {mark}
            </span>
          )}
          {note && <span className={styles.note}>{note}</span>}
        </span>
      </Link>
      {!order && (
        <KeepButton
          place={{
            ...toPin(place),
            city: home,
            authorCount: place.authorCount ?? 0,
            reason: reason ?? null,
          }}
          mark={mark}
          isClosed={isClosed}
        />
      )}
    </li>
  );
}

/**
 * Short on every card: whoever sees it has the map, whoever hears it still gets that the distance
 * is a straight one.
 */
function CardDayTrip({ dayTrip }: { dayTrip: DayTrip }) {
  const by = dayTripBy(dayTrip);
  return (
    <span className={styles.trip}>
      당일치기 · 도심에서 <span className={hidden}>직선거리</span> {dayTrip.distanceKm}km
      {by && <span className={styles.by}>{by}</span>}
    </span>
  );
}
