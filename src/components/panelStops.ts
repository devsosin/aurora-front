/** Where the sheet over the map can rest */
export type PanelHeight = 'low' | 'middle' | 'high';

/** How far the sheet is raised at each height, in pixels from low */
export type Stops = Record<PanelHeight, number>;

const HEIGHTS: PanelHeight[] = ['low', 'middle', 'high'];
/** Pixels per millisecond: a finger that is lifted while it moves at least this fast has flicked. */
const FLICK = 0.2;

/** From the height of the map above a low sheet (`gap`), and above one at middle height (`view`) */
export const stopsOf = (gap: number, view: number): Stops => ({
  low: 0,
  middle: gap - view,
  high: gap,
});

export const nearest = (stops: Stops, top: number): PanelHeight =>
  HEIGHTS.reduce((best, height) =>
    Math.abs(stops[height] - top) < Math.abs(stops[best] - top) ? height : best,
  );

/** The height after this one, up for a positive direction */
export const next = (height: PanelHeight, direction: number): PanelHeight | undefined =>
  HEIGHTS[HEIGHTS.indexOf(height) + Math.sign(direction)];

/**
 * Where a sheet that was let go at `top` comes to rest: at the nearest height, and after a flick one
 * height further in its direction than where it started (`from`), never past the last one.
 * `speed` is in pixels per millisecond, positive upwards.
 */
export function settle(stops: Stops, from: number, top: number, speed = 0): PanelHeight {
  const close = nearest(stops, top);
  if (Math.abs(speed) < FLICK) return close;
  const further = next(nearest(stops, from), speed);
  if (!further) return close;
  // A long drag that ends in a flick may already be further.
  const isFurther = (stops[close] - stops[further]) * Math.sign(speed) > 0;
  return isFurther ? close : further;
}
