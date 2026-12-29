import type { PickedPlace, PlacePin } from '../../lib/api/types';
import { distanceKm } from '../../lib/geo';
import { categoryLabel } from '../../lib/words';

export interface PinPoint {
  id: number;
  x: number;
  y: number;
}

/** A photo with its name, only the number in the route or the name, or a dot */
export interface PinLook {
  kind: 'photo' | 'number' | 'name' | 'dot';
  /** Pixels to the right, for pins that would cover each other */
  shift: number;
}

/** Closest that two photos may be, in pixels: a photo with its name under it */
const GAP = 72;
/** The same between a photo and a number */
const NUMBER_GAP = { x: 40, y: 36 };
const NUMBER = { width: 24, height: 22 };
const SHIFT = 25;
/** Farther away a number would point at another place: it waits as a dot until one zooms in. */
const MAX_SHIFT = 2 * SHIFT;

/** Around the middle of the places, at least this far, they are in the city itself. A large screen has room for more. */
const CITY_KM = { narrow: 8, wide: 12 };
/** On a large screen, day trips that are more than this part of the places are why people come. */
const FEW = 1 / 5;

/**
 * Which places keep their photo and name. `points` are in order of importance. The active ones
 * (hovered, opened) are always large, and those of the route (`numbered`) keep their number while there is room.
 * The `leading` ones step aside a little to keep their photo.
 */
export function pinLooks(
  points: PinPoint[],
  active: ReadonlySet<number>,
  numbered: ReadonlySet<number>,
  leading: ReadonlySet<number> = new Set(),
): Map<number, PinLook> {
  const looks = new Map<number, PinLook>();
  const photos: PinPoint[] = [];
  const numbers: PinPoint[] = [];
  const isNear = (a: PinPoint, b: PinPoint, x: number, y: number) =>
    Math.abs(a.x - b.x) < x && Math.abs(a.y - b.y) < y;

  for (const point of points) {
    const isCrowded = (x: number) =>
      photos.some((other) => isNear(other, { ...point, x }, GAP, GAP)) ||
      numbers.some((other) => isNear(other, { ...point, x }, NUMBER_GAP.x, NUMBER_GAP.y));
    // Next to one of the photos, on either side: the nearest free spot. Zooming in brings it back to its place.
    const aside = leading.has(point.id)
      ? photos
          .flatMap((other) => [other.x - GAP - point.x, other.x + GAP - point.x])
          .filter((shift) => Math.abs(shift) <= GAP)
          .toSorted((a, b) => Math.abs(a) - Math.abs(b))
      : [];
    const free = [0, ...aside].find((shift) => !isCrowded(point.x + shift));
    if (free !== undefined || active.has(point.id)) {
      const shift = free ?? 0;
      photos.push({ ...point, x: point.x + shift });
      looks.set(point.id, { kind: 'photo', shift });
    } else if (numbered.has(point.id)) {
      let shift = 0;
      const covers = (other: PinPoint) =>
        isNear(other, { ...point, x: point.x + shift }, NUMBER.width, NUMBER.height);
      while (shift < MAX_SHIFT && numbers.some(covers)) shift += SHIFT;
      if (numbers.some(covers)) {
        looks.set(point.id, { kind: 'dot', shift: 0 });
      } else {
        numbers.push({ ...point, x: point.x + shift });
        looks.set(point.id, { kind: 'number', shift });
      }
    } else {
      looks.set(point.id, { kind: 'dot', shift: 0 });
    }
  }
  return looks;
}

/** From the middle of a photo to its end */
const PHOTO_HALF = 24;
/** The open photo is larger. */
const ON = 1.18;
/** The number of the route hangs over the upper left corner. */
const NUMBER_OVER = 9;
/** The name is under the photo, on two lines at most. */
const NAME_BOX = { width: 92, line: 15, letter: 12 };

/** What a pin covers of the map, in pixels: nothing worth keeping free when it is a dot. */
export function pinBoxes(
  { x, y }: PinPoint,
  { kind, shift }: PinLook,
  { label, isNumbered, isOpen }: { label: string; isNumbered: boolean; isOpen: boolean },
) {
  const middle = x + shift;
  if (kind === 'dot' || kind === 'name') return [];
  const half = kind === 'number' ? NUMBER.width / 2 : PHOTO_HALF * (isOpen ? ON : 1);
  const over = kind === 'photo' && isNumbered ? half + NUMBER_OVER : half;
  const sign = { left: middle - over, right: middle + half, top: y - over, bottom: y + half };
  if (kind === 'number') return [sign];
  const wanted = label.length * NAME_BOX.letter;
  const name = Math.min(NAME_BOX.width, wanted) / 2;
  const lines = wanted > NAME_BOX.width ? 2 : 1;
  const bottom = y + PHOTO_HALF + 4 + lines * NAME_BOX.line;
  return [sign, { left: middle - name, right: middle + name, top: y, bottom }];
}

/** How close a name may be to a photo, and to another name */
const NAME_GAP = { photo: { x: 64, y: 54 }, name: { x: 60, y: 24 } };

/** Cities on the map of a continent: where a photo has no room, the name is enough to choose. */
export function cityLooks(
  points: PinPoint[],
  active: ReadonlySet<number>,
): ReadonlyMap<number, PinLook> {
  const placed: { point: PinPoint; kind: 'photo' | 'name' }[] = [];
  const isFree = (point: PinPoint, gaps: Record<'photo' | 'name', { x: number; y: number }>) =>
    placed.every(
      ({ point: other, kind }) =>
        Math.abs(other.x - point.x) >= gaps[kind].x || Math.abs(other.y - point.y) >= gaps[kind].y,
    );
  return new Map(
    points.map((point) => {
      const kind =
        active.has(point.id) || isFree(point, { photo: { x: GAP, y: GAP }, name: NAME_GAP.photo })
          ? 'photo'
          : isFree(point, NAME_GAP)
            ? 'name'
            : 'dot';
      if (kind !== 'dot') placed.push({ point, kind });
      return [point.id, { kind, shift: 0 }];
    }),
  );
}

export const sameLooks = (a: ReadonlyMap<number, PinLook>, b: ReadonlyMap<number, PinLook>) =>
  a.size === b.size &&
  [...a].every(([id, look]) => {
    const other = b.get(id);
    return other?.kind === look.kind && other.shift === look.shift;
  });

const median = (numbers: number[]) =>
  numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;

/**
 * The places the first view fits. Day trips stay on the map outside of it: they would push the
 * places of the city together. The API names some of them, others are only far away.
 */
export function inFirstView(
  all: (PlacePin & Pick<PickedPlace, 'dayTrip'>)[],
  narrow: boolean,
): PlacePin[] {
  const own = all.filter(({ dayTrip }) => !dayTrip);
  const places = own.length > 0 ? own : all;
  const middle = { lat: median(places.map((p) => p.lat)), lng: median(places.map((p) => p.lng)) };
  const distances = places.map((place) => distanceKm(middle, place));
  const limit = Math.max(narrow ? CITY_KM.narrow : CITY_KM.wide, 2 * median(distances));
  const city = places.filter((_, i) => (distances[i] ?? 0) <= limit);
  return narrow || places.length - city.length <= places.length * FEW ? city : places;
}

/** The name without its Chinese part, as for the towns on the map. */
export const pinLabel = ({ name, category }: Pick<PlacePin, 'name' | 'category'>) =>
  name
    .replace(/\p{Script=Han}+/gu, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replaceAll('( ', '(')
    .trim() || categoryLabel(category);
