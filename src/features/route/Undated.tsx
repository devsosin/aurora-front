import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Icon, categoryIcon } from '../../components/Icon';
import { useHoveredPlace } from '../../components/mapStage';
import { photoOf } from '../../components/photos';
import { choosePlaceDay, editNote, removeFromRoute } from '../../components/routeActions';
import { statusLine } from '../../lib/facts';
import type { ListSearch } from '../../lib/search';
import { citiesOfTrip } from '../../lib/trip/cities';
import { useTrip } from '../../lib/trip/store';
import type { SavedPlace } from '../../lib/trip/types';
import { UNDATED, line } from '../../lib/words';
import { Note } from './Note';
import { PickFromTrip } from './PickFromTrip';
import { useFromTrip } from './fromTrip';
import { usePlaceNow } from './placeNow';
import styles from './route.module.css';

/** More of them would push the days out of sight. */
const MOST = 4;
const FEW = 3;

interface UndatedProps {
  /** The open one */
  city: string;
  search: ListSearch;
  /** A place is about to leave the list, or its row: the focus must go on from there. */
  onLeave: (id: number) => void;
}

/** The places of the trip whose day is not chosen yet */
export function Undated({ city, search, onLeave }: UndatedProps) {
  const trip = useTrip();
  const { days, places } = trip;
  const [showsAll, setShowsAll] = useState(false);
  const shown =
    days.length > 0 && places.length > MOST && !showsAll ? places.slice(0, FEW) : places;
  const namesCity = citiesOfTrip(trip).length > 1;
  return (
    <div className={styles.undated} data-undated>
      <h3 className={styles.zoneHead}>
        {UNDATED} {places.length > 0 && <b>{places.length}</b>}
      </h3>
      {places.length === 0 ? (
        <p className={styles.hint}>장소 목록에서 +를 누르면 여기에 모여요.</p>
      ) : (
        days.length === 0 && (
          <p className={styles.hint}>날짜를 정하면 아래에 1일차부터 차례로 나와요.</p>
        )
      )}
      <ul>
        {shown.map((place) => (
          <Row
            key={place.id}
            place={place}
            namesCity={namesCity}
            search={place.city === city ? search : {}}
            onLeave={onLeave}
          />
        ))}
      </ul>
      {shown.length < places.length && (
        <button
          type="button"
          className={styles.fold}
          onClick={() => {
            setShowsAll(true);
          }}
        >
          {places.length - shown.length}곳 더 보기
          <Icon name="down" />
        </button>
      )}
      <PickFromTrip />
    </div>
  );
}

interface RowProps extends Pick<UndatedProps, 'search' | 'onLeave'> {
  place: SavedPlace;
  /** The trip leads through several. */
  namesCity: boolean;
}

function Row({ place, namesCity, search, onLeave }: RowProps) {
  const { id, name, city, note } = place;
  const [, setHovered] = useHoveredPlace();
  const { ref, status, reason: found } = usePlaceNow(id);
  const isClosed = status?.kind === 'closed';
  const photo = photoOf(id);
  const reason = place.reason ?? found;
  const about = [namesCity && city, status ? statusLine(status) : reason && line(reason)].filter(
    Boolean,
  );
  return (
    <li
      ref={ref}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setHovered(id);
      }}
      onPointerLeave={() => {
        setHovered(null);
      }}
    >
      <div className={styles.waiting} data-row={id}>
        {photo ? (
          <img
            className={isClosed ? `${styles.thumb} ${styles.closed}` : styles.thumb}
            src={photo.small}
            alt=""
            loading="lazy"
            draggable={false}
          />
        ) : (
          <span className={styles.thumb}>
            <Icon name={categoryIcon(place.category)} />
          </span>
        )}
        <Link
          to="/city/$city/place/$placeId"
          params={{ city, placeId: String(id) }}
          search={search}
          state={useFromTrip()}
          draggable={false}
        >
          <b>{name}</b>
          {about.length > 0 && (
            <small className={status && styles.status}>{about.join(', ')}</small>
          )}
        </Link>
        <button
          type="button"
          className={styles.when}
          data-place={id}
          aria-label={`${name}, ${isClosed ? '빼기' : '날짜 정하기'}`}
          aria-haspopup={isClosed ? undefined : 'dialog'}
          onClick={(event) => {
            setHovered(null);
            onLeave(id);
            if (isClosed) removeFromRoute(id);
            else choosePlaceDay(place, false, event.currentTarget);
          }}
        >
          {isClosed ? '빼기' : '날짜 정하기'}
        </button>
      </div>
      {note && (
        <Note
          name={name}
          text={note}
          onChange={(text) => {
            onLeave(id);
            editNote(id, text);
          }}
        />
      )}
    </li>
  );
}
