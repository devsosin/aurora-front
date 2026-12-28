import { expect, it } from 'vitest';
import { pin } from '../test/fixtures';
import type { Bounds, Layout } from './area';
import {
  boundsOf,
  fitView,
  formatView,
  isElsewhere,
  isWithin,
  nextWhere,
  parseView,
  roundedBounds,
  sideKm,
  uncovered,
  waitBefore,
} from './area';

const OSAKA = { lat: 34.69, lng: 135.5, zoom: 11 };
const PLAIN: Layout = { width: 1032, height: 840, covered: 0, card: null };
const areaOf = (layout: Layout) => boundsOf(OSAKA, layout, uncovered(layout).box);
/** Degrees of longitude per pixel */
const PIXEL = 360 / (512 * 2 ** OSAKA.zoom);

it('has the whole map while nothing covers it, with the view in the middle', () => {
  const { north, south, east, west } = areaOf(PLAIN);
  expect(east - west).toBeCloseTo(1032 * PIXEL, 6);
  expect((east + west) / 2).toBeCloseTo(OSAKA.lng, 6);
  expect((north + south) / 2).toBeCloseTo(OSAKA.lat, 2);
  // A degree of latitude is longer on the map the farther north it is.
  expect(north - south).toBeCloseTo(840 * PIXEL * Math.cos((OSAKA.lat * Math.PI) / 180), 3);
});

it('leaves out what the panel covers', () => {
  const phone: Layout = { width: 390, height: 700, covered: 380, card: null };
  const { north, south, east, west } = areaOf(phone);
  expect(east - west).toBeCloseTo(390 * PIXEL, 6);
  expect(north - south).toBeCloseTo(320 * PIXEL * Math.cos((OSAKA.lat * Math.PI) / 180), 3);
  // The same view with a low panel: more of the south, around the same middle.
  expect(areaOf({ ...phone, covered: 56 }).south).toBeLessThan(south);
});

it('leaves out the column of a tall card', () => {
  const layout = { ...PLAIN, card: { width: 344, height: 800 } };
  const { east, west } = areaOf(layout);
  expect(uncovered(layout).hole).toBeNull();
  expect(east - west).toBeCloseTo(688 * PIXEL, 6);
  expect((east + west) / 2).toBeCloseTo(OSAKA.lng, 6);
});

it('looks below a short card, but not under it', () => {
  const layout = { ...PLAIN, card: { width: 344, height: 200 } };
  const { box, hole } = uncovered(layout);
  expect(box).toEqual({ left: 0, top: 0, right: 1032, bottom: 840 });
  expect(hole).toEqual({ left: 688, top: 0, right: 1032, bottom: 200 });
  const under = boundsOf(OSAKA, layout, hole ?? box);
  const { east, north } = areaOf(layout);
  expect(isWithin({ lat: north - 0.001, lng: east - 0.001 }, under)).toBe(true);
  expect(isWithin(OSAKA, under)).toBe(false);
});

it('stays within what the server accepts when the map shows the whole world', () => {
  const { north, south, east, west } = roundedBounds(
    boundsOf({ lat: 0, lng: 170, zoom: 0 }, PLAIN, uncovered(PLAIN).box),
  );
  // Up to 540: the server cuts them to the world.
  expect(Math.max(east, -west)).toBeLessThan(540);
  expect(north).toBeLessThanOrEqual(90);
  expect(south).toBeGreaterThanOrEqual(-90);
});

it('rounds as the server does', () => {
  // The example of the contract
  const asked = { north: 35.65, south: 35.05, east: 139.2, west: 138.45 };
  const answered = { north: 35.65625, south: 35.03125, east: 139.21875, west: 138.4375 };
  expect(roundedBounds(asked)).toEqual(answered);
  expect(roundedBounds(answered)).toEqual(answered);
});

it('gives the same bounds after a small move', () => {
  const bounds: Bounds = { north: 34.8, south: 34.6, east: 135.7, west: 135.4 };
  const moved = { north: 34.801, south: 34.601, east: 135.701, west: 135.401 };
  expect(roundedBounds(moved)).toEqual(roundedBounds(bounds));
});

it('finds places on both sides of the date line', () => {
  const bounds = { north: 10, south: -10, east: 181, west: 179 };
  expect(isWithin({ lat: 0, lng: -179.5 }, bounds)).toBe(true);
  expect(isWithin({ lat: 0, lng: 179.5 }, bounds)).toBe(true);
  expect(isWithin({ lat: 0, lng: 178 }, bounds)).toBe(false);
});

it('tells another area from a small move', () => {
  const bounds: Bounds = { north: 1, south: 0, east: 1, west: 0 };
  expect(isElsewhere(bounds, { north: 1.2, south: 0.2, east: 1, west: 0 })).toBe(false);
  expect(isElsewhere(bounds, { north: 1, south: 0, east: 1.7, west: 0.7 })).toBe(true);
  expect(isElsewhere(bounds, { north: 4, south: -3, east: 4, west: -3 })).toBe(true);
});

it('fits places into the free part, not too close', () => {
  const layout: Layout = { width: 390, height: 700, covered: 380, card: null };
  const places = [pin(1, 'a', { lat: 34.6, lng: 135.4 }), pin(2, 'b', { lat: 34.8, lng: 135.6 })];
  const padding = { top: 80, bottom: 40, side: 50 };
  const view = fitView(places, layout, padding, 14);
  if (!view) throw new Error('No view');
  const inner = { left: 50, top: 80, right: 340, bottom: 280 };
  const seen = boundsOf(view, layout, inner);
  for (const place of places) {
    expect(place.lat).toBeLessThanOrEqual(seen.north + 1e-6);
    expect(place.lat).toBeGreaterThanOrEqual(seen.south - 1e-6);
  }
  expect(seen.north - 34.8).toBeCloseTo(0, 4);
  expect(fitView(places.slice(0, 1), layout, padding, 14)?.zoom).toBe(14);
  expect(fitView([], layout, padding, 14)).toBeUndefined();
});

it('keeps a view in the address', () => {
  expect(formatView({ lat: 34.693712, lng: 495.502345, zoom: 11.504 })).toBe(
    '34.6937,135.5023,11.5',
  );
  expect(parseView('34.6937,135.5023,11.5')).toEqual({ lat: 34.6937, lng: 135.5023, zoom: 11.5 });
  for (const wrong of ['', '34,135', '99,135,11', '34,200,11', '34,135,30', '34,135,11,2', 'a,b,c'])
    expect(parseView(wrong)).toBeUndefined();
});

it('asks well under 100 times a minute, however one drags', () => {
  const sent: number[] = [];
  // Someone who lets go of the map again and again, a moment after each answer
  for (let now = 0; now < 300_000;) {
    now += waitBefore(sent, now);
    sent.push(now);
  }
  const most = Math.max(...sent.map((at) => sent.filter((t) => t >= at && t < at + 60_000).length));
  expect(most).toBeLessThanOrEqual(32);
  expect(waitBefore([], 0)).toBe(300);
  expect(waitBefore([0, 1000], 5000)).toBe(300);
});

const at = (name: string | null, lng: number) => ({ name, city: name, at: { lat: 35, lng } });

it('does not flicker between two names near a border', () => {
  const side = 40; // km: 0.01 degrees are 0.9 km
  let now = nextWhere(null, at('오사카', 135.5), side);
  const names = [135.51, 135.5, 135.52, 135.5].map((lng, i) => {
    now = nextWhere(now, at(i % 2 ? '오사카' : '고베', lng), side);
    return now.name;
  });
  expect(names).toEqual(['오사카', '오사카', '오사카', '오사카']);
  now = nextWhere(now, at('고베', 135.4), side);
  expect(now.name).toBe('고베');
  now = nextWhere(now, at('오사카', 135.41), side);
  expect(now.name).toBe('고베');
});

it('says at once that a wide map has no name, and names a closer one at once', () => {
  const wide = nextWhere(at('오사카', 135.5), at(null, 135.5), 300);
  expect(wide.name).toBeNull();
  expect(nextWhere(wide, at('고베', 135.5), 40).name).toBe('고베');
  expect(sideKm({ north: 36, south: 34, east: 136, west: 135 })).toBeCloseTo(222, 0);
});
