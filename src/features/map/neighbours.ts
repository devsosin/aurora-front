import type { City } from '../../lib/api/types';
import { distanceKm } from '../../lib/geo';

export interface Point {
  x: number;
  y: number;
}

/** The part of the map that is seen, in pixels */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

/** A trip of a day: Kyoto from Osaka (44 km), and Nagoya from Kyoto (105 km) */
const NEAR_KM = 120;
/** Farther away one looks at a region, not at the places of a city. */
const ARRIVE_ZOOM = 9.5;
/**
 * The middle of the map is in another city from here on. It must also be twice as close to it as to
 * the open one. So between two cities nothing changes, and after a change it takes most of the way
 * back to change again.
 */
const ARRIVE_KM = 15;

/** The nearest first */
export const neighboursOf = (here: City, cities: City[]) =>
  cities
    .filter((city) => city.city !== here.city)
    .map((city) => ({ city, km: distanceKm(here, city) }))
    .filter(({ km }) => km <= NEAR_KM)
    .sort((a, b) => a.km - b.km);

/** The other city that one has moved the map to, if any. `middle` is that of the map that is seen. */
export function arrivedAt(
  middle: { lat: number; lng: number },
  zoom: number,
  here: City,
  cities: City[],
): City | undefined {
  if (zoom < ARRIVE_ZOOM) return undefined;
  const [nearest] = cities
    .map((city) => ({ city, km: distanceKm(middle, city) }))
    .sort((a, b) => a.km - b.km);
  if (!nearest || nearest.city.city === here.city || nearest.km > ARRIVE_KM) return undefined;
  return distanceKm(middle, here) > 2 * nearest.km ? nearest.city : undefined;
}

/**
 * Where the middle of a sign goes: on its city, or at the edge in its direction (`angle`, clockwise
 * from the right) while the city is out of sight.
 */
export function signAt(city: Point, box: Box, size: Size): Point & { angle: number | null } {
  const [reachX, reachY] = [
    Math.max(0, (box.right - box.left - size.width) / 2),
    Math.max(0, (box.bottom - box.top - size.height) / 2),
  ];
  const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  const [right, down] = [city.x - x, city.y - y];
  if (Math.abs(right) <= reachX && Math.abs(down) <= reachY) return { ...city, angle: null };
  const part = Math.min(
    right ? reachX / Math.abs(right) : Infinity,
    down ? reachY / Math.abs(down) : Infinity,
  );
  return { x: x + right * part, y: y + down * part, angle: Math.atan2(down, right) };
}

/** Around a sign, to what it must not cover */
const SIGN_GAP = 4;
const SLIDE_STEP = 6;
/** So far a sign may turn away from its city, seen from the middle: further it would point elsewhere. */
const MAX_TURN = Math.PI / 3;
/** So far a sign may be from the city it lies on */
const MAX_ASIDE = 72;

/** What there is to place for one city, in pixels. The city is where the map has it. */
interface SignWish {
  city: Point;
  full: Size;
  small: Size;
  /** Where it is now, if that was chosen before: it stays there while that is as good. */
  now?: Point & { isSmall: boolean };
}

export interface SignSpot extends Point {
  isSmall: boolean;
}

/** The covered parts of the map: photos with their names must stay free, the numbers of a route should. */
export interface Taken {
  photos: Box[];
  numbers: Box[];
}

const around = ({ x, y }: Point, { width, height }: Size, gap = 0): Box => ({
  left: x - width / 2 - gap,
  right: x + width / 2 + gap,
  top: y - height / 2 - gap,
  bottom: y + height / 2 + gap,
});

const overlap = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const isInside = (a: Box, b: Box) =>
  a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;

/** Spots for a sign, the best first: where it belongs, then along the edge, or around its city. */
function spotsFor(city: Point, box: Box, size: Size): Point[] {
  const best = signAt(city, box, size);
  const far = (point: Point) => Math.hypot(point.x - best.x, point.y - best.y);
  const spots: Point[] = [];
  if (best.angle === null) {
    for (let x = -MAX_ASIDE; x <= MAX_ASIDE; x += SLIDE_STEP) {
      for (let y = -MAX_ASIDE; y <= MAX_ASIDE; y += SLIDE_STEP) {
        spots.push({ x: best.x + x, y: best.y + y });
      }
    }
  } else {
    const middle = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
    const [left, right] = [box.left + size.width / 2, box.right - size.width / 2];
    const [top, bottom] = [box.top + size.height / 2, box.bottom - size.height / 2];
    for (let x = left; x <= right; x += SLIDE_STEP) spots.push({ x, y: top }, { x, y: bottom });
    for (let y = top; y <= bottom; y += SLIDE_STEP) spots.push({ x: left, y }, { x: right, y });
    // The steps may end short of the corners.
    for (const x of [left, right]) spots.push({ x, y: top }, { x, y: bottom });
    const turn = ({ x, y }: Point) => {
      const by = Math.abs(Math.atan2(y - middle.y, x - middle.x) - (best.angle ?? 0));
      return Math.min(by, 2 * Math.PI - by);
    };
    return [
      best,
      ...spots.filter((spot) => turn(spot) <= MAX_TURN).sort((a, b) => far(a) - far(b)),
    ];
  }
  return [best, ...spots.filter((spot) => far(spot) <= MAX_ASIDE).sort((a, b) => far(a) - far(b))];
}

/**
 * Where the signs of the cities go so that they cover nothing. The nearest city comes first and
 * chooses first. One without a free spot is shown smaller, and without a spot for that it is left
 * out (`null`).
 */
export function placeSigns(
  wishes: SignWish[],
  box: Box,
  { photos, numbers }: Taken,
): (SignSpot | null)[] {
  const placed: Box[] = [];
  return wishes.map(({ city, full, small, now }) => {
    const tries = [
      { size: full, isSmall: false, taken: [...photos, ...numbers] },
      { size: full, isSmall: false, taken: photos },
      { size: small, isSmall: true, taken: photos },
    ];
    for (const { size, isSmall, taken } of tries) {
      const isFree = (spot: Point) => {
        const own = around(spot, size, SIGN_GAP);
        return (
          isInside(around(spot, size), box) && ![...taken, ...placed].some((it) => overlap(own, it))
        );
      };
      const spots = spotsFor(city, box, size);
      // Not a pixel along the edge without a reason
      const old = now?.isSmall === isSmall ? spots.find((spot) => isClose(spot, now)) : undefined;
      const spot = old && isFree(old) ? old : spots.find(isFree);
      if (!spot) continue;
      placed.push(around(spot, size));
      return { x: spot.x, y: spot.y, isSmall };
    }
    return null;
  });
}

const isClose = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) <= SLIDE_STEP / 2 && Math.abs(a.y - b.y) <= SLIDE_STEP / 2;
