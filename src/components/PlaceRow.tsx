import { Link } from '@tanstack/react-router';
import type { PlacePin } from '../lib/api/types';
import type { ListSearch } from '../lib/search';
import { line } from '../lib/words';
import { Icon, categoryIcon } from './Icon';
import { useHoveredPlace } from './mapStage';
import { photoOf } from './photos';
import { AddIconButton } from './routeButtons';
import styles from './PlaceRow.module.css';

interface PlaceRowProps {
  place: PlacePin;
  city: string;
  search: ListSearch;
  reason?: string;
  meta: string;
}

/** One place of a list, linked with its pin on the map by hover and focus. */
export function PlaceRow({ place, city, search, reason, meta }: PlaceRowProps) {
  const [hovered, setHovered] = useHoveredPlace();
  const photo = photoOf(place.id);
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
          <img className={styles.thumb} src={photo.small} alt="" loading="lazy" />
        ) : (
          <span className={styles.thumb}>
            <Icon name={categoryIcon(place.category)} />
          </span>
        )}
        <span>
          <span className={styles.name}>{place.name}</span>
          {reason && <span className={styles.reason}>{line(reason)}</span>}
          <span className={styles.meta}>{meta}</span>
        </span>
      </Link>
      <AddIconButton city={city} place={place} />
    </li>
  );
}
