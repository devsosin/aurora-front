import { expect, it } from 'vitest';
import { pin } from '../../test/fixtures';
import { inCityItself, pinLabel, pinLooks } from './pins';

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

it('tells the city itself from its day trips', () => {
  const city = [1, 2, 3].map((id) => pin(id, 'near', { lat: 25 + id / 100 }));
  const trip = pin(4, 'far', { lat: 25.3 });
  expect(inCityItself([trip, ...city])).toEqual(city);
  // A list of far places only is framed as a whole.
  const spread = [25, 25.2, 25.4].map((lat, id) => pin(id, 'far', { lat }));
  expect(inCityItself(spread)).toEqual(spread);
});

it.each([
  ['Garden Cafe 花園', 'Garden Cafe'],
  ['바람 언덕 (風丘)', '바람 언덕'],
  ['Garden (花園 20:00)', 'Garden (20:00)'],
  ['花園', '식당'],
])('labels %s as %s', (name, label) => {
  expect(pinLabel({ name, category: '식당' })).toBe(label);
});
