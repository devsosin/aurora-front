import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { use, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { IconName } from '../../components/Icon';
import { Icon } from '../../components/Icon';
import { colorVar, dayColor } from '../../components/dayColor';
import { MapStageContext, useHoveredPlace } from '../../components/mapStage';
import { PanelContext } from '../../components/panel';
import {
  choosePlaceDay,
  editNote,
  joinRoute,
  moveInRoute,
  splitRoute,
} from '../../components/routeActions';
import { showToast } from '../../components/toast';
import { chooseDayWay } from '../../components/tripActions';

import { hidden } from '../../components/ui';
import { statusLine } from '../../lib/facts';
import { distanceKm, distanceLabel } from '../../lib/geo';
import type { ListSearch } from '../../lib/search';
import { cityList, citiesOf } from '../../lib/trip/cities';
import { addDays, shortDay } from '../../lib/trip/dates';
import { dayKm, nextPosition, splitHint } from '../../lib/trip/days';
import { hasSeveral } from '../../lib/trip/kept';
import { useTrips, currentTrip } from '../../lib/trip/store';
import type { TripPlace } from '../../lib/trip/types';
import { DragHint, rememberDrag } from './DragHint';
import { Note } from './Note';
import { useFromTrip } from './fromTrip';
import { Undated } from './Undated';
import { createDrag } from './drag';
import { isClosedNow, usePlaceNow } from './placeNow';
import styles from './route.module.css';

interface RouteDaysProps {
  /** The open one: the search belongs to it */
  city: string;
  search: ListSearch;
}

const STEPS: Partial<Record<string, -1 | 1>> = {
  ArrowUp: -1,
  ArrowLeft: -1,
  ArrowDown: 1,
  ArrowRight: 1,
};

/** The places without a day, and the days, with everything that changes them. */
export function RouteDays({ city, search }: RouteDaysProps) {
  const data = useTrips();
  const { days, notes, date } = currentTrip(data);
  const hasOthers = hasSeveral(data);
  const client = useQueryClient();
  const [, setHovered] = useHoveredPlace();
  const { showDay } = use(MapStageContext);
  const panel = use(PanelContext);
  const isOneCity = citiesOf(days.flat()).length < 2;
  const list = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);

  const drag = useRef<ReturnType<typeof createDrag>>(null);
  useEffect(() => {
    if (!list.current || !mark.current) return;
    const own = createDrag(list.current, {
      mark: mark.current,
      makeRoom: panel.makeRoom,
      onMove: (id, to) => {
        if (to && isClosedNow(client, id)) {
          showToast('폐업한 곳이라 날짜를 정할 수 없어요.');
          return;
        }
        rememberDrag();
        moveInRoute(id, to);
      },
    });
    drag.current = own;
    return own.detach;
  }, [panel, client]);
  // Another tab changed them: what is dragged may be gone.
  useLayoutEffect(() => () => drag.current?.cancel(), [data]);

  // What had the focus is gone or somewhere else after the change.
  const focusNext = useRef('');
  useEffect(() => {
    if (!focusNext.current) return;
    const part = list.current?.querySelector<HTMLElement>(focusNext.current) ?? list.current;
    focusNext.current = '';
    part?.focus({ preventScroll: true });
    part?.scrollIntoView({ block: 'nearest' });
  }, [days]);
  /** Its button opened a choice, and may be gone after it: the place is in another list then. */
  const leaving = useRef(0);
  useEffect(() => {
    if (!leaving.current || document.activeElement !== document.body) return;
    const button = list.current?.querySelector<HTMLElement>(
      `button[data-place="${leaving.current}"]`,
    );
    leaving.current = 0;
    (button ?? list.current)?.focus({ preventScroll: true });
  }, [data]);
  const onLeave = (id: number) => {
    leaving.current = id;
  };

  /** The place before the line that a finger has opened */
  const [opened, setOpened] = useState<number | null>(null);
  useEffect(() => {
    if (opened === null) return;
    const close = ({ target }: Event) => {
      if (target instanceof Element && target.closest(`[data-after="${opened}"]`)) return;
      setOpened(null);
    };
    document.addEventListener('pointerdown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
    };
  }, [opened]);
  const line = (id: number, run: () => void) => ({
    after: id,
    isOpen: opened === id,
    onOpen: () => {
      setOpened(id);
    },
    onPress: (byKey: boolean) => {
      setOpened(null);
      if (byKey) focusNext.current = `[data-after="${id}"]`;
      run();
    },
  });

  const isBorder = days.some((day) => day.at(-1)?.id === opened);

  const placeCount = days.flat().length;

  return (
    <>
      {placeCount > 1 && <DragHint />}
      <div ref={list} className={styles.days} tabIndex={-1}>
        <Undated city={city} search={search} onLeave={onLeave} />
        {days.map((day, dayIndex) => {
          const lastPlace = day.at(-1);
          return (
            <section key={dayIndex} style={colorVar(dayColor(dayIndex))}>
              <h3 className={styles.day}>
                {days.length > 1 && day.length > 0 ? (
                  <button
                    type="button"
                    title="지도에서 보기"
                    onClick={() => {
                      showDay(day);
                    }}
                  >
                    {dayIndex + 1}일차
                    <Icon name="place" />
                  </button>
                ) : (
                  `${dayIndex + 1}일차`
                )}
                {date && (
                  <time dateTime={addDays(date, dayIndex)}>
                    {shortDay(addDays(date, dayIndex))}
                  </time>
                )}
                {!isOneCity && day.length > 0 && <b>{cityList(day)}</b>}
                {day.length > 0 && (
                  <span>{day.length > 1 ? `직선거리 ${distanceLabel(dayKm(day))}` : '한 곳'}</span>
                )}
                {hasOthers && day.length > 0 && (
                  <button
                    type="button"
                    className={styles.dots}
                    aria-label={`${dayIndex + 1}일차, 다른 일정으로 옮기거나 복사하기`}
                    aria-haspopup="dialog"
                    onClick={(event) => {
                      chooseDayWay(
                        dayIndex,
                        `${cityList(day)} ${day.length}곳`,
                        event.currentTarget,
                      );
                    }}
                  >
                    <Icon name="more" />
                  </button>
                )}
              </h3>
              <SplitHint day={day} />
              {day.length === 0 && (
                <p className={styles.emptyDay} data-empty-day>
                  아직 장소가 없어요
                </p>
              )}
              <ol>
                {day.map((place, index) => {
                  const next = day[index + 1];
                  const note = notes[place.id];
                  const distance = next && distanceLabel(distanceKm(place, next));
                  return (
                    <li
                      key={place.id}
                      onPointerEnter={(event) => {
                        if (event.pointerType === 'mouse') setHovered(place.id);
                      }}
                      onPointerLeave={() => {
                        setHovered(null);
                      }}
                    >
                      <div className={styles.stop} data-row={place.id}>
                        {/* Screen readers pass the arrow keys on, or their own gesture, only here. */}
                        <span
                          className={styles.number}
                          role="slider"
                          tabIndex={0}
                          aria-label={`${place.name} 순서`}
                          aria-orientation="vertical"
                          aria-valuemin={1}
                          aria-valuemax={placeCount}
                          aria-valuenow={days.slice(0, dayIndex).flat().length + index + 1}
                          aria-valuetext={`${dayIndex + 1}일차 ${index + 1}번`}
                          data-place={place.id}
                          data-tip="위아래 화살표 키로 순서 바꾸기"
                          onKeyDown={(event) => {
                            const step = STEPS[event.key];
                            if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
                            event.preventDefault();
                            const to = nextPosition(days, place.id, step);
                            if (!to) return;
                            focusNext.current = `[role="slider"][data-place="${place.id}"]`;
                            moveInRoute(place.id, to);
                          }}
                        >
                          {index + 1}
                        </span>
                        <StopLink
                          place={place}
                          namesCity={citiesOf(day).length > 1}
                          search={place.city === city ? search : {}}
                        />
                        <button
                          type="button"
                          className={styles.dots}
                          data-place={place.id}
                          aria-label={`${place.name}, 날짜 바꾸기나 빼기`}
                          aria-haspopup="dialog"
                          onClick={(event) => {
                            setHovered(null);
                            onLeave(place.id);
                            choosePlaceDay(
                              place,
                              isClosedNow(client, place.id),
                              event.currentTarget,
                            );
                          }}
                        >
                          <Icon name="more" />
                        </button>
                      </div>
                      {note && (
                        <Note
                          name={place.name}
                          text={note}
                          onChange={(text) => {
                            // Its buttons go with the note.
                            if (!text.trim()) list.current?.focus({ preventScroll: true });
                            editNote(place.id, text);
                          }}
                        />
                      )}
                      {distance && (
                        <DayCut
                          {...line(place.id, () => {
                            splitRoute(dayIndex, index);
                          })}
                          text="여기서 날짜 나누기"
                          label={`${place.name}에서 다음 장소까지 ${distance}, 여기서 날짜 나누기`}
                          icon="split"
                          className={styles.gap}
                        >
                          {distance}
                        </DayCut>
                      )}
                    </li>
                  );
                })}
              </ol>
              {(days[dayIndex + 1]?.length ?? 0) > 0 && lastPlace && (
                <DayCut
                  {...line(lastPlace.id, () => {
                    joinRoute(dayIndex);
                  })}
                  text="다음 날과 합치기"
                  label={`${dayIndex + 1}일차를 다음 날과 합치기`}
                  icon="join"
                  className={styles.border}
                />
              )}
            </section>
          );
        })}
        <p className={styles.newDay} data-new-day>
          여기에 놓으면 {days.length + 1}일차가 생겨요
        </p>
        <div ref={mark} className={styles.mark} hidden />
      </div>
      <p className={hidden} role="status">
        {opened !== null && `한 번 더 누르면 ${isBorder ? '다음 날과 합쳐요' : '날짜를 나눠요'}`}
      </p>
    </>
  );
}

interface StopLinkProps {
  place: TripPlace;
  namesCity: boolean;
  search: ListSearch;
}

function StopLink({ place: { id, name, city }, namesCity, search }: StopLinkProps) {
  const { ref, status } = usePlaceNow(id);
  return (
    <Link
      ref={ref}
      to="/city/$city/place/$placeId"
      params={{ city, placeId: String(id) }}
      search={search}
      state={useFromTrip()}
      draggable={false}
    >
      {name}
      {namesCity && <small>{` ${city}`}</small>}
      {status && <span className={styles.status}>{statusLine(status)}</span>}
    </Link>
  );
}

interface DayCutProps {
  /** The place before it */
  after: number;
  text: string;
  /** The same, for someone who does not see where it is */
  label: string;
  icon: IconName;
  className: string | undefined;
  isOpen: boolean;
  onOpen: () => void;
  onPress: (byKey: boolean) => void;
  children?: ReactNode;
}

/**
 * Splits or joins days between two places. What it does shows when it is pointed at or has the
 * focus. A finger cannot point: its first tap shows it, and the second one does it.
 */
function DayCut(props: DayCutProps) {
  const { after, text, label, icon, className = '', isOpen, onOpen, onPress, children } = props;
  const pointer = useRef('');
  return (
    <button
      type="button"
      className={`${styles.line} ${className}`}
      aria-label={label}
      data-after={after}
      data-open={isOpen || undefined}
      onPointerDown={(event) => {
        pointer.current = event.pointerType;
      }}
      onClick={(event) => {
        const by = pointer.current;
        pointer.current = '';
        if (by === 'touch' && !isOpen) onOpen();
        // The second click of a double one would take back the first.
        else if (by !== 'mouse' || event.detail < 2) onPress(by === '');
      }}
    >
      {children}
      <span className={styles.lineText}>{text}</span>
      <Icon name={icon} />
    </button>
  );
}

function SplitHint({ day }: { day: TripPlace[] }) {
  const hint = splitHint(day);
  return hint && <p className={styles.hint}>{hint}</p>;
}
