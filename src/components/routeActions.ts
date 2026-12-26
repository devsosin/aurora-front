import type { Companion, PlacePin } from '../lib/api/types';
import {
  addPlace,
  hasPlace,
  joinNextDay,
  movePlace,
  removePlace,
  splitDay,
} from '../lib/trip/days';
import { getTrips, tripOf, updateTrip, updateTrips } from '../lib/trip/store';
import type { SavedPlace, TravellerRoute, Trip } from '../lib/trip/types';
import { hideToast, showToast } from './toast';

const NOT_KEPT = '이 브라우저에 저장하지 못했어요. 창을 닫으면 사라져요';

/** Changes the route of a city, says so, and offers to undo it. */
function changeRoute(city: string, change: Partial<Trip>, text: string) {
  const old = tripOf(getTrips(), city);
  const kept = updateTrip(city, change);
  showToast(kept ? text : `${text}. ${NOT_KEPT}`, () => {
    updateTrip(city, old);
  });
}

const daysOf = (city: string) => tripOf(getTrips(), city).days;

export function togglePlace(city: string, place: PlacePin) {
  const days = daysOf(city);
  if (hasPlace(days, place.id)) {
    changeRoute(city, { days: removePlace(days, place.id) }, '경로에서 뺐어요');
  } else {
    const next = addPlace(days, place);
    changeRoute(city, { days: next }, `${next.length}일차에 담았어요`);
  }
}

export function removeFromRoute(city: string, place: PlacePin) {
  changeRoute(city, { days: removePlace(daysOf(city), place.id) }, `${place.name} 뺐어요`);
}

/** The opposite button undoes it, so there is no toast, and an older one would undo too much. */
export function moveInRoute(city: string, id: number, step: -1 | 1) {
  hideToast();
  if (!updateTrip(city, { days: movePlace(daysOf(city), id, step) })) showToast(NOT_KEPT);
}

export function splitRoute(city: string, day: number, last: number) {
  changeRoute(city, { days: splitDay(daysOf(city), day, last) }, '하루를 나눴어요');
}

export function joinRoute(city: string, day: number) {
  changeRoute(city, { days: joinNextDay(daysOf(city), day) }, '하루로 합쳤어요');
}

/** All in one day: the post does not say where a day ends. */
export function startFrom(city: string, route: TravellerRoute, companion?: Companion) {
  const change = { days: [route.stops], companion: companion ?? route.companions[0] ?? null };
  changeRoute(city, change, '경로를 가져왔어요');
}

/** Takes the place of the user's own route: ask before, when there is one. */
export function importRoute(
  city: string,
  { days, notes, date }: Pick<Trip, 'days' | 'notes' | 'date'>,
) {
  const change = { days, notes, companion: null, answer: '', asked: [], ...(date && { date }) };
  changeRoute(city, change, '경로를 가져왔어요');
}

export function addNotes(city: string, notes: Record<string, string>) {
  const old = tripOf(getTrips(), city).notes;
  changeRoute(
    city,
    { notes: { ...old, ...notes } },
    `메모 ${Object.keys(notes).length}개를 남겼어요`,
  );
}

/** An empty text deletes the note. */
export function editNote(city: string, id: number, text: string) {
  const { notes } = tripOf(getTrips(), city);
  const next = text.trim();
  if (next === notes[id]) return;
  const others = Object.fromEntries(Object.entries(notes).filter(([key]) => key !== String(id)));
  if (next) changeRoute(city, { notes: { ...others, [id]: next } }, '메모를 고쳤어요');
  else changeRoute(city, { notes: others }, '메모를 지웠어요');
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
