import { expect, it } from 'vitest';
import { nearest, settle, stopsOf } from './panelStops';

const stops = stopsOf(700, 300); // low 0, middle 400, high 700
const SLOW = 0.1;
const FAST = 1;

it('knows the heights from the two parts of the gap', () => {
  expect(stops).toEqual({ low: 0, middle: 400, high: 700 });
});

it.each([
  [0, 'low'],
  [199, 'low'],
  [201, 'middle'],
  [549, 'middle'],
  [551, 'high'],
  [3000, 'high'],
] as const)('is nearest at %i to %s', (top, height) => {
  expect(nearest(stops, top)).toBe(height);
});

it.each([
  ['a slow drag back to where it was', 400, 500, SLOW, 'middle'],
  ['a slow drag past the half of the way', 400, 580, SLOW, 'high'],
  ['a slow drag over two heights', 700, 90, -SLOW, 'low'],
  ['a short flick up from low', 0, 20, FAST, 'middle'],
  ['a short flick up from middle', 400, 420, FAST, 'high'],
  ['a short flick down from high', 700, 680, -FAST, 'middle'],
  ['a short flick down from middle', 400, 380, -FAST, 'low'],
  ['a flick up at the upper end', 700, 700, FAST, 'high'],
  ['a flick down at the lower end', 0, 0, -FAST, 'low'],
  ['a long drag up that ends in a flick', 0, 650, FAST, 'high'],
  ['a long drag down that ends in a flick', 700, 100, -FAST, 'low'],
] as const)('settles after %s', (_, from, top, speed, height) => {
  expect(settle(stops, from, top, speed)).toBe(height);
});
