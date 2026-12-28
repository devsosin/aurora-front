import { expect, it } from 'vitest';
import { chooseLabel } from './label';

const BOUNDS = { north: 35.4, south: 34.6, east: 138.8, west: 137.8 };
const label = (kind: string, name: string, lat: number, lng: number) => ({ kind, name, lat, lng });

it('names the nearest city in sight', () => {
  const labels = [
    label('city', '시즈오카시', 34.98, 138.38),
    label('city', '하마마쓰시', 34.71, 137.73), // out of sight
    label('city', '후지시', 35.16, 138.68),
  ];
  expect(chooseLabel(labels, BOUNDS)).toBe('시즈오카시');
});

it('prefers a city to a smaller place that is a little nearer', () => {
  const village = label('village', '작은 마을', 35.002, 138.302);
  const city = label('city', '큰 도시', 35.03, 138.32);
  expect(chooseLabel([village, city], BOUNDS)).toBe('작은 마을');
  expect(chooseLabel([{ ...village, lat: 35.03 }, city], BOUNDS)).toBe('큰 도시');
});

it('has no name for the open sea', () => {
  expect(chooseLabel([], BOUNDS)).toBeNull();
  expect(chooseLabel([label('city', '도쿄', 35.68, 139.76)], BOUNDS)).toBeNull();
});
