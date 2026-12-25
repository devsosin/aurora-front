import { expect, it } from 'vitest';
import { distanceKm, distanceLabel } from './geo';

it('measures and names distances', () => {
  expect(distanceKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111.2, 1);
  expect([0.01, 0.42, 0.98, 19.04].map(distanceLabel)).toEqual(['50m', '400m', '1.0km', '19.0km']);
});
