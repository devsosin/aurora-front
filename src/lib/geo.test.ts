import { expect, it } from 'vitest';
import { direction, distanceKm, distanceLabel } from './geo';

it('measures and names distances', () => {
  expect(distanceKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111.2, 1);
  expect([0.01, 0.42, 0.98, 19.04].map(distanceLabel)).toEqual(['50m', '400m', '1.0km', '19.0km']);
});

it('says in which direction another place is', () => {
  const at = (lat: number, lng: number) => direction({ lat: 0, lng: 0 }, { lat, lng });
  expect([at(1, 0), at(1, 1), at(0, 1), at(-1, 1), at(-1, 0), at(-1, -1), at(0, -1)]).toEqual([
    '북쪽',
    '북동쪽',
    '동쪽',
    '남동쪽',
    '남쪽',
    '남서쪽',
    '서쪽',
  ]);
  // East is shorter further north.
  expect(direction({ lat: 60, lng: 0 }, { lat: 61, lng: 0.5 })).toBe('북쪽');
});
