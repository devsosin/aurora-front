import { useState } from 'react';
import { Dialog, dialogActions } from '../../components/Dialog';
import { Icon, categoryIcon } from '../../components/Icon';
import { photoOf } from '../../components/photos';
import { nameOf } from '../../components/tell';
import { takeFrom } from '../../components/tripActions';
import { Button, secondaryButton } from '../../components/ui';
import { isPast } from '../../lib/trip/dates';
import { newPlaces, sourceFor } from '../../lib/trip/marks';
import { currentTrip, useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import styles from './route.module.css';

/** Takes places over from an earlier trip to the same city. It is there only when there is one. */
export function PickFromTrip() {
  const data = useTrips();
  const open = currentTrip(data);
  const from = sourceFor(data, open);
  const [isAsking, setIsAsking] = useState(false);
  if (!from) return null;
  return (
    <>
      <button
        type="button"
        className={`${secondaryButton} ${styles.pickFrom}`}
        aria-haspopup="dialog"
        onClick={() => {
          setIsAsking(true);
        }}
      >
        <Icon name="bag" />
        {isPast(from) ? '지난' : '다른'} 일정에서 골라 담기
      </button>
      {isAsking && (
        <PickDialog
          from={from}
          open={open}
          onClose={() => {
            setIsAsking(false);
          }}
        />
      )}
    </>
  );
}

function PickDialog({ from, open, onClose }: { from: Trip; open: Trip; onClose: () => void }) {
  const [chosen, setChosen] = useState<number[]>([]);
  return (
    <Dialog title="또 가고 싶은 곳을 골라 주세요" onClose={onClose}>
      <p>고른 곳은 {nameOf(from)}에도 그대로 남아요.</p>
      <ul className={styles.picks}>
        {newPlaces(from, open).map(({ id, name, category }) => {
          const photo = photoOf(id);
          return (
            <li key={id}>
              <label>
                <input
                  type="checkbox"
                  checked={chosen.includes(id)}
                  onChange={(event) => {
                    const others = chosen.filter((other) => other !== id);
                    setChosen(event.target.checked ? [...others, id] : others);
                  }}
                />
                {photo ? (
                  <img className={styles.thumb} src={photo.small} alt="" loading="lazy" />
                ) : (
                  <span className={styles.thumb}>
                    <Icon name={categoryIcon(category)} />
                  </span>
                )}
                {name}
              </label>
            </li>
          );
        })}
      </ul>
      <div className={dialogActions}>
        <Button onClick={onClose}>취소</Button>
        <Button
          primary
          disabled={chosen.length === 0}
          onClick={() => {
            onClose();
            takeFrom(from, chosen);
          }}
        >
          {chosen.length > 0 ? `${chosen.length}곳 담기` : '담기'}
        </Button>
      </div>
    </Dialog>
  );
}
