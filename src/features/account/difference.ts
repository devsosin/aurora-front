// What sets one version of a trip apart from the other, said under it in the window of a conflict.
import type { Trip } from '../../lib/trip/types';
import { WITH } from '../../lib/words';

const MAX_NAMES = 2;

/** Every place of a trip with where it is and what is written about it */
function spotsOf({ days, places, notes }: Trip) {
  return [
    ...days.flatMap((day, i) =>
      day.map((place) => ({ place, day: `${i + 1}일차`, note: notes[place.id] ?? '' })),
    ),
    ...places.map((place) => ({ place, day: '날짜 미정', note: place.note ?? '' })),
  ];
}

const listed = (names: string[]) => {
  const more = names.length - MAX_NAMES;
  return `${names.slice(0, MAX_NAMES).join(', ')}${more > 0 ? ` 외 ${more}곳` : ''}`;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** One line: the places only `trip` has, or else the first thing in which the two differ */
export function differenceOf(trip: Trip, other: Trip) {
  const spots = spotsOf(trip);
  const others = new Map(spotsOf(other).map((spot) => [spot.place.id, spot]));
  const only = spots.filter(({ place }) => !others.has(place.id));
  if (only.length > 0) return `여기에만 있는 곳: ${listed(only.map(({ place }) => place.name))}`;

  const pairs = spots.flatMap((spot) => {
    const there = others.get(spot.place.id);
    return there ? [{ ...spot, there }] : [];
  });
  const moved = pairs.find(({ day, there }) => day !== there.day);
  if (moved) {
    const where = moved.day === '날짜 미정' ? '날짜 미정인' : `${moved.day}에 있는`;
    return `${where} 곳: ${moved.place.name}`;
  }

  // The order within a day, of the places that both have
  const ids = new Set(spots.map(({ place }) => place.id));
  const theirOrder = [...others.values()].filter(({ place }) => ids.has(place.id));
  for (const day of new Set(pairs.map((pair) => pair.day))) {
    const here = pairs.filter((pair) => pair.day === day);
    const there = theirOrder.filter((spot) => spot.day === day);
    const from = here.findIndex(({ place }, i) => place.id !== there[i]?.place.id);
    if (from >= 0) {
      const names = here.slice(from, from + MAX_NAMES).map(({ place }) => place.name);
      return `${day} 순서: ${names.join(' → ')}`;
    }
  }

  const note = pairs.find((pair) => pair.note !== pair.there.note);
  if (note) {
    const { name } = note.place;
    return note.note ? `'${name}' 메모: ${note.note}` : `'${name}' 메모가 없어요`;
  }

  // Places only there, and nothing else that could be shown here
  if (spots.length < others.size) return '여기에만 있는 곳은 없어요';
  if (trip.date !== other.date || trip.days.length !== other.days.length)
    return '여행 날짜가 달라요';
  if (trip.name !== other.name) return '일정 이름이 달라요';
  if (trip.companion !== other.companion) {
    return trip.companion
      ? `함께 가는 사람: ${WITH[trip.companion]}`
      : '함께 가는 사람을 고르지 않았어요';
  }
  if (!same(trip.routes, other.routes)) return '담은 여행 코스가 달라요';
  return 'AI에게 확인할 내용이 달라요';
}
