import type { City } from '../../lib/api/types';
import { distanceKm } from '../../lib/geo';

interface Point {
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
export function signAt(
  city: Point,
  box: Box,
  size: { width: number; height: number },
): Point & { angle: number | null } {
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
