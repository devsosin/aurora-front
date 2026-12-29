import type { Companion, PlacePin } from '../lib/api/types';
import type { CityCentre } from '../lib/trip/cities';
import { cityAt, cityList, tripName } from '../lib/trip/cities';
import type { Position } from '../lib/trip/days';
import {
  hasPlace,
  isFarFrom,
  joinNextDay,
  positionOf,
  putPlace,
  removePlace,
  splitDay,
  toPin,
} from '../lib/trip/days';
import { currentTrip, getTrips, updateTrip, updateTrips } from '../lib/trip/store';
import type { SavedPlace, TravellerRoute, Trip, TripPlace } from '../lib/trip/types';
import { EMPTY_TRIP } from '../lib/trip/types';
import { UNDATED } from '../lib/words';
import type { Option } from './choice';
import { ask } from './choice';
import { hideToast, showToast } from './toast';

const NOT_KEPT = '이 브라우저에 저장하지 못했어요. 창을 닫으면 사라져요.';

/** Runs a change, says so, and offers to undo it. */
function tell(change: () => boolean, text: string | (() => string)) {
  const old = getTrips();
  const kept = change();
  const said = typeof text === 'string' ? text : text();
  showToast(kept ? said : `${said.replace(/\.$/, '')}. ${NOT_KEPT}`, () => {
    updateTrips(old);
  });
}

const changeTrip = (change: Partial<Trip>, text: string) => {
  tell(() => updateTrip(change), text);
};

const current = () => currentTrip(getTrips());

/** "2일차에 담았어요", and into which trip, when there are several */
function addedText(day: number) {
  const text = `${day + 1}일차에 담았어요`;
  return getTrips().trips.length > 1 ? `'${tripName(current())}' 일정 ${text}` : text;
}

const without = (places: SavedPlace[], id: number) => places.filter((place) => place.id !== id);

/** Gives a trip these days. What is new on them no longer waits for a day, and its note goes along. */
function setDays(trip: Trip, days: TripPlace[][], change: Partial<Trip> = {}) {
  const { places } = getTrips();
  const isNew = ({ id }: SavedPlace) => hasPlace(days, id) && !hasPlace(trip.days, id);
  const notes = places.flatMap((place) =>
    place.note && isNew(place) ? [[place.id, place.note] as const] : [],
  );
  return updateTrip(
    { ...change, days, notes: { ...Object.fromEntries(notes), ...trip.notes } },
    trip,
    places.filter((place) => !isNew(place)),
  );
}

let hasLearned = false;

/** The first press on a place: it waits for its day. */
export function keepPlace(place: SavedPlace) {
  const { places } = getTrips();
  const how = hasLearned ? '' : '. 버튼을 한 번 더 누르면 날짜를 정할 수 있어요.';
  hasLearned = true;
  tell(
    () => updateTrips({ places: [...without(places, place.id), place] }),
    `내 일정에 담았어요${how}`,
  );
}

/** The next presses: which day, or none, or out of the trip */
export function choosePlaceDay(place: PlacePin & { city: string }, isClosed: boolean, at: Element) {
  const data = getTrips();
  const trip = currentTrip(data);
  const { days } = trip;
  const now = positionOf(days, place.id)?.day ?? null;
  const isFar = now === null && isFarFrom(days, place);
  const other = isFar
    ? data.trips.find((one) => one !== trip && one.days.length > 0 && !isFarFrom(one.days, place))
    : undefined;
  const isAlone = now === days.length - 1 && days[now]?.length === 1;
  const goTo = (day: number, of = trip) => {
    const last = of.days[day]?.length ?? 0;
    tell(
      () => setDays(of, putPlace(of.days, toTripPlace(place), { day, index: last })),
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
    ...(isFar
      ? [
          {
            label: other ? `'${tripName(other)}' 일정에 담기` : '새 일정에 담기',
            icon: 'plus' as const,
            run: () => {
              const of = other ?? EMPTY_TRIP;
              goTo(Math.max(0, of.days.length - 1), of);
            },
          },
        ]
      : []),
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
  ask({
    title: place.name,
    text: isClosed
      ? '폐업한 곳이라 날짜를 정할 수 없어요.'
      : isFar
        ? `지금 일정(${tripName(trip)})에서 먼 곳이에요.`
        : '언제 갈까요?',
    options: [
      ...(isClosed ? [] : choices),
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
  const { places } = getTrips();
  tell(
    () => updateTrip({ days: removePlace(current().days, id) }, current(), without(places, id)),
    '일정에서 뺐어요',
  );
}

/** Where a place is dropped. `null`: among those without a day */
export function moveInRoute(id: number, to: Position | null) {
  const { places } = getTrips();
  const { days, notes } = current();
  const from = positionOf(days, id);
  const saved = places.find((place) => place.id === id);
  const place = days.flat().find((other) => other.id === id) ?? (saved && toTripPlace(saved));
  if (!place) return;
  if (!to) {
    if (!from) return;
    const note = notes[id];
    const undated = { authorCount: 0, reason: null, ...saved, ...place, ...(note && { note }) };
    tell(
      () =>
        updateTrip({ days: removePlace(days, id) }, current(), [...without(places, id), undated]),
      `'${UNDATED}'으로 옮겼어요`,
    );
    return;
  }
  const next = putPlace(days, place, to);
  const now = positionOf(next, id);
  if (!now || (from && next.length === days.length && isSamePosition(from, now))) return;
  const isEmptied = from !== null && days[from.day]?.length === 1;
  const where = `${now.day + 1}일차 ${now.index + 1}번으로 옮겼어요`;
  tell(
    () => setDays(current(), next),
    () => (!from ? addedText(now.day) : isEmptied ? `${where}. 장소가 없는 날은 뺐어요.` : where),
  );
}

const isSamePosition = (a: Position, b: Position) => a.day === b.day && a.index === b.index;

const toTripPlace = (place: PlacePin & { city: string }): TripPlace => ({
  ...toPin(place),
  city: place.city,
});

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
  getTrips().routes.some((route) => route.articleId === articleId);

/** All in one day: the post does not say where a day ends. */
export function startFrom(
  route: TravellerRoute,
  centres: readonly CityCentre[],
  companion: Companion | undefined,
  trip = current(),
) {
  const who = companion ?? route.companions[0] ?? trip.companion;
  tell(
    () => setDays(trip, [stopsIn(route, centres)], { companion: who }),
    '코스를 내 일정으로 가져왔어요',
  );
}

/** With places on days already, a course waits for its own days. */
export function keepRoute(route: TravellerRoute) {
  const { routes } = getTrips();
  tell(
    () => updateTrips({ routes: [...routes, route] }),
    '코스를 내 일정에 담았어요. 버튼을 한 번 더 누르면 날짜를 정할 수 있어요.',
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
            () => setDays(trip, [...days, others]),
            () => addedText(days.length),
          );
        }
      },
    });
  }
  if (days.length > 0) {
    options.push({
      label: '새 일정에 담기',
      detail: `${route.stops.length}곳`,
      icon: 'plus',
      run: () => {
        startFrom(route, centres, companion, EMPTY_TRIP);
      },
    });
  }
  if (isRouteKept(route)) {
    options.push({
      label: '여행 코스 빼기',
      icon: 'close',
      isApart: true,
      run: () => {
        const { routes } = getTrips();
        tell(
          () => updateTrips({ routes: routes.filter((one) => one.articleId !== route.articleId) }),
          '여행 코스를 뺐어요',
        );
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

/** A shared trip becomes one of the user's own. Those that are there stay. */
export function importRoute({ days, notes, date }: Pick<Trip, 'days' | 'notes' | 'date'>) {
  const trip = current();
  const change = { days, notes, ...(date && { date }) };
  const of = trip.days.length === 0 ? { ...trip, answer: '', asked: [] } : EMPTY_TRIP;
  tell(() => updateTrip(change, of), '일정을 가져왔어요');
}

export function openTrip(id: string) {
  hideToast();
  updateTrips({ currentId: id });
}

/** It is kept from its first place on. */
export const startTrip = () => {
  openTrip('');
};

export function renameTrip(trip: Trip, name: string) {
  const { trips } = getTrips();
  updateTrips({
    trips: trips.map((other) => (other.id === trip.id ? { ...other, name: name.trim() } : other)),
  });
}

export function deleteTrip({ id }: Trip) {
  const { trips, currentId } = getTrips();
  const others = trips.filter((trip) => trip.id !== id);
  const next = id === currentId ? (others.at(-1)?.id ?? '') : currentId;
  tell(() => updateTrips({ trips: others, currentId: next }), '일정을 삭제했어요');
}

export function addNotes(notes: Record<string, string>) {
  changeTrip(
    { notes: { ...current().notes, ...notes } },
    `메모 ${Object.keys(notes).length}개를 내 일정에 저장했어요`,
  );
}

/** An empty text deletes the note. */
export function editNote(id: number, text: string) {
  const { places } = getTrips();
  const { days, notes } = current();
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
  tell(
    () =>
      updateTrips({
        places: places.map((place) =>
          place.id === id ? { ...place, note: next || undefined } : place,
        ),
      }),
    said,
  );
}
