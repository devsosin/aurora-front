// What is done with whole trips, and from one trip to another
import { inOrder, isPast, lastDate, longDate, whenLabel } from '../lib/trip/dates';
import { MAX_NAME, tripName } from '../lib/trip/cities';
import { positionOf } from '../lib/trip/days';
import {
  findPlace,
  isInTrip,
  lostDays,
  putDayIn,
  putIn,
  putRouteIn,
  takeOut,
  takeRouteOut,
  withDates,
  withDays,
  withTrip,
} from '../lib/trip/move';
import { currentTrip, getTrips, updateTrip, updateTrips } from '../lib/trip/store';
import { newId } from '../lib/trip/storage';
import { isPlanned } from '../lib/trip/marks';
import type { TravellerRoute, Trip } from '../lib/trip/types';
import { EMPTY_TRIP } from '../lib/trip/types';
import { TRIP_TAKEN, UNDATED } from '../lib/words';
import type { Option } from './choice';
import { ask } from './choice';
import { askDates } from './dateChoice';
import { photoOf } from './photos';
import { longerText, nameOf, nameOfOpen, tell } from './tell';
import { hideToast, showToast } from './toast';

/** The first photo in it stands for a trip. */
export function coverOf({ days, places }: Pick<Trip, 'days' | 'places'>) {
  for (const { id } of [...days.flat(), ...places]) {
    const photo = photoOf(id);
    if (photo) return photo.small;
  }
  return undefined;
}

export function openTrip(id: string) {
  hideToast();
  const { trips } = getTrips();
  updateTrips({
    trips: trips.map((trip) => (trip.id === id ? { ...trip, opened: Date.now() } : trip)),
    currentId: id,
  });
}

/** It is kept from its first place on. */
export const startTrip = () => {
  openTrip('');
};

const change = (trip: Trip, next: Partial<Trip>) => () =>
  updateTrips({ trips: withTrip(getTrips().trips, { ...trip, ...next }) });

export function renameTrip(trip: Trip, name: string) {
  const next = name.trim();
  if (next !== trip.name) tell(change(trip, { name: next }), '일정 이름을 바꿨어요');
}

/** `count` days from `date` on, or no dates. `EMPTY_TRIP` becomes a new trip. */
export function dateTrip(trip: Trip, date: string, count = 1) {
  if (date === trip.date && (!date || count === trip.days.length)) return;
  const next = withDates(trip, date, count);
  const lost = date ? lostDays(trip, count).length : 0;
  tell(
    trip === EMPTY_TRIP ? () => updateTrip(next, EMPTY_TRIP) : change(trip, next),
    !date
      ? '여행 날짜를 지웠어요'
      : lost > 0
        ? `여행 날짜를 정했어요. ${lost}곳은 '${UNDATED}'으로 옮겼어요.`
        : '여행 날짜를 정했어요',
  );
}

/** `opens`: from its own page one goes on with the copy. */
export function copyTrip(trip: Trip, opens: boolean) {
  const { trips, currentId } = getTrips();
  const name = `${tripName(trip, trips).slice(0, MAX_NAME - COPY.length)}${COPY}`;
  const copy = { ...withDates(trip, ''), id: newId(), name, opened: Date.now() };
  tell(
    () => updateTrips({ trips: [...trips, copy], currentId: opens ? copy.id : currentId }),
    '일정을 복사했어요. 여행 날짜는 새로 정해 주세요.',
  );
}
const COPY = ' 복사본';

export function deleteTrip(trip: Trip) {
  const { trips, currentId } = getTrips();
  const others = trips.filter(({ id }) => id !== trip.id);
  const next = trip.id === currentId ? (inOrder(others).next[0]?.id ?? '') : currentId;
  const name = nameOf(trip);
  tell(() => updateTrips({ trips: others, currentId: next }), `${name}을 삭제했어요`);
}

interface TripChoice {
  title: string;
  text?: string;
  at?: Element;
  /** This one is not offered */
  except?: string;
  /** This one is marked */
  chosen?: string;
  /** Null for a new trip */
  onChoose: (trip: Trip | null) => void;
}

/** One of the trips that are not over yet, or a new one */
function askForTrip({ title, text, at, except, chosen, onChoose }: TripChoice) {
  const { trips } = getTrips();
  // What asked can be a message that is gone by now: the focus goes on from here.
  if (at instanceof HTMLElement) at.focus({ preventScroll: true });
  const { next, past } = inOrder(trips);
  const options: Option[] = [...next, ...past.filter(({ id }) => id === chosen)]
    .filter(({ id }) => id !== except)
    .map((trip) => ({
      label: tripName(trip, trips),
      detail: whenLabel(trip),
      photo: coverOf(trip),
      icon: 'bag',
      isChosen: trip.id === chosen,
      run: () => {
        onChoose(trip);
      },
    }));
  ask({
    title,
    text,
    at: at?.isConnected ? at : undefined,
    options: [
      ...options,
      {
        label: '새 일정',
        icon: 'plus',
        isApart: options.length > 0,
        isChosen: chosen === '',
        run: () => {
          onChoose(null);
        },
      },
    ],
  });
}

/** For a new trip that was started on the way */
export const offerDates = () => ({
  label: '여행 날짜 정하기',
  run: () => {
    askDates({ tripId: getTrips().currentId });
  },
});

/**
 * Before something is added to the open trip. Once after its last day it asks where to, as it is
 * most likely for another trip. Closing the question adds nothing, and the next time it is not
 * asked: the target changes only when the user says so. `put` gets null for a new trip.
 */
export function chooseBeforeAdding(at: Element, isThere: boolean, put: (to: Trip | null) => void) {
  const { trips } = getTrips();
  const open = currentTrip(getTrips());
  if (!isPast(open) || open.afterEnd) {
    put(open);
    return;
  }
  updateTrips({ trips: withTrip(trips, { ...open, afterEnd: 'asked' }) });
  ask({
    title: '어느 일정에 담을까요?',
    text: `${nameOf(open)}은 ${longDate(lastDate(open))}에 끝났어요.`,
    at,
    options: [
      {
        label: '새 일정에 담기',
        icon: 'plus',
        run: () => {
          put(null);
        },
      },
      ...inOrder(trips).next.map((trip): Option => ({
        label: `${nameOf(trip)}에 담기`,
        detail: whenLabel(trip),
        photo: coverOf(trip),
        icon: 'bag',
        run: () => {
          put(trip);
        },
      })),
      ...(isThere
        ? []
        : [
            {
              label: '지난 일정에 담기',
              detail: tripName(open, trips),
              icon: 'bag' as const,
              isApart: true,
              run: () => {
                put(currentTrip(getTrips()));
              },
            },
          ]),
    ],
  });
}

/** Adding to a trip that is over means going on with it. */
export const goOn = (trip: Trip): Trip =>
  isPlanned(trip) ? trip : { ...trip, afterEnd: 'goes on' };

/** Copies places of another trip into the open one, without a day. Their notes come along. */
export function takeFrom(from: Trip, ids: readonly number[]) {
  const open = currentTrip(getTrips());
  const next = ids.reduce((trip, id) => {
    const place = findPlace(from, id);
    return place ? putIn(trip, place) : trip;
  }, open);
  tell(() => updateTrip(next, open), `${ids.length}곳을 '${UNDATED}'으로 담았어요`);
}

/** Where places go from now on. The map and the list stay where they are. */
export function chooseTarget(at: Element) {
  const { currentId } = getTrips();
  askForTrip({
    title: '어느 일정에 담을까요?',
    at,
    chosen: currentId,
    onChoose: (trip) => {
      const id = trip?.id ?? '';
      if (id === currentId) return;
      openTrip(id);
      showToast(`이제부터 ${nameOfOpen()}에 담겨요`, undefined, trip ? undefined : offerDates());
    },
  });
}

/**
 * Changes two trips at once, or the first one alone. The open one stays open. `EMPTY_TRIP` becomes a
 * new one.
 */
function between(from: Trip, to: Trip | null, run: (from: Trip, to: Trip) => [Trip, Trip]) {
  const { trips } = getTrips();
  // Another tab may have changed it since it was offered.
  const known = trips.find(({ id }) => id === to?.id);
  const [left, filled] = run(from, known ?? { ...EMPTY_TRIP, id: newId(), opened: Date.now() });
  const kept = updateTrips({ trips: withTrip(withTrip(trips, left), filled) });
  return { kept, to: filled };
}

/** Moves or copies something of the open trip to another one, and says where it is now. */
function send(
  to: Trip | null,
  run: (from: Trip, to: Trip) => [Trip, Trip],
  text: (to: Trip) => string,
) {
  let filled = to ?? EMPTY_TRIP;
  tell(
    () => {
      const result = between(currentTrip(getTrips()), to, run);
      filled = result.to;
      return result.kept;
    },
    () => text(filled),
  );
}

export type Way = 'move' | 'copy';

/** Without a day there: the days of the other trip are its own. */
export function sendPlace(id: number, way: Way, at?: Element) {
  askForTrip({
    title: way === 'move' ? '어느 일정으로 옮길까요?' : '또 어느 일정에 담을까요?',
    at,
    except: getTrips().currentId,
    onChoose: (trip) => {
      const place = findPlace(currentTrip(getTrips()), id);
      if (!place) return;
      const wasThere = trip !== null && isInTrip(trip, id);
      send(
        trip,
        (from, to) => [way === 'move' ? takeOut(from, id) : from, putIn(to, place)],
        (to) =>
          way === 'move'
            ? `${nameOf(to)}으로 옮겼어요`
            : wasThere
              ? `${nameOf(to)}에 이미 있어요`
              : `${nameOf(to)}에도 담았어요`,
      );
    },
  });
}

/** Right after it was kept: it was meant for another trip. The open one stays the one for the next. */
export function keepElsewhere(id: number, name: string, at: Element) {
  const from = currentTrip(getTrips());
  askForTrip({
    title: name,
    text: '어느 일정으로 옮길까요?',
    at,
    except: from.id,
    onChoose: (trip) => {
      const place = findPlace(currentTrip(getTrips()), id);
      if (!place) return;
      send(
        trip,
        (own, to) => [takeOut(own, id), putIn(to, place)],
        (to) => `${nameOf(to)}으로 옮겼어요`,
      );
    },
  });
}

export function sendRoute(route: TravellerRoute, title: string, at?: Element) {
  askForTrip({
    title,
    text: '어느 일정으로 옮길까요?',
    at,
    except: getTrips().currentId,
    onChoose: (trip) => {
      send(
        trip,
        (from, to) => [takeRouteOut(from, route), putRouteIn(to, route)],
        (to) => `여행 코스를 ${nameOf(to)}으로 옮겼어요`,
      );
    },
  });
}

/** On the first free day of the other trip, or as its last one */
export function sendDay(index: number, way: Way, at?: Element) {
  askForTrip({
    title: way === 'move' ? '어느 일정으로 옮길까요?' : '어느 일정에 복사할까요?',
    at,
    except: getTrips().currentId,
    onChoose: (trip) => {
      const day = currentTrip(getTrips()).days[index];
      if (!day) return;
      let added = 0;
      send(
        trip,
        (from, to) => {
          const result = putDayIn(to, from, day);
          added = result.added;
          // Between two dates the day stays, and is empty.
          const rest = from.days.map((places, i) => (i === index ? [] : places));
          return [way === 'move' ? withDays(from, rest) : from, result.trip];
        },
        (to) => {
          if (added === 0) return `${nameOf(to)}에 이미 모두 있어요`;
          const done = way === 'move' ? '옮겼어요' : '복사했어요';
          const had = day.length - added;
          const at = day.flatMap(({ id }) => {
            const now = positionOf(to.days, id);
            return now && !(trip && positionOf(trip.days, id)) ? [now.day + 1] : [];
          })[0];
          const text = `${nameOf(to)} ${at ?? to.days.length}일차로 ${done}`;
          return had > 0
            ? `${text}. 그 일정에 이미 날짜가 있는 ${had}곳은 다시 담지 않았어요.`
            : `${text}${trip ? longerText(trip, to) : ''}`;
        },
      );
    },
  });
}

/** What can be done with one day. Only whoever has several trips is asked. */
export function chooseDayWay(index: number, text: string, at: Element) {
  ask({
    title: `${index + 1}일차`,
    text,
    at,
    options: [
      {
        label: '다른 일정으로 옮기기',
        icon: 'go',
        run: () => {
          sendDay(index, 'move', at);
        },
      },
      {
        label: '다른 일정에 복사하기',
        icon: 'copy',
        run: () => {
          sendDay(index, 'copy', at);
        },
      },
    ],
  });
}

/** A shared trip becomes one of the user's own, and never a part of one that is there. */
export function importTrip(
  { days, notes, date }: Pick<Trip, 'days' | 'notes' | 'date'>,
  title: string,
) {
  const hasOthers = getTrips().trips.length > 0;
  const name = hasOthers ? title.slice(0, MAX_NAME) : '';
  tell(
    () => updateTrip({ days, notes, date, name }, EMPTY_TRIP),
    hasOthers ? '새 일정으로 가져왔어요' : TRIP_TAKEN,
  );
}
