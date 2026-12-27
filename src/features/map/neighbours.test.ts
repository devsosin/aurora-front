import { expect, it } from 'vitest';
import { city } from '../../test/fixtures';
import { arrivedAt, neighboursOf, placeSigns, signAt } from './neighbours';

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

/** A map of 300 by 200, the middle at 150, 100. Signs of 100 by 40, smaller ones of 60 by 30. */
const BOX = { left: 0, top: 0, right: 300, bottom: 200 };
const wish = (x: number, y: number) => ({
  city: { x, y },
  full: { width: 100, height: 40 },
  small: { width: 60, height: 30 },
});
const EAST = wish(1150, 100);
const photo = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});
const place = (wishes: Parameters<typeof placeSigns>[0], photos = [photo(0, 0, 0, 0)]) =>
  placeSigns(wishes, BOX, { photos, numbers: [] });

it('slides a sign along its edge, just as far as a photo needs', () => {
  expect(place([EAST])).toEqual([{ x: 250, y: 100, isSmall: false }]);
  const [spot] = place([EAST], [photo(230, 90, 280, 130)]);
  expect(spot).toMatchObject({ x: 250, isSmall: false });
  expect(spot?.y).toBeLessThanOrEqual(66);
  expect(spot?.y).toBeGreaterThan(56);
});

it('makes a sign smaller where it has no room, and leaves out the farthest', () => {
  // Free is a strip of 38 at the lower end.
  const full = [photo(0, 0, 300, 162)];
  expect(place([EAST], full)).toEqual([{ x: 270, y: 183, isSmall: true }]);
  expect(place([EAST], [photo(0, 0, 300, 200)])).toEqual([null]);
  // Room for one of two: the nearest city comes first.
  const narrow = [photo(0, 0, 190, 200), photo(190, 0, 300, 140)];
  const [near, far] = place([EAST, wish(1150, 110)], narrow);
  expect(near).toMatchObject({ x: 250, isSmall: false });
  expect(far).toBeNull();
});

it('keeps signs apart, and next to the city they are on', () => {
  const [first, second] = place([EAST, EAST]);
  expect(Math.abs((first?.y ?? 0) - (second?.y ?? 0))).toBeGreaterThanOrEqual(44);
  const [on] = place([wish(150, 100)], [photo(130, 80, 170, 120)]);
  expect(on).not.toMatchObject({ x: 150, y: 100 });
  expect(Math.hypot((on?.x ?? 0) - 150, (on?.y ?? 0) - 100)).toBeLessThanOrEqual(72);
});

it('gives way to the numbers of a route only while there is room elsewhere', () => {
  const at = (numbers: ReturnType<typeof photo>[]) =>
    placeSigns([EAST], BOX, { photos: [], numbers })[0];
  expect(at([photo(240, 90, 264, 114)])?.y).not.toBe(100);
  expect(at([photo(0, 0, 300, 200)])).toEqual({ x: 250, y: 100, isSmall: false });
});

it('stays where it is while that is free', () => {
  const now = { x: 250, y: 56, isSmall: false };
  const [spot] = place([{ ...EAST, now }]);
  expect(Math.abs((spot?.y ?? 0) - 56)).toBeLessThanOrEqual(3);
  expect(place([{ ...EAST, now }], [photo(230, 40, 280, 70)])).toEqual([
    { x: 250, y: 100, isSmall: false },
  ]);
});
