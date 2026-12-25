import { expect, it } from 'vitest';
import { largePins, pinLabel } from './pins';

const points = [
  { id: 1, x: 0, y: 0 },
  { id: 2, x: 50, y: 50 },
  { id: 3, x: 80, y: 0 },
];

it('shrinks a pin next to a more important one', () => {
  expect([...largePins(points, new Set())]).toEqual([1, 3]);
});

it('keeps the active pin large, and gives it the room', () => {
  expect([...largePins(points, new Set([2]))]).toEqual([1, 2]);
});

it.each([
  ['Garden Cafe 花園', 'Garden Cafe'],
  ['바람 언덕 (風丘)', '바람 언덕'],
  ['Garden (花園 20:00)', 'Garden (20:00)'],
  ['花園', '식당'],
])('labels %s as %s', (name, label) => {
  expect(pinLabel({ name, category: '식당' })).toBe(label);
});
