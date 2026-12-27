interface Point {
  lat: number;
  lng: number;
}

const EARTH_KM = 6371;

/** Straight distance: exact within a city, good enough to tell near from far beyond. */
export function distanceKm(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * EARTH_KM;
}

export const distanceLabel = (km: number) =>
  km < 0.975 ? `${Math.max(50, Math.round(km * 20) * 50)}m` : `${km.toFixed(1)}km`;

const DIRECTIONS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];

/** "북동쪽", from one place to the other */
export function direction(from: Point, to: Point) {
  const east = (to.lng - from.lng) * Math.cos((to.lat * Math.PI) / 180);
  const eighths = Math.round(Math.atan2(east, to.lat - from.lat) / (Math.PI / 4));
  return `${DIRECTIONS.at(eighths % 8) ?? ''}쪽`;
}
