import type { Companion, PlacePin } from '../lib/api/types';
import type { CityCentre } from '../lib/trip/cities';
import { cityAt, tripName } from '../lib/trip/cities';
import type { Position } from '../lib/trip/days';
import {
  addPlace,
  hasPlace,
  isFarFrom,
  joinNextDay,
  movePlace,
  positionOf,
  removePlace,
  splitDay,
  toPin,
} from '../lib/trip/days';
import { currentTrip, getTrips, updateTrip, updateTrips } from '../lib/trip/store';
import type { SavedPlace, TravellerRoute, Trip, TripPlace } from '../lib/trip/types';
import { EMPTY_TRIP } from '../lib/trip/types';
import { countLabel } from '../lib/words';
import { ask } from './choice';
import { hideToast, showToast } from './toast';

const NOT_KEPT = '이 브라우저에 저장하지 못했어요. 창을 닫으면 사라져요.';

/** Runs a change of the trips, says so, and offers to undo it. */
function tell(change: () => boolean, text: string | (() => string)) {
  const { trips, currentId } = getTrips();
  const kept = change();
  const said = typeof text === 'string' ? text : text();
  showToast(kept ? said : `${said.replace(/\.$/, '')}. ${NOT_KEPT}`, () => {
    updateTrips({ trips, currentId });
  });
}

const changeTrip = (change: Partial<Trip>, text: string) => {
  tell(() => updateTrip(change), text);
};

const current = () => currentTrip(getTrips());

/** "2일차에 담았어요", and into which trip, when there are several */
function addedText() {
  const { trips } = getTrips();
  const day = `${current().days.length}일차에 담았어요`;
  return trips.length > 1 ? `'${tripName(current())}' 일정 ${day}` : day;
}

const addTo = (trip: Trip, places: TripPlace[]) => {
  tell(() => updateTrip({ days: places.reduce(addPlace, trip.days) }, trip), addedText);
};

/** `city` is where the place is. */
export function togglePlace(city: string, pin: PlacePin) {
  const trip = current();
  const place = { ...toPin(pin), city };
  if (hasPlace(trip.days, place.id)) {
    removeFromRoute(place);
    return;
  }
  if (!isFarFrom(trip.days, place)) {
    addTo(trip, [place]);
    return;
  }
  // Probably meant for another trip: one that goes there, or a new one.
  const other = getTrips().trips.find(
    ({ id, days }) => id !== trip.id && days.length > 0 && !isFarFrom(days, place),
  );
  ask({
    title: '어느 일정에 담을까요?',
    text: `지금 일정(${tripName(trip)})에서 먼 곳이에요.`,
    options: [
      {
        label: '지금 일정에 담기',
        run: () => {
          addTo(trip, [place]);
        },
      },
      {
        label: other ? `'${tripName(other)}' 일정에 담기` : '새 일정에 담기',
        run: () => {
          addTo(other ?? EMPTY_TRIP, [place]);
        },
      },
    ],
  });
}

export function removeFromRoute(place: PlacePin) {
  changeTrip({ days: removePlace(current().days, place.id) }, '일정에서 뺐어요');
}

export function moveInRoute(id: number, to: Position) {
  const { days } = current();
  const next = movePlace(days, id, to);
  const [from, now] = [positionOf(days, id), positionOf(next, id)];
  const isEmptied = next.length < days.length;
  if (!from || !now || (from.day === to.day && from.index === to.index)) return;
  const where = `${now.day + 1}일차 ${now.index + 1}번으로 옮겼어요`;
  changeTrip({ days: next }, isEmptied ? `${where}. 장소가 없는 날은 뺐어요.` : where);
}

export function splitRoute(day: number, last: number) {
  changeTrip({ days: splitDay(current().days, day, last) }, '날짜를 나눴어요');
}

export function joinRoute(day: number) {
  changeTrip({ days: joinNextDay(current().days, day) }, '다음 날과 합쳤어요');
}

/**
 * All in one day: the post does not say where a day ends. A trip with places gets it as its last
 * day, or stays as it is next to a new one. `centres` tell in which city a stop is.
 */
export function startFrom(
  route: TravellerRoute,
  centres: readonly CityCentre[],
  companion: Companion | undefined,
  onDone: () => void,
) {
  const trip = current();
  const stops = route.stops.map((stop) => ({ ...stop, city: cityAt(stop, centres, route.city) }));
  const start = (of: Trip) => {
    const change = { days: [stops], companion: companion ?? route.companions[0] ?? null };
    tell(() => updateTrip(change, of), '코스를 내 일정으로 가져왔어요');
    onDone();
  };
  if (trip.days.length === 0) {
    start(trip);
    return;
  }
  ask({
    title: '코스를 어디에 담을까요?',
    text: `지금 일정: ${tripName(trip)} (${countLabel(trip.days)}). 지금 일정에 담으면 ${trip.days.length + 1}일차로 들어가요.`,
    options: [
      {
        label: '지금 일정에 담기',
        run: () => {
          const others = stops.filter((stop) => !hasPlace(trip.days, stop.id));
          if (others.length === 0) showToast('코스의 장소가 이미 모두 일정에 있어요');
          else tell(() => updateTrip({ days: [...trip.days, others] }, trip), addedText);
          onDone();
        },
      },
      {
        label: '새 일정에 담기',
        run: () => {
          start(EMPTY_TRIP);
        },
      },
    ],
  });
}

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
    `메모 ${Object.keys(notes).length}개를 저장했어요`,
  );
}

/** An empty text deletes the note. */
export function editNote(id: number, text: string) {
  const { notes } = current();
  const next = text.trim();
  if (next === notes[id]) return;
  const others = Object.fromEntries(Object.entries(notes).filter(([key]) => key !== String(id)));
  if (next) changeTrip({ notes: { ...others, [id]: next } }, '메모를 고쳤어요');
  else changeTrip({ notes: others }, '메모를 지웠어요');
}

export function toggleSavedPlace(place: SavedPlace) {
  const { places } = getTrips();
  const others = places.filter((saved) => saved.id !== place.id);
  const isSaving = others.length === places.length;
  const kept = updateTrips({ places: isSaving ? [...places, place] : others });
  tellSaved(isSaving, kept, () => updateTrips({ places }));
}

export function toggleSavedRoute(route: TravellerRoute) {
  const { routes } = getTrips();
  const others = routes.filter((saved) => saved.articleId !== route.articleId);
  const isSaving = others.length === routes.length;
  const kept = updateTrips({ routes: isSaving ? [...routes, route] : others });
  tellSaved(isSaving, kept, () => updateTrips({ routes }));
}

function tellSaved(isSaving: boolean, kept: boolean, undo: () => void) {
  if (!kept) showToast(NOT_KEPT);
  else if (isSaving) showToast('저장했어요');
  else showToast('저장을 취소했어요', undo);
}
