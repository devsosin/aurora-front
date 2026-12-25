import type { PlacePin } from '../../lib/api/types';
import { categoryLabel } from '../../lib/words';

export interface PinPoint {
  id: number;
  x: number;
  y: number;
}

/** Closest that two photos may be, in pixels: a photo with its name under it */
const GAP = 72;

/**
 * The places that keep their photo and name; the others shrink to dots. `points` are in order of
 * importance. The active ones (hovered, opened) are always large.
 */
export function largePins(points: PinPoint[], active: ReadonlySet<number>): Set<number> {
  const large: PinPoint[] = [];
  for (const point of points) {
    const crowded = large.some(
      (other) => Math.abs(other.x - point.x) < GAP && Math.abs(other.y - point.y) < GAP,
    );
    if (!crowded || active.has(point.id)) large.push(point);
  }
  return new Set(large.map((point) => point.id));
}

/** The name without its Chinese part, as for the towns on the map. */
export const pinLabel = ({ name, category }: Pick<PlacePin, 'name' | 'category'>) =>
  name
    .replace(/\p{Script=Han}+/gu, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replaceAll('( ', '(')
    .trim() || categoryLabel(category);
