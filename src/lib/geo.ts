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
