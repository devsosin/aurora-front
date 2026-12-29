import { expect, it } from 'vitest';
import { picked } from '../test/fixtures';
import { dayTripBy } from './words';
import { withDayTrips } from './dayTrips';

const of = (city: string | null, id: number) => ({ ...picked(id, `탑 ${id}`), city });
const trip = (id: number) => picked(id, `먼 탑 ${id}`, { dayTrip: { distanceKm: 67 } });
const ids = (places: { id: number }[]) => places.map(({ id }) => id);
const onMap = [of('가상시', 1), of('가상시', 2), of('가상시', 3)];

it('puts each day trip after the place that it follows in the list of the city', () => {
  const picks = [
    trip(8),
    picked(1, '탑'),
    picked(7, '가려진 탑'),
    trip(9),
    trip(10),
    picked(2, '탑'),
  ];
  expect(ids(withDayTrips(onMap, picks, '가상시', true))).toEqual([8, 1, 9, 10, 2, 3]);
});

it('marks one that the map has itself, and keeps it in the city of the list', () => {
  const places = [of('가상시', 1), of('다른시', 9)];
  const picks = [trip(9), picked(1, '탑'), trip(10)];
  const marked = [
    { id: 1, city: '가상시' },
    { id: 9, city: '가상시', dayTrip: { distanceKm: 67 } },
  ];
  expect(withDayTrips(places, picks, '가상시', false)).toMatchObject(marked);
  expect(ids(withDayTrips(places, picks, '가상시', true))).toEqual([1, 10, 9]);
});

it('leaves the list as it is without the field', () => {
  expect(withDayTrips(onMap, [picked(5, '탑'), picked(1, '탑')], '가상시', true)).toBe(onMap);
});

it.each([
  [['tour'], '투어로 많이 가요'],
  [['car'], '렌터카로 많이 가요'],
  [['train'], '기차로 많이 가요'],
  [['bus'], '버스로 많이 가요'],
  [['tour', 'car'], '투어나 렌터카로 많이 가요'],
  [['train', 'bus'], '기차나 버스로 많이 가요'],
  [['boat', 'bus'], '버스로 많이 가요'],
  [['constructor', 'tour', 'boat', 'car'], '투어나 렌터카로 많이 가요'],
  [['boat'], null],
  [[], null],
  [undefined, null],
])('says how travellers get there: %j', (by, said) => {
  expect(dayTripBy({ distanceKm: 67, ...(by && { by }) })).toBe(said);
});
