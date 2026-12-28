/** From here on the route floats on the map. The same width is in `AppShell.module.css`. */
export const hasRouteCard = () => window.matchMedia('(min-width: 1180px)').matches;

/** Of the route card and its margins */
export const CARD_WIDTH = 344;

/** The panel is a sheet under the map. The same width is in the styles. */
export const isNarrow = () => window.innerWidth < 900;

export const isMotionReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A phone or a tablet: used with a finger */
export const isTouch = () => window.matchMedia('(pointer: coarse)').matches;
