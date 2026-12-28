import { Link } from '@tanstack/react-router';
import { use, useEffect, useRef } from 'react';
import { Icon } from '../../components/Icon';
import { colorVar, dayColor } from '../../components/dayColor';
import { MapStageContext, useHoveredPlace } from '../../components/mapStage';
import {
  editNote,
  joinRoute,
  moveInRoute,
  removeFromRoute,
  splitRoute,
} from '../../components/routeActions';
import { distanceKm, distanceLabel } from '../../lib/geo';
import type { ListSearch } from '../../lib/search';
import { cityList, citiesOf } from '../../lib/trip/cities';
import { dayKm, splitHint } from '../../lib/trip/days';
import { useTrip } from '../../lib/trip/store';
import type { TripPlace } from '../../lib/trip/types';
import { Note } from './Note';
import styles from './route.module.css';

interface RouteDaysProps {
  /** The open one: the search belongs to it */
  city: string;
  search: ListSearch;
}

/** The days of the user's route, with everything that changes them. */
export function RouteDays({ city, search }: RouteDaysProps) {
  const { days, notes } = useTrip();
  const [, setHovered] = useHoveredPlace();
  const { showDay } = use(MapStageContext);
  const isOneCity = citiesOf(days.flat()).length < 2;
  const list = useRef<HTMLDivElement>(null);

  // A pressed button may be gone after the change: another day has the place, or none has it.
  const pressed = useRef<{ id: number; step: -1 | 1 } | null>(null);
  useEffect(() => {
    if (!pressed.current || !list.current) return;
    const { id, step } = pressed.current;
    pressed.current = null;
    const button = (to: number) =>
      list.current?.querySelector<HTMLElement>(`[data-move="${id},${to}"]:enabled`);
    (button(step) ?? button(-step) ?? list.current).focus({ preventScroll: true });
  }, [days]);

  const lastDay = days.length - 1;
  const move = (id: number, step: -1 | 1) => {
    pressed.current = { id, step };
    moveInRoute(id, step);
  };

  return (
    <div ref={list} className={styles.days} tabIndex={-1}>
      {days.map((day, dayIndex) => (
        <section key={dayIndex} style={colorVar(dayColor(dayIndex))}>
          <h3 className={styles.day}>
            {days.length > 1 ? (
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
            {!isOneCity && <b>{cityList(day)}</b>}
            <span>{day.length > 1 ? `직선거리 ${distanceLabel(dayKm(day))}` : '한 곳'}</span>
          </h3>
          <SplitHint day={day} />
          <ol>
            {day.map((place, index) => {
              const next = day[index + 1];
              const note = notes[place.id];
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
                  <div className={styles.stop}>
                    <span className={styles.number}>{index + 1}</span>
                    <Link
                      to="/city/$city/place/$placeId"
                      params={{ city: place.city, placeId: String(place.id) }}
                      search={place.city === city ? search : {}}
                    >
                      {place.name}
                      {citiesOf(day).length > 1 && <small>{` ${place.city}`}</small>}
                    </Link>
                    <StopButtons
                      place={place}
                      isFirst={dayIndex === 0 && index === 0}
                      isLast={dayIndex === lastDay && !next}
                      onMove={(step) => {
                        move(place.id, step);
                      }}
                      onRemove={() => {
                        setHovered(null);
                        list.current?.focus({ preventScroll: true });
                        removeFromRoute(place);
                      }}
                    />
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
                  {next && (
                    <div className={styles.gap}>
                      <span>{distanceLabel(distanceKm(place, next))}</span>
                      <button
                        type="button"
                        aria-label={`${place.name} 다음부터 다음 날로 나누기`}
                        onClick={() => {
                          splitRoute(dayIndex, index);
                        }}
                      >
                        여기서 날짜 나누기
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {dayIndex < lastDay && (
            <button
              type="button"
              className={styles.join}
              aria-label={`${dayIndex + 1}일차를 다음 날과 합치기`}
              onClick={() => {
                joinRoute(dayIndex);
              }}
            >
              다음 날과 합치기
            </button>
          )}
        </section>
      ))}
    </div>
  );
}

function SplitHint({ day }: { day: TripPlace[] }) {
  const hint = splitHint(day);
  return hint && <p className={styles.hint}>{hint}</p>;
}

interface StopButtonsProps {
  place: TripPlace;
  isFirst: boolean;
  isLast: boolean;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}

function StopButtons({ place, isFirst, isLast, onMove, onRemove }: StopButtonsProps) {
  return (
    <span className={styles.controls}>
      <button
        type="button"
        data-move={`${place.id},-1`}
        disabled={isFirst}
        aria-label={`${place.name} 앞으로`}
        onClick={() => {
          onMove(-1);
        }}
      >
        <Icon name="up" />
      </button>
      <button
        type="button"
        data-move={`${place.id},1`}
        disabled={isLast}
        aria-label={`${place.name} 뒤로`}
        onClick={() => {
          onMove(1);
        }}
      >
        <Icon name="down" />
      </button>
      <button type="button" aria-label={`${place.name} 빼기`} onClick={onRemove}>
        <Icon name="close" />
      </button>
    </span>
  );
}
