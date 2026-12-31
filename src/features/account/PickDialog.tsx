// Which trips of this device go into the account too. The others stay where they are.
import { useState } from 'react';
import { Dialog, dialogActions } from '../../components/Dialog';
import { showToast } from '../../components/toast';
import { Button } from '../../components/ui';
import { tripName } from '../../lib/trip/cities';
import { deviceTrips, moveToAccount } from '../../lib/trip/slots';
import { readAccount } from '../../lib/trip/storage';
import styles from './accountMenu.module.css';
import { summaryOf } from './summary';

const NO_ROOM = '이 기기의 저장 공간이 모자라 저장하지 못했어요.';

export function PickDialog({ accountId, onDone }: { accountId: number; onDone: () => void }) {
  // As it was asked: what is chosen does not change under the finger.
  const [trips] = useState(() => deviceTrips(accountId));
  const [ids, setIds] = useState(() => trips.map(({ id }) => id));
  const [problem, setProblem] = useState('');
  const close = () => {
    onDone();
    // It also closes when the account changes: nothing is to be said then.
    if (readAccount()?.accountId === accountId) {
      showToast('이 기기의 일정은 계정 메뉴에서 볼 수 있어요');
    }
  };
  const take = () => {
    const count = moveToAccount(accountId, ids);
    if (count === null) {
      setProblem(NO_ROOM);
      return;
    }
    onDone();
    showToast(`일정 ${count}개를 계정에 저장했어요`);
  };
  return (
    <Dialog title="이 기기의 일정도 계정에 저장할까요?" hasClose onClose={close}>
      <div className={styles.choices}>
        {trips.map((trip) => (
          <label key={trip.id} className={styles.choice}>
            <input
              type="checkbox"
              checked={ids.includes(trip.id)}
              onChange={(event) => {
                const isChosen = event.target.checked;
                setIds((now) =>
                  isChosen ? [...now, trip.id] : now.filter((id) => id !== trip.id),
                );
              }}
            />
            <b>{tripName(trip, trips)}</b>
            <small>{summaryOf(trip)}</small>
          </label>
        ))}
      </div>
      <p className={styles.say}>고르지 않은 일정은 이 기기에만 남아요.</p>
      {problem && (
        <p className={styles.bad} role="alert">
          {problem}
        </p>
      )}
      <div className={dialogActions}>
        <Button onClick={close}>저장하지 않기</Button>
        <Button primary onClick={take} disabled={ids.length === 0}>
          {ids.length > 0 ? `${ids.length}개 저장하기` : '저장하기'}
        </Button>
      </div>
    </Dialog>
  );
}
