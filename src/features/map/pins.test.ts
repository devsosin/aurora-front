import { expect, it } from 'vitest';
import { pin } from '../../test/fixtures';
import { cityLooks, inFirstView, pinBoxes, pinLabel, pinLooks } from './pins';

const points = [
  { id: 1, x: 0, y: 0 },
  { id: 2, x: 50, y: 50 },
  { id: 3, x: 80, y: 0 },
];

const none = new Set<number>();
const kinds = (active: Set<number>, numbered: Set<number>) =>
  [...pinLooks(points, active, numbered).values()].map((look) => look.kind);

it('shrinks a pin next to a more important one', () => {
  expect(kinds(none, none)).toEqual(['photo', 'dot', 'photo']);
});

it('keeps the active pin large, and gives it the room', () => {
  expect(kinds(new Set([2]), none)).toEqual(['photo', 'photo', 'dot']);
});

it('keeps the numbers of the route, side by side while there is room', () => {
  const crowd = [1, 2, 3, 4, 5, 6].map((id) => ({ id, x: 0, y: 0 }));
  expect([...pinLooks(crowd, none, new Set([1, 2, 3, 4, 5])).values()]).toEqual([
    { kind: 'photo', shift: 0 },
    { kind: 'number', shift: 0 },
    { kind: 'number', shift: 25 },
    { kind: 'number', shift: 50 },
    { kind: 'dot', shift: 0 },
    { kind: 'dot', shift: 0 },
  ]);
});

it('moves a leading pin aside a little to keep its photo', () => {
  const at = (...xs: number[]) => xs.map((x, id) => ({ id, x, y: 0 }));
  const looks = (xs: number[], leading: number[]) => [
    ...pinLooks(at(...xs), none, none, new Set(leading)).values(),
  ];
  const photo = (shift: number) => ({ kind: 'photo', shift });
  const dot = { kind: 'dot', shift: 0 };
  expect(looks([0, 40], [0, 1])).toEqual([photo(0), photo(32)]);
  expect(looks([0, -40], [0, 1])).toEqual([photo(0), photo(-32)]);
  expect(looks([0, 5], [0, 1])).toEqual([photo(0), photo(67)]);
  // No room next to it, not a leading one
  expect(looks([0, 100, 40], [0, 1, 2])).toEqual([photo(0), photo(0), dot]);
  expect(looks([0, 40], [0])).toEqual([photo(0), dot]);
});

/** One place per distance, straight north of the middle */
const placesAt = (...km: number[]) =>
  km.map((distance, id) => pin(id, `${distance} km`, { lat: 25 + distance / 111.2 }));
const kmInView = (km: number[], narrow: boolean) =>
  inFirstView(placesAt(...km), narrow).map(({ name }) => parseInt(name));

it.each([
  ['leaves a far place out', [0, 0, 0, 1, 2, 33], [0, 0, 0, 1, 2], [0, 0, 0, 1, 2]],
  [
    'keeps the edge of the city on a large screen',
    [0, 0, 0, 1, 2, 10],
    [0, 0, 0, 1, 2, 10],
    [0, 0, 0, 1, 2],
  ],
  ['keeps many day trips on a large screen', [0, 0, 0, 25, 30], [0, 0, 0, 25, 30], [0, 0, 0]],
  ['fits a list of far places as a whole', [0, 20, 40], [0, 20, 40], [0, 20, 40]],
])('%s', (_, km, wide, narrow) => {
  expect(kmInView(km, false)).toEqual(wide);
  expect(kmInView(km, true)).toEqual(narrow);
});

it.each([
  ['Garden Cafe 花園', 'Garden Cafe'],
  ['바람 언덕 (風丘)', '바람 언덕'],
  ['Garden (花園 20:00)', 'Garden (20:00)'],
  ['花園', '식당'],
])('labels %s as %s', (name, label) => {
  expect(pinLabel({ name, category: '식당' })).toBe(label);
});

it('shows a city as a photo, else as a name, else as a dot', () => {
  const points = [
    { id: -1, x: 0, y: 0 },
    { id: -2, x: 66, y: 0 }, // Next to the photo: room for the name
    { id: -3, x: 20, y: 10 }, // Under the photo
    { id: -4, x: 0, y: 80 },
  ];
  const kinds = (active: number[] = []) =>
    [...cityLooks(points, new Set(active)).values()].map((look) => look.kind);
  expect(kinds()).toEqual(['photo', 'name', 'dot', 'photo']);
  expect(kinds([-3])).toEqual(['photo', 'name', 'photo', 'name']);
});

it('knows what a pin covers: its photo, the number over the corner, and its name', () => {
  const at = { id: 1, x: 100, y: 100 };
  const pinned = { label: '성', isNumbered: true, isOpen: false };
  expect(pinBoxes(at, { kind: 'dot', shift: 0 }, pinned)).toEqual([]);
  expect(pinBoxes(at, { kind: 'photo', shift: 10 }, pinned)).toEqual([
    { left: 77, right: 134, top: 67, bottom: 124 },
    { left: 104, right: 116, top: 100, bottom: 143 },
  ]);
  const [, name] = pinBoxes(
    at,
    { kind: 'photo', shift: 0 },
    { ...pinned, label: '아주 긴 이름의 전망대' },
  );
  expect(name).toEqual({ left: 54, right: 146, top: 100, bottom: 158 });
});

it('starts with the places of the city, however many day trips there are', () => {
  const [near, far] = [placesAt(0, 1), placesAt(18, 19, 20)];
  const trips = far.map((place) => ({ ...place, dayTrip: { distanceKm: 45 } }));
  expect(inFirstView([...trips, ...near], false)).toEqual(near);
  expect(inFirstView(trips, false)).toHaveLength(3);
});
