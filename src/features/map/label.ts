import type { Map as MapLibre } from 'maplibre-gl';
import type { Bounds } from '../../lib/area';
import { isWithin, middleOf } from '../../lib/area';
import { distanceKm } from '../../lib/geo';
import { TILE_SOURCE } from './style';

/** How much nearer than a city a smaller place must be: more people know the name of the city. */
const FARTHER: Record<string, number | undefined> = { city: 1, town: 2, village: 4 };

export interface Label {
  kind: string;
  name: string;
  lat: number;
  lng: number;
}

/** The nearest to the middle, for its size. Only what is in sight. */
export function chooseLabel(labels: Label[], bounds: Bounds): string | null {
  const middle = middleOf(bounds);
  const far = (label: Label) => distanceKm(middle, label) * (FARTHER[label.kind] ?? Infinity);
  const [nearest] = labels
    .filter((label) => isWithin(label, bounds))
    .sort((a, b) => far(a) - far(b));
  return nearest?.name ?? null;
}

/** The part of a feature that is read here: the library has no types of its own for it. */
interface Point {
  geometry: { type: string; coordinates: number[] };
  properties: Record<string, unknown>;
}

/** The Korean name that the map has for the middle of an area, from the tiles that are there */
export function nearestLabel(map: MapLibre, bounds: Bounds): string | null {
  const features = map.querySourceFeatures(TILE_SOURCE, {
    sourceLayer: 'place',
    filter: [
      'all',
      ['has', 'name:ko'],
      ['in', ['get', 'class'], ['literal', Object.keys(FARTHER)]],
    ],
  }) as unknown as Point[];
  const labels = features.flatMap(({ geometry, properties }): Label[] => {
    const [lng, lat] = geometry.type === 'Point' ? geometry.coordinates : [];
    if (lng === undefined || lat === undefined) return [];
    return [{ kind: String(properties.class), name: String(properties['name:ko']), lat, lng }];
  });
  return chooseLabel(labels, bounds);
}
