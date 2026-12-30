import type { Companion, PlacePin } from '../lib/api/types';
import type { CityCentre } from '../lib/trip/cities';
import { cityAt, cityList } from '../lib/trip/cities';
import type { Position } from '../lib/trip/days';
import { hasPlace, joinNextDay, positionOf, putPlace, splitDay } from '../lib/trip/days';
import { hasSeveral } from '../lib/trip/kept';
import {
  findPlace,
  putIn,
  putRouteIn,
  takeOut,
  takeRouteOut,
  toTripPlace,
  withDays,
} from '../lib/trip/move';
import { currentTrip, getTrips, updateTrip } from '../lib/trip/store';
import type { SavedPlace, TravellerRoute, Trip, TripPlace } from '../lib/trip/types';
import { EMPTY_TRIP } from '../lib/trip/types';
import { UNDATED } from '../lib/words';
import type { Option } from './choice';
import { ask } from './choice';
import { nameOfOpen, tell } from './tell';
import { keepElsewhere, sendPlace, sendRoute } from './tripActions';

const changeTrip = (change: Partial<Trip>, text: string) => {
  tell(() => updateTrip(change), text);
};

const current = () => currentTrip(getTrips());

/** "2일차에 담았어요", and into which trip, when there are several */
function addedText(day: number) {
  const text = `${day + 1}일차에 담았어요`;
  return hasSeveral(getTrips()) ? `${nameOfOpen()} ${text}` : text;
}

const OTHER_TRIP = '다른 일정으로 옮기기';

let hasLearned = false;

/** The first press on a place, from the button `at`: it waits for its day in the open trip. */
export function keepPlace(place: SavedPlace, at: Element) {
  const trip = current();
  const isOneOfSeveral = hasSeveral(getTrips());
  const how = hasLearned || isOneOfSeveral ? '' : '. 버튼을 한 번 더 누르면 날짜를 정할 수 있어요.';
  hasLearned = true;
  tell(
    () => updateTrip(putIn(trip, place), trip),
    () => `${nameOfOpen()}에 담았어요${how}`,
    isOneOfSeveral
      ? {
          label: OTHER_TRIP,
          run: () => {
            keepElsewhere(place.id, place.name, at);
          },
        }
      : undefined,
  );
}

/** The next presses: which day, or none, or out of the trip */
export function choosePlaceDay(place: PlacePin & { city: string }, isClosed: boolean, at: Element) {
  const trip = current();
  const { days } = trip;
  const now = positionOf(days, place.id)?.day ?? null;
  const isAlone = now === days.length - 1 && days[now]?.length === 1;
  const goTo = (day: number) => {
    const last = days[day]?.length ?? 0;
    tell(
      () =>
        updateTrip(withDays(trip, putPlace(days, toTripPlace(place), { day, index: last })), trip),
      () => addedText(positionOf(current().days, place.id)?.day ?? day),
    );
  };
  const choices: Option[] = [
    {
      label: UNDATED,
      isChosen: now === null,
      run: () => {
        moveInRoute(place.id, null);
      },
    },
    ...days.map((day, i) => ({
      label: `${i + 1}일차`,
      detail: `${cityList(day)} ${day.length}곳`,
      day: i,
      isChosen: i === now,
      run: () => {
        if (i !== now) goTo(i);
      },
    })),
    ...(isAlone
      ? []
      : [
          {
            label: `${days.length + 1}일차 만들기`,
            icon: 'plus' as const,
            run: () => {
              goTo(days.length);
            },
          },
        ]),
  ];
  const ways: Option[] = hasSeveral(getTrips())
    ? [
        {
          label: '다른 일정으로 옮기기',
          icon: 'go',
          isApart: true,
          run: () => {
            sendPlace(place.id, 'move', at);
          },
        },
        {
          label: '다른 일정에도 담기',
          icon: 'copy',
          run: () => {
            sendPlace(place.id, 'copy', at);
          },
        },
      ]
    : [];
  ask({
    title: place.name,
    text: isClosed ? '폐업한 곳이라 날짜를 정할 수 없어요.' : '언제 갈까요?',
    options: [
      ...(isClosed ? [] : [...choices, ...ways]),
      {
        label: '일정에서 빼기',
        icon: 'close',
        isApart: !isClosed,
        run: () => {
          removeFromRoute(place.id);
        },
      },
    ],
    at,
  });
}

/** From its day, or from those without one */
export function removeFromRoute(id: number) {
  const trip = current();
  tell(() => updateTrip(takeOut(trip, id), trip), '일정에서 뺐어요');
}

/** Where a place is dropped. `null`: among those without a day */
export function moveInRoute(id: number, to: Position | null) {
  const trip = current();
  const { days } = trip;
  const from = positionOf(days, id);
  const place = findPlace(trip, id);
  if (!place) return;
  if (!to) {
    if (!from) return;
    tell(() => updateTrip(putIn(takeOut(trip, id), place), trip), `'${UNDATED}'으로 옮겼어요`);
    return;
  }
  const next = putPlace(days, toTripPlace(place), to);
  const now = positionOf(next, id);
  if (!now || (from && next.length === days.length && isSamePosition(from, now))) return;
  const isEmptied = from !== null && days[from.day]?.length === 1;
  const where = `${now.day + 1}일차 ${now.index + 1}번으로 옮겼어요`;
  tell(
    () => updateTrip(withDays(trip, next), trip),
    () => (!from ? addedText(now.day) : isEmptied ? `${where}. 장소가 없는 날은 뺐어요.` : where),
  );
}

const isSamePosition = (a: Position, b: Position) => a.day === b.day && a.index === b.index;

export function splitRoute(day: number, last: number) {
  changeTrip({ days: splitDay(current().days, day, last) }, '날짜를 나눴어요');
}

export function joinRoute(day: number) {
  changeTrip({ days: joinNextDay(current().days, day) }, '다음 날과 합쳤어요');
}

/** `centres` tell in which city a stop is. */
const stopsIn = (route: TravellerRoute, centres: readonly CityCentre[]): TripPlace[] =>
  route.stops.map((stop) => ({ ...stop, city: cityAt(stop, centres, route.city) }));

const isRouteKept = ({ articleId }: TravellerRoute) =>
  current().routes.some((route) => route.articleId === articleId);

/** All in one day: the post does not say where a day ends. */
export function startFrom(
  route: TravellerRoute,
  centres: readonly CityCentre[],
  companion: Companion | undefined,
  trip = current(),
) {
  const who = companion ?? route.companions[0] ?? trip.companion;
  const isNew = trip === EMPTY_TRIP && getTrips().trips.length > 0;
  tell(
    () => updateTrip({ ...withDays(trip, [stopsIn(route, centres)]), companion: who }, trip),
    () =>
      isNew
        ? '여행 코스로 새 일정을 만들었어요'
        : hasSeveral(getTrips())
          ? `여행 코스를 ${nameOfOpen()} 1일차에 담았어요`
          : '여행 코스를 내 일정으로 가져왔어요',
  );
}

/** With places on days already, a course waits for its own days. */
export function keepRoute(route: TravellerRoute, at: Element) {
  const trip = current();
  const isOneOfSeveral = hasSeveral(getTrips());
  const how = isOneOfSeveral ? '' : '. 버튼을 한 번 더 누르면 날짜를 정할 수 있어요.';
  tell(
    () => updateTrip(putRouteIn(trip, route), trip),
    () => `여행 코스를 ${nameOfOpen()}에 담았어요${how}`,
    isOneOfSeveral
      ? {
          label: OTHER_TRIP,
          run: () => {
            sendRoute(route, routeTitle(route), at);
          },
        }
      : undefined,
  );
}

/** As its last day, or as another trip */
export function chooseRouteDay(
  route: TravellerRoute,
  centres: readonly CityCentre[],
  companion: Companion | undefined,
  at: Element,
) {
  const trip = current();
  const { days } = trip;
  const others = stopsIn(route, centres).filter((stop) => !hasPlace(days, stop.id));
  const had = route.stops.length - others.length;
  const options: Option[] = [];
  if (others.length > 0) {
    options.push({
      label: `${days.length + 1}일차에 담기`,
      detail: `${others.length}곳`,
      icon: 'plus',
      run: () => {
        if (days.length === 0) startFrom(route, centres, companion);
        else {
          tell(
            () => updateTrip(withDays(trip, [...days, others]), trip),
            () => addedText(days.length),
          );
        }
      },
    });
  }
  if (days.length > 0) {
    options.push({
      label: '새 일정으로 만들기',
      detail: `${route.stops.length}곳`,
      icon: 'plus',
      run: () => {
        startFrom(route, centres, companion, EMPTY_TRIP);
      },
    });
  }
  if (isRouteKept(route)) {
    if (hasSeveral(getTrips())) {
      options.push({
        label: '다른 일정으로 옮기기',
        icon: 'go',
        run: () => {
          sendRoute(route, routeTitle(route), at);
        },
      });
    }
    options.push({
      label: '여행 코스 빼기',
      icon: 'close',
      isApart: true,
      run: () => {
        tell(() => updateTrip(takeRouteOut(trip, route), trip), '여행 코스를 뺐어요');
      },
    });
  }
  ask({
    title: routeTitle(route),
    text:
      others.length === 0
        ? '코스에 있는 장소는 모두 날짜를 정했어요.'
        : `후기에 나온 순서대로 하루에 모두 담아요. 날짜는 담은 뒤에 나눌 수 있어요.${
            had > 0 ? ` 지금 일정에 담을 때는 이미 날짜를 정한 ${had}곳을 빼고 담아요.` : ''
          }`,
    options,
    at,
  });
}

export const routeTitle = ({ stops }: TravellerRoute) =>
  `${stops[0]?.name ?? ''}에서 ${stops.at(-1)?.name ?? ''}까지`;

export function addNotes(notes: Record<string, string>) {
  changeTrip(
    { notes: { ...current().notes, ...notes } },
    `메모 ${Object.keys(notes).length}개를 내 일정에 저장했어요`,
  );
}

/** An empty text deletes the note. */
export function editNote(id: number, text: string) {
  const { places, days, notes } = current();
  const isDated = hasPlace(days, id);
  const next = text.trim();
  const undated = places.find((place) => place.id === id);
  if (next === (isDated ? notes[id] : undated?.note)) return;
  const said = next ? '메모를 고쳤어요' : '메모를 지웠어요';
  if (isDated) {
    const others = Object.fromEntries(Object.entries(notes).filter(([key]) => key !== String(id)));
    changeTrip({ notes: next ? { ...others, [id]: next } : others }, said);
    return;
  }
  changeTrip(
    {
      places: places.map((place) =>
        place.id === id ? { ...place, note: next || undefined } : place,
      ),
    },
    said,
  );
}
