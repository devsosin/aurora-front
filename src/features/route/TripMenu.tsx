import type { ReactNode, SyntheticEvent } from 'react';
import { useState } from 'react';
import { Dialog, dialogActions } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import type { Option } from '../../components/choice';
import { ask } from '../../components/choice';
import {
  copyTrip,
  dateTrip,
  deleteTrip,
  renameTrip,
  startTrip,
} from '../../components/tripActions';
import { Button, field, primaryButton } from '../../components/ui';
import { MAX_NAME, namedByCities, tripName } from '../../lib/trip/cities';
import { useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import styles from './route.module.css';

interface TripMenuProps {
  trip: Trip;
  /** In the list of all trips: a copy is another row there, and does not open. */
  isInList?: boolean;
  /** For the only trip: words instead of the dots. A second trip starts from here too. */
  label?: string;
}

/** What can be done with a trip as a whole */
export function TripMenu({ trip, isInList = false, label }: TripMenuProps) {
  const { trips } = useTrips();
  const [form, setForm] = useState<{ asks: 'name' | 'date'; at: Element } | null>(null);
  const name = tripName(trip, trips);
  const close = () => {
    setForm(null);
  };
  const open = (at: Element) => {
    const more: Option[] = [
      {
        label: '이름 바꾸기',
        icon: 'pen',
        run: () => {
          setForm({ asks: 'name', at });
        },
      },
      {
        label: trip.date ? '출발일 바꾸기' : '출발일 정하기',
        icon: 'calendar',
        run: () => {
          setForm({ asks: 'date', at });
        },
      },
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
      options: label ? [{ label: '새 일정 만들기', icon: 'plus', run: startTrip }, ...more] : more,
    });
  };
  return (
    <>
      <button
        type="button"
        className={label ? styles.more : styles.dots}
        aria-label={label ? undefined : `${name} 일정, 이름 바꾸기나 삭제 등`}
        aria-haspopup="dialog"
        onClick={(event) => {
          open(event.currentTarget);
        }}
      >
        {label ?? <Icon name="more" />}
      </button>
      {form?.asks === 'name' && <NameForm trip={trip} at={form.at} onClose={close} />}
      {form?.asks === 'date' && <DateForm trip={trip} at={form.at} onClose={close} />}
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

function DateForm({ trip, at, onClose }: FormProps) {
  const [date, setDate] = useState(trip.date);
  return (
    <OneField
      title="언제 출발하세요?"
      text="첫날만 고르면 나머지 날짜는 일정에 맞춰 정해져요."
      at={at}
      onClose={onClose}
      onSave={() => {
        dateTrip(trip, date);
      }}
      other={
        trip.date ? (
          <Button
            onClick={() => {
              onClose();
              dateTrip(trip, '');
            }}
          >
            출발일 지우기
          </Button>
        ) : (
          <Button onClick={onClose}>취소</Button>
        )
      }
    >
      <input
        type="date"
        className={field}
        aria-label="출발일"
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        value={date}
        onChange={(event) => {
          setDate(event.target.value);
        }}
      />
    </OneField>
  );
}
