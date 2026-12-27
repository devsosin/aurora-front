import type { MapPlace } from '../../components/mapStage';

/** The places of one day in order, and the colour of the day */
export interface DayLine {
  places: MapPlace[];
  color: string;
}

type Point = [number, number];

/** GeoJSON */
interface Ribbons {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: { color: string };
    geometry: { type: 'LineString'; coordinates: Point[] };
  }[];
}

const STEPS = 20;
/** How far the line between two places alone swings out, as a part of its length */
const SWING = 0.18;

/** One line per day. A day of one place has none. */
export const ribbons = (lines: DayLine[]): Ribbons => ({
  type: 'FeatureCollection',
  features: lines
    .filter(({ places }) => places.length > 1)
    .map(({ places, color }) => ({
      type: 'Feature',
      properties: { color },
      geometry: { type: 'LineString', coordinates: curve(places.map((p) => [p.lng, p.lat])) },
    })),
});

/** A soft line through all points: it shows the order, not the way. */
export function curve(points: Point[]): Point[] {
  const [first, second] = points;
  if (!first || !second) return points;
  if (points.length === 2) return bend(first, second);
  const line = points.slice(0, -1).flatMap((from, i) => {
    const to = points[i + 1] ?? from;
    const before = points[i - 1] ?? from;
    const after = points[i + 2] ?? to;
    return Array.from({ length: STEPS }, (_, step) => {
      const t = step / STEPS;
      return onBoth((axis) => spline(before[axis], from[axis], to[axis], after[axis], t));
    });
  });
  return [...line, points.at(-1) ?? second];
}

function bend(from: Point, to: Point): Point[] {
  const middle: Point = [
    (from[0] + to[0]) / 2 - (to[1] - from[1]) * SWING,
    (from[1] + to[1]) / 2 + (to[0] - from[0]) * SWING,
  ];
  return Array.from({ length: STEPS + 1 }, (_, step) => {
    const t = step / STEPS;
    return onBoth(
      (axis) => (1 - t) ** 2 * from[axis] + 2 * t * (1 - t) * middle[axis] + t ** 2 * to[axis],
    );
  });
}

const onBoth = (value: (axis: 0 | 1) => number): Point => [value(0), value(1)];

/** Catmull-Rom, between `b` and `c` */
const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 *
  (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3);
