import { expect, it } from 'vitest';
import { city } from '../../test/fixtures';
import { arrivedAt, neighboursOf, signAt } from './neighbours';

const at = (name: string, lat: number, lng: number) => ({
  ...city(name, '일본', ['top']),
  lat,
  lng,
});
const OSAKA = at('오사카', 34.669, 135.503);
const KYOTO = at('교토', 35.004, 135.767);
const NAGOYA = at('나고야', 35.171, 136.906);
const TOKYO = at('도쿄', 35.67, 139.733);
const CITIES = [TOKYO, NAGOYA, OSAKA, KYOTO];
/** So far on the way from Osaka to Kyoto */
const way = (part: number) => ({
  lat: OSAKA.lat + (KYOTO.lat - OSAKA.lat) * part,
  lng: OSAKA.lng + (KYOTO.lng - OSAKA.lng) * part,
});

it('knows the cities for a trip of a day, the nearest first', () => {
  const names = (here: typeof OSAKA) =>
    neighboursOf(here, CITIES).map((n) => `${n.city.city} ${Math.round(n.km)}`);
  expect(names(OSAKA)).toEqual(['교토 44']);
  expect(names(KYOTO)).toEqual(['오사카 44', '나고야 105']);
  expect(names(TOKYO)).toEqual([]);
});

it('changes the city near the other one only, and not back at once', () => {
  const from = (here: typeof OSAKA, part: number, zoom = 11) =>
    arrivedAt(way(part), zoom, here, CITIES)?.city;
  expect(from(OSAKA, 0.5)).toBeUndefined();
  expect(from(OSAKA, 0.6)).toBeUndefined();
  expect(from(OSAKA, 0.7)).toBe('교토');
  expect(from(KYOTO, 0.7)).toBeUndefined();
  expect(from(KYOTO, 0.4)).toBeUndefined();
  expect(from(KYOTO, 0.3)).toBe('오사카');
  // Too far away to see its places
  expect(from(OSAKA, 1, 9)).toBeUndefined();
});

it('stays between cities, and arrives in one far away', () => {
  expect(arrivedAt({ lat: 34, lng: 138 }, 11, OSAKA, CITIES)).toBeUndefined();
  expect(arrivedAt(TOKYO, 11, OSAKA, CITIES)?.city).toBe('도쿄');
});

it('puts a sign on its city, or at the edge towards it', () => {
  const box = { left: 0, top: 0, right: 300, bottom: 200 };
  const size = { width: 100, height: 40 };
  expect(signAt({ x: 120, y: 90 }, box, size)).toEqual({ x: 120, y: 90, angle: null });
  expect(signAt({ x: 1150, y: 100 }, box, size)).toEqual({ x: 250, y: 100, angle: 0 });
  // Straight up, and up to the right
  expect(signAt({ x: 150, y: -900 }, box, size)).toMatchObject({ x: 150, y: 20 });
  expect(signAt({ x: 230, y: -60 }, box, size)).toMatchObject({ x: 190, y: 20 });
});
