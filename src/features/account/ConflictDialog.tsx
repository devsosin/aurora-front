// One trip was changed here and on another device. Both are there until one says otherwise.
import { useState } from 'react';
import { Dialog, dialogActions } from '../../components/Dialog';
import { showToast } from '../../components/toast';
import { Button } from '../../components/ui';
import { tripName } from '../../lib/trip/cities';
import type { Conflict } from '../../lib/trip/receive';
import { useTrips } from '../../lib/trip/store';
import { settle } from '../../lib/trip/sync';
import styles from './accountMenu.module.css';
import { differenceOf } from './difference';
import { summaryOf } from './summary';

type Answer = Parameters<typeof settle>[1];

export function ConflictDialog({ conflict }: { conflict: Conflict }) {
  const { trips } = useTrips();
  const [answer, setAnswer] = useState<Answer>('both');
  const mine = trips.find(({ id }) => id === conflict.mine);
  const theirs = trips.find(({ id }) => id === conflict.theirs);
  if (!mine || !theirs) return null;
  const name = tripName(theirs, trips);
  // With its name if that is one of the things that differ
  const about = (trip: typeof mine) =>
    mine.name === theirs.name ? summaryOf(trip) : `${tripName(trip, trips)}, ${summaryOf(trip)}`;
  // What both versions are, and below it what sets this one apart
  const choices: [Answer, string, string, string?][] = [
    ['both', '둘 다 남기기', '일정이 두 개가 돼요'],
    ['mine', '이 기기에서 고친 일정만', about(mine), differenceOf(mine, theirs)],
    ['theirs', '다른 기기에서 고친 일정만', about(theirs), differenceOf(theirs, mine)],
  ];
  const title = `'${name}' 일정을 두 기기에서 다르게 고쳤어요`;
  return (
    <Dialog
      title={title}
      hasClose
      onClose={() => {
        settle(conflict, 'both');
      }}
    >
      <div className={styles.choices} role="radiogroup" aria-label={title}>
        {choices.map(([value, label, hint, difference]) => (
          <label key={value} className={styles.choice}>
            <input
              type="radio"
              name="conflict"
              checked={answer === value}
              onChange={() => {
                setAnswer(value);
              }}
            />
            <b>{label}</b>
            <small>{hint}</small>
            {difference && <small className={styles.difference}>{difference}</small>}
          </label>
        ))}
      </div>
      <div className={`${dialogActions} ${styles.only}`}>
        <Button
          primary
          onClick={() => {
            const undo = settle(conflict, answer);
            if (undo) {
              showToast(answer === 'both' ? '둘 다 남겼어요' : '고른 일정을 남겼어요', undo);
            }
          }}
        >
          이대로 남기기
        </Button>
      </div>
    </Dialog>
  );
}
