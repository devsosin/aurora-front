import type { CityCentre } from './cities';
import { cityAt } from './cities';

/**
 * Version 1 had one trip per city, and its places did not say where they are. A course that was
 * taken over in one city can have stops in another. The cities of the time the version ended, so
 * that a trip is converted at once and without a request: do not add newer ones.
 */
const CENTRES: CityCentre[] = (
  [
    ['타이베이', 25.044, 121.524],
    ['방콕', 13.74, 100.533],
    ['후쿠오카', 33.59, 130.411],
    ['도쿄', 35.67, 139.733],
    ['싱가포르', 1.287, 103.854],
    ['나트랑', 12.24, 109.194],
    ['오사카', 34.669, 135.503],
    ['상하이', 31.227, 121.481],
    ['치앙마이', 18.795, 98.968],
    ['교토', 35.004, 135.767],
    ['발리', -8.653, 115.259],
    ['세부', 10.306, 123.933],
    ['다낭', 16.062, 108.225],
    ['파리', 48.863, 2.328],
    ['나고야', 35.171, 136.906],
    ['바르셀로나', 41.389, 2.17],
    ['하노이', 21.032, 105.849],
    ['보홀', 9.561, 123.774],
    ['로마', 41.899, 12.482],
    ['푸켓', 7.89, 98.352],
    ['푸꾸옥', 10.2, 103.967],
    ['삿포로', 43.058, 141.352],
    ['코타키나발루', 5.981, 116.072],
    ['가오슝', 22.625, 120.298],
    ['칭다오', 36.067, 120.356],
    ['코펜하겐', 55.68, 12.58],
    ['홍콩', 22.286, 114.167],
  ] as const
).map(([city, lat, lng]) => ({ city, lat, lng }));

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The same data in the shape of version 2, still unchecked. The current trip is that of the city
 * whose page is open, or else the one that was started last.
 */
export function fromVersion1(stored: Fields, openCity: string | null, newId: () => string): Fields {
  const trips = Object.entries(isFields(stored.trips) ? stored.trips : {}).flatMap(
    ([city, trip]) => {
      if (!isFields(trip) || !Array.isArray(trip.days)) return [];
      const days = trip.days.map((day: unknown) =>
        Array.isArray(day) ? day.map((place: unknown) => withCity(place, city)) : [],
      );
      // Without a place there is no trip: all were taken out again.
      return days.flat().length > 0
        ? [{ city, trip: { ...trip, id: newId(), name: '', days } }]
        : [];
    },
  );
  const current = trips.find(({ city }) => city === openCity) ?? trips.at(-1);
  return { ...stored, trips: trips.map(({ trip }) => trip), currentId: current?.trip.id ?? '' };
}

function withCity(place: unknown, city: string): unknown {
  if (!isFields(place)) return place;
  const { lat, lng } = place;
  if (typeof lat !== 'number' || typeof lng !== 'number') return place;
  return { ...place, city: cityAt({ id: 0, name: '', category: '', lat, lng }, CENTRES, city) };
}
