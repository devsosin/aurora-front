/** Where the sheet over the map can rest */
export type PanelHeight = 'low' | 'middle' | 'high';

/** How far the panel is scrolled at each height */
export type Stops = Record<PanelHeight, number>;

const HEIGHTS: PanelHeight[] = ['low', 'middle', 'high'];
/** Pixels per millisecond: a finger that is lifted while it moves at least this fast has flicked. */
export const FLICK = 0.2;

/** From the height of the gap above the sheet, and of the part of it that shows the map at middle height */
export const stopsOf = (gap: number, view: number): Stops => ({
  low: 0,
  middle: gap - view,
  high: gap,
});

export const nearest = (stops: Stops, top: number): PanelHeight =>
  HEIGHTS.reduce((best, height) =>
    Math.abs(stops[height] - top) < Math.abs(stops[best] - top) ? height : best,
  );

/**
 * Where a sheet that was let go at `top` comes to rest: at the nearest height, and after a flick one
 * height further in its direction than where it started (`from`), never past the last one.
 * `speed` is in pixels per millisecond, positive upwards.
 */
export function settle(stops: Stops, from: number, top: number, speed = 0): PanelHeight {
  const close = nearest(stops, top);
  if (Math.abs(speed) < FLICK) return close;
  const start = HEIGHTS.indexOf(nearest(stops, from));
  const next = HEIGHTS[start + Math.sign(speed)];
  if (!next) return close;
  // A long drag that ends in a flick may already be further.
  const isFurther = (stops[close] - stops[next]) * Math.sign(speed) > 0;
  return isFurther ? close : next;
}
