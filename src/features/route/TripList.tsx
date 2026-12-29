import { useState } from 'react';
import { Dialog, dialogActions } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { deleteTrip, openTrip, renameTrip, startTrip } from '../../components/routeActions';
import { Button, field } from '../../components/ui';
import { citiesOf, tripName } from '../../lib/trip/cities';
import { undatedOf } from '../../lib/trip/kept';
import { useTrip, useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { UNDATED, countLabel } from '../../lib/words';
import styles from './route.module.css';

interface OpenProps {
  /** Another trip was opened. */
  onOpen?: (trip: Trip) => void;
}

/** Someone with one trip needs no name for it, and finds the list below its days. */
function useHasNames() {
  const { trips } = useTrips();
  const trip = useTrip();
  return trip.name !== '' || trips.some(({ id }) => id !== trip.id);
}

/** Which of several trips this is, and the way to the others. */
export function TripHead({ city, onOpen }: OpenProps & { city: string }) {
  const { trips } = useTrips();
  const trip = useTrip();
  const [isOpen, setIsOpen] = useState(false);
  if (!useHasNames()) return null;
  const isHere = ({ days }: Trip) => citiesOf(days.flat()).includes(city);
  const other = isHere(trip) ? undefined : trips.findLast(isHere);
  return (
    <>
      <button
        type="button"
        className={styles.tripName}
        aria-haspopup="dialog"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        <span>{tripName(trip)}</span>
        <Icon name="down" />
      </button>
      {other && (
        <p className={styles.other}>
          {city} 일정이 따로 있어요.{' '}
          <button
            type="button"
            onClick={() => {
              openTrip(other.id);
            }}
          >
            {city} 일정 보기
          </button>
        </p>
      )}
      {isOpen && (
        <TripList
          onOpen={onOpen}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      )}
    </>
  );
}

/** The same list for someone who has only one trip so far */
export function TripsButton({ onOpen }: OpenProps) {
  const [isOpen, setIsOpen] = useState(false);
  if (useHasNames()) return null;
  return (
    <>
      <button
        type="button"
        className={styles.more}
        aria-haspopup="dialog"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        일정 목록 보기
      </button>
      {isOpen && (
        <TripList
          onOpen={onOpen}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      )}
    </>
  );
}

function TripList({ onOpen, onClose }: OpenProps & { onClose: () => void }) {
  const data = useTrips();
  const { trips, currentId } = data;
  const [renaming, setRenaming] = useState('');
  return (
    <Dialog title="일정 목록" onClose={onClose}>
      <ul className={styles.trips}>
        {trips.map((trip) => (
          <li key={trip.id}>
            {trip.id === renaming ? (
              <NameField
                trip={trip}
                onDone={() => {
                  setRenaming('');
                }}
              />
            ) : (
              <>
                <button
                  type="button"
                  className={styles.trip}
                  aria-current={trip.id === currentId ? 'true' : undefined}
                  onClick={() => {
                    onClose();
                    if (trip.id === currentId) return;
                    openTrip(trip.id);
                    onOpen?.(trip);
                  }}
                >
                  <span>{tripName(trip)}</span>{' '}
                  <small>
                    {trip.days.length > 0 ? countLabel(trip.days) : '날짜를 정한 곳이 없어요'}
                  </small>
                </button>
                <button
                  type="button"
                  aria-label={`${tripName(trip)} 일정 이름 바꾸기`}
                  onClick={() => {
                    setRenaming(trip.id);
                  }}
                >
                  이름 변경
                </button>
                <button
                  type="button"
                  aria-label={`${tripName(trip)} 일정 삭제`}
                  onClick={() => {
                    // The way back is a toast, which a dialog would cover.
                    onClose();
                    deleteTrip(trip);
                  }}
                >
                  삭제
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {undatedOf(data).length > 0 && <p>&apos;{UNDATED}&apos;인 곳은 어느 일정에서나 보여요.</p>}
      <div className={dialogActions}>
        <Button onClick={onClose}>닫기</Button>
        <Button
          primary
          onClick={() => {
            onClose();
            startTrip();
          }}
        >
          새 일정 만들기
        </Button>
      </div>
    </Dialog>
  );
}

const MAX_NAME = 30;

/** Without a name the trip goes by its cities again. */
function NameField({ trip, onDone }: { trip: Trip; onDone: () => void }) {
  const [name, setName] = useState(trip.name);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        renameTrip(trip, name);
        onDone();
      }}
    >
      <input
        className={field}
        aria-label="일정 이름"
        placeholder={tripName({ ...trip, name: '' })}
        maxLength={MAX_NAME}
        // Opened by a press on its button
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        value={name}
        onChange={(event) => {
          setName(event.target.value);
        }}
      />
      <button type="submit">저장</button>
    </form>
  );
}
