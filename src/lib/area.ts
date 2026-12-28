import type { PlacePin } from './api/types';
import { distanceKm } from './geo';

/** Where the map is: the middle of what can be seen of it, and how close */
export interface View {
  lat: number;
  lng: number;
  zoom: number;
}

export interface Bounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

/** A part of the map on the screen, in pixels */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** What lies over the map, in pixels */
export interface Layout {
  width: number;
  height: number;
  /** So much of the lower end is under the panel */
  covered: number;
  /** The card of the route at the right: how wide with its margins, and how far down it goes */
  card: { width: number; height: number } | null;
}

/** The world is so wide at zoom 0, in pixels. */
const WORLD = 512;
const MAX_LAT = 85;
/** Below a short card there is map to look at, from this part of the height on. */
const ROOM_BELOW = 1 / 4;

// ── The address ───────────────────────────────────────────────────────────────

const VIEW = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?),(\d{1,2}(?:\.\d+)?)$/;
const MAX_ZOOM = 18;

const wrapped = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;

/** "34.6937,135.5023,11.5": exact to ten metres, always the same for the same view */
export const formatView = ({ lat, lng, zoom }: View) =>
  [Number(lat.toFixed(4)), Number(wrapped(lng).toFixed(4)), Number(zoom.toFixed(2))].join();

export function parseView(text: string): View | undefined {
  const [lat, lng, zoom] = (VIEW.exec(text) ?? []).slice(1).map(Number);
  if (lat === undefined || lng === undefined || zoom === undefined) return undefined;
  if (Math.abs(lat) > MAX_LAT || Math.abs(lng) > 180 || zoom > MAX_ZOOM) return undefined;
  return { lat, lng, zoom };
}

// ── What can be seen ──────────────────────────────────────────────────────────

/** A place on a world that is 1 wide and high, as the map draws it (Mercator) */
const toWorld = ({ lat, lng }: Pick<View, 'lat' | 'lng'>) => ({
  x: (lng + 180) / 360,
  y: 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI),
});

const toLat = (y: number) => {
  const lat = (Math.atan(Math.sinh((0.5 - y) * 2 * Math.PI)) * 180) / Math.PI;
  return Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
};

/** Left of the card and above the panel: what the map moves to goes into its middle. */
export const freeColumn = ({ width, height, covered, card }: Layout): Box => ({
  left: 0,
  top: 0,
  right: width - (card?.width ?? 0),
  bottom: height - covered,
});

/** The box around all that is not covered. A short card is a hole in it. */
export function uncovered(layout: Layout): { box: Box; hole: Box | null } {
  const { width, height, card } = layout;
  const column = freeColumn(layout);
  if (!card || height - card.height < height * ROOM_BELOW) return { box: column, hole: null };
  return {
    box: { ...column, right: width },
    hole: { left: column.right, top: 0, right: width, bottom: card.height },
  };
}

/** Where a part of the screen is on the map, while `view` is in the middle of the free column. */
export function boundsOf(view: View, layout: Layout, box: Box): Bounds {
  const column = freeColumn(layout);
  const [x, y] = [(column.left + column.right) / 2, (column.top + column.bottom) / 2];
  const size = WORLD * 2 ** view.zoom;
  const middle = toWorld(view);
  const lngAt = (pixel: number) => (middle.x + (pixel - x) / size) * 360 - 180;
  const [west, east] = [lngAt(box.left), lngAt(box.right)];
  const isWorld = east - west >= 360;
  return {
    north: toLat(middle.y + (box.top - y) / size),
    south: toLat(middle.y + (box.bottom - y) / size),
    east: isWorld ? 180 : east,
    west: isWorld ? -180 : west,
  };
}

/**
 * As the server rounds them, always outwards: after a small move they are the same, and so is the
 * request. See `refs/design/map-follow/API.md` of the workspace.
 */
export function roundedBounds({ north, south, east, west }: Bounds): Bounds {
  const side = Math.max(east - west, north - south);
  const step = 2 ** (Math.floor(Math.log2(Math.max(side, 1 / 128))) - 4);
  return {
    north: Math.min(Math.ceil(north / step) * step, 90),
    south: Math.max(Math.floor(south / step) * step, -90),
    east: Math.ceil(east / step) * step,
    west: Math.floor(west / step) * step,
  };
}

export const isWithin = ({ lat, lng }: Pick<View, 'lat' | 'lng'>, bounds: Bounds) =>
  lat <= bounds.north &&
  lat >= bounds.south &&
  (((lng - bounds.west) % 360) + 360) % 360 <= bounds.east - bounds.west;

export const middleOf = ({ north, south, east, west }: Bounds) => ({
  lat: (north + south) / 2,
  lng: (east + west) / 2,
});

/** The longer side */
export function sideKm(bounds: Bounds) {
  const { north, south, east, west } = bounds;
  const { lat, lng } = middleOf(bounds);
  return Math.max(
    distanceKm({ lat: north, lng }, { lat: south, lng }),
    distanceKm({ lat, lng: west }, { lat, lng: east }),
  );
}

/** Less than this part of two areas in common: one looks at something else. */
const SAME_AREA = 0.5;

export function isElsewhere(a: Bounds, b: Bounds) {
  const size = ({ north, south, east, west }: Bounds) =>
    Math.max(0, north - south) * Math.max(0, east - west);
  const common = size({
    north: Math.min(a.north, b.north),
    south: Math.max(a.south, b.south),
    east: Math.min(a.east, b.east),
    west: Math.max(a.west, b.west),
  });
  return common < SAME_AREA * Math.max(size(a), size(b));
}

/** The view that has all places in this box, no closer than `maxZoom`. */
export function fitView(
  places: PlacePin[],
  layout: Layout,
  padding: { top: number; bottom: number; side: number },
  maxZoom: number,
): View | undefined {
  if (places.length === 0) return undefined;
  const points = places.map(toWorld);
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const column = freeColumn(layout);
  const width = Math.max(1, column.right - column.left - 2 * padding.side);
  const height = Math.max(1, column.bottom - column.top - padding.top - padding.bottom);
  const scale = Math.min(width / (right - left), height / (bottom - top)) / WORLD;
  const zoom = Math.max(0, Math.min(maxZoom, Math.log2(scale)));
  // More room above than below: the middle of the places is that much lower than that of the box.
  const down = (padding.top - padding.bottom) / 2 / (WORLD * 2 ** zoom);
  return { lat: toLat((top + bottom) / 2 - down), lng: ((left + right) / 2) * 360 - 180, zoom };
}

// ── How often to ask ──────────────────────────────────────────────────────────

const MINUTE = 60_000;
/** The map must rest for so long: a finger may be about to move it further. */
const REST_MS = 300;
/** So many moves in a minute are answered at once. After that only one per `SLOW_MS`. */
const QUICK = 12;
const SLOW_MS = 3000;

/**
 * How long to wait before the next list. `sent`: when the last ones were asked for. At most 32 in
 * any minute: the server allows 100 requests, and the pages need some of them.
 */
export function waitBefore(sent: readonly number[], now: number) {
  const recent = sent.filter((time) => now - time < MINUTE);
  const last = recent.at(-1);
  if (last === undefined || recent.length < QUICK) return REST_MS;
  return Math.max(REST_MS, last + SLOW_MS - now);
}

// ── The name at the top ───────────────────────────────────────────────────────

/** Where the map is: `name` is null when it shows too much for one. `city` is one of the API. */
export interface Where {
  name: string | null;
  city: string | null;
}

/** The API names the middle of maps up to this size. */
export const MAX_NAMED_KM = 200;
/** The map must move by this part of its longer side before another name replaces the last one. */
const NEXT_NAME = 1 / 8;

/**
 * The next name. Near a border the nearest one changes with every small move, so the last one stays
 * until the map has left the spot where it was right (`at`).
 */
export function nextWhere<T extends Where & { at: Pick<View, 'lat' | 'lng'> }>(
  old: T | null,
  found: T,
  side: number,
): T {
  const isMove = !old || old.name === null || found.name === null || old.name === found.name;
  return isMove || distanceKm(old.at, found.at) >= side * NEXT_NAME ? found : old;
}
