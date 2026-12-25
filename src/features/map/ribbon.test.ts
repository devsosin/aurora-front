import { expect, it } from 'vitest';
import { curve } from './ribbon';

it('goes through all places in order', () => {
  const places: [number, number][] = [
    [0, 0],
    [1, 2],
    [3, 1],
  ];
  const line = curve(places);
  expect([line[0], line[20], line.at(-1)]).toEqual(places);
});

it('swings out between two places alone', () => {
  const line = curve([
    [0, 0],
    [1, 0],
  ]);
  expect(line[0]).toEqual([0, 0]);
  expect(line[10]).toEqual([0.5, 0.09]);
  expect(line.at(-1)).toEqual([1, 0]);
});
