import type { KeyboardEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { dayAfterKey, monthOf, sameDay, titleOf, weeksOf } from '../lib/trip/calendar';
import {
  MAX_DAYS,
  countDays,
  dayLabel,
  lastDate,
  longDate,
  rangeLabel,
  today,
} from '../lib/trip/dates';
import { lostDays } from '../lib/trip/move';
import { useTrips } from '../lib/trip/store';
import type { Trip } from '../lib/trip/types';
import { EMPTY_TRIP } from '../lib/trip/types';
import { UNDATED } from '../lib/words';
import styles from './DatesView.module.css';
import { Dialog, dialogActions } from './Dialog';
import { Icon } from './Icon';
import { askDates, useDateChoice } from './dateChoice';
import { dateTrip } from './tripActions';
import { Button } from './ui';

/** The first and the last day of a trip, chosen in one calendar */
export function DatesView() {
  const choice = useDateChoice();
  const { trips } = useTrips();
  if (!choice) return null;
  const { tripId, isOffer = false, at } = choice;
  const trip = tripId ? trips.find(({ id }) => id === tripId) : EMPTY_TRIP;
  // Another tab has deleted it.
  if (!trip) return null;
  return <Calendar key={tripId} trip={trip} isOffer={isOffer} at={at} />;
}

interface CalendarProps {
  trip: Trip;
  isOffer: boolean;
  at?: Element;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function Calendar({ trip, isOffer, at }: CalendarProps) {
  const now = today();
  const hasDates = trip.date !== '';
  const [first, setFirst] = useState(trip.date);
  const [last, setLast] = useState(hasDates ? lastDate(trip) : '');
  /** The one that the keyboard is on. Its month is shown. */
  const [current, setCurrent] = useState(trip.date || now);
  const [pointed, setPointed] = useState('');
  const month = monthOf(current);
  const titleId = useId();
  const table = useRef<HTMLTableElement>(null);

  // At the start, and wherever a key leads
  const isFocusDue = useRef(true);
  useEffect(() => {
    if (!isFocusDue.current) return;
    isFocusDue.current = false;
    table.current
      ?.querySelector<HTMLElement>(`[data-date="${current}"]`)
      ?.focus({ preventScroll: true });
  }, [current]);

  const close = () => {
    askDates(null);
    // What asked can be gone by now. The browser gives the focus back a moment later.
    setTimeout(() => {
      if (document.activeElement !== document.body) return;
      document.querySelector<HTMLElement>('[data-trip-dates]')?.focus({ preventScroll: true });
    });
  };

  const isAsking = first !== '' && last === '';
  const isTooFar = (date: string) => isAsking && date > first && countDays(first, date) > MAX_DAYS;
  const press = (date: string) => {
    setCurrent(date);
    if (isTooFar(date)) return;
    if (isAsking && date >= first) setLast(date);
    else {
      setFirst(date);
      setLast('');
    }
  };
  const onKeyDown = (event: KeyboardEvent, date: string) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = dayAfterKey(date, event.key);
    if (!next) return;
    event.preventDefault();
    isFocusDue.current = true;
    setCurrent(next);
    setPointed('');
  };

  const end = last || (isAsking && pointed > first && !isTooFar(pointed) ? pointed : '');
  const count = last ? countDays(first, last) : 0;
  const lost = last ? lostDays(trip, count).length : 0;
  const text = last
    ? rangeLabel(first, last)
    : isAsking
      ? '돌아오는 날을 골라 주세요. 당일 여행이면 같은 날을 한 번 더 눌러 주세요.'
      : '출발일을 골라 주세요.';

  return (
    <Dialog title={isOffer ? '언제 떠나세요?' : '여행 날짜'} at={at} isWide onClose={close}>
      <p className={styles.said} role="status">
        {last ? <b>{text}</b> : text}
        {lost > 0 && (
          <span>
            {' '}
            {count + 1}일차부터 담아 둔 {lost}곳은 &apos;{UNDATED}&apos;으로 옮겨져요.
          </span>
        )}
      </p>
      <div className={styles.month}>
        <button
          type="button"
          aria-label="이전 달"
          onClick={() => {
            setCurrent(sameDay(current, -1));
          }}
        >
          <Icon name="back" />
        </button>
        <h3 id={titleId} aria-live="polite">
          {titleOf(month)}
        </h3>
        <button
          type="button"
          aria-label="다음 달"
          onClick={() => {
            setCurrent(sameDay(current, 1));
          }}
        >
          <Icon name="next" />
        </button>
      </div>
      <table
        ref={table}
        role="grid"
        className={styles.days}
        aria-labelledby={titleId}
        onPointerLeave={() => {
          setPointed('');
        }}
      >
        <thead>
          <tr>
            {WEEKDAYS.map((day) => (
              <th key={day} scope="col" abbr={`${day}요일`}>
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeksOf(month).map((week, i) => (
            <tr key={i}>
              {week.map((date, day) => {
                if (!date) return <td key={day} />;
                const isFirst = date === first;
                const isLast = date === end;
                const isBetween = end !== '' && date > first && date < end;
                const role = [
                  isFirst && '출발일',
                  date === last && '돌아오는 날',
                  last && isBetween && '여행 중',
                ].filter(Boolean);
                return (
                  <td
                    key={day}
                    role="gridcell"
                    aria-selected={isFirst || date === last || (last !== '' && isBetween)}
                    className={[
                      isFirst && end && end !== first && styles.first,
                      isLast && end !== first && styles.last,
                      isBetween && styles.between,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <button
                      type="button"
                      data-date={date}
                      tabIndex={date === current ? 0 : -1}
                      className={isFirst || isLast ? styles.end : undefined}
                      aria-label={[
                        `${longDate(date).split(' ')[0] ?? ''} ${dayLabel(date, 0)}`,
                        ...role,
                      ].join(', ')}
                      aria-current={date === now ? 'date' : undefined}
                      aria-disabled={isTooFar(date) || undefined}
                      onClick={() => {
                        press(date);
                      }}
                      onKeyDown={(event) => {
                        onKeyDown(event, date);
                      }}
                      onPointerEnter={(event) => {
                        if (event.pointerType === 'mouse') setPointed(date);
                      }}
                    >
                      {Number(date.slice(8))}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className={dialogActions}>
        <Button
          onClick={() => {
            close();
            if (hasDates) dateTrip(trip, '');
          }}
        >
          {hasDates ? '날짜 지우기' : isOffer ? '나중에 정하기' : '취소'}
        </Button>
        <Button
          primary
          disabled={!last}
          onClick={() => {
            close();
            dateTrip(trip, first, count);
          }}
        >
          이 날짜로 정하기
        </Button>
      </div>
      <button type="button" className={styles.close} aria-label="닫기" onClick={close}>
        <Icon name="close" />
      </button>
    </Dialog>
  );
}
