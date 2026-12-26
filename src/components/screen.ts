/** From here on the route floats on the map. The same width is in `AppShell.module.css`. */
export const hasRouteCard = () => window.matchMedia('(min-width: 1180px)').matches;

/** A phone or a tablet: used with a finger */
export const isTouch = () => window.matchMedia('(pointer: coarse)').matches;
