import type { ReactNode, SyntheticEvent } from 'react';
import { useState } from 'react';
import { Dialog, dialogActions } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import type { Option } from '../../components/choice';
import { ask } from '../../components/choice';
import { askDates } from '../../components/dateChoice';
import { copyTrip, deleteTrip, renameTrip } from '../../components/tripActions';
import { Button, field, primaryButton } from '../../components/ui';
import { MAX_NAME, namedByCities, tripName } from '../../lib/trip/cities';
import { useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import styles from './route.module.css';

interface TripMenuProps {
  trip: Trip;
  /** In the list of all trips: a copy is another row there, and does not open. */
  isInList?: boolean;
  /** Only for the open trip, when it has something to share */
  onShare?: () => void;
}

/** What can be done with a trip as a whole */
export function TripMenu({ trip, isInList = false, onShare }: TripMenuProps) {
  const { trips } = useTrips();
  const [renamesAt, setRenamesAt] = useState<Element | null>(null);
  const name = tripName(trip, trips);
  const close = () => {
    setRenamesAt(null);
  };
  const open = (at: Element) => {
    const options: Option[] = [
      ...(onShare ? [{ label: '공유', icon: 'share' as const, run: onShare }] : []),
      {
        label: '이름 바꾸기',
        icon: 'pen',
        run: () => {
          setRenamesAt(at);
        },
      },
      // The open trip has its date button beside the menu.
      ...(isInList
        ? [
            {
              label: trip.date ? '여행 날짜 바꾸기' : '여행 날짜 정하기',
              icon: 'calendar' as const,
              run: () => {
                askDates({ tripId: trip.id, at });
              },
            },
          ]
        : []),
      {
        label: '일정 복사하기',
        icon: 'copy',
        run: () => {
          copyTrip(trip, !isInList);
        },
      },
      {
        label: '일정 삭제',
        icon: 'close',
        isApart: true,
        run: () => {
          deleteTrip(trip);
        },
      },
    ];
    ask({
      title: name,
      at,
      options,
    });
  };
  return (
    <>
      <button
        type="button"
        className={styles.dots}
        aria-label={`${name} 일정, ${onShare ? '공유나 이름 바꾸기' : '이름 바꾸기나 삭제'} 등`}
        aria-haspopup="dialog"
        onClick={(event) => {
          open(event.currentTarget);
        }}
      >
        <Icon name="more" />
      </button>
      {renamesAt && <NameForm trip={trip} at={renamesAt} onClose={close} />}
    </>
  );
}

interface FormProps {
  trip: Trip;
  at: Element;
  onClose: () => void;
}

interface OneFieldProps extends Pick<FormProps, 'at' | 'onClose'> {
  title: string;
  text: string;
  onSave: () => void;
  /** Instead of saving */
  other: ReactNode;
  children: ReactNode;
}

function OneField({ title, text, at, onClose, onSave, other, children }: OneFieldProps) {
  const save = (event: SyntheticEvent) => {
    event.preventDefault();
    onClose();
    onSave();
  };
  return (
    <Dialog title={title} at={at} onClose={onClose}>
      <p>{text}</p>
      <form className={styles.oneField} onSubmit={save}>
        {children}
        <div className={dialogActions}>
          {other}
          <button type="submit" className={primaryButton}>
            저장
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Without a name the trip goes by its cities again. */
function NameForm({ trip, at, onClose }: FormProps) {
  const [name, setName] = useState(trip.name);
  return (
    <OneField
      title="일정 이름"
      text="비워 두면 도시 이름으로 보여요."
      at={at}
      onClose={onClose}
      onSave={() => {
        renameTrip(trip, name);
      }}
      other={<Button onClick={onClose}>취소</Button>}
    >
      <input
        className={field}
        aria-label="일정 이름"
        placeholder={namedByCities(trip)}
        maxLength={MAX_NAME}
        // Opened by a press on its button
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        value={name}
        onChange={(event) => {
          setName(event.target.value);
        }}
      />
    </OneField>
  );
}
