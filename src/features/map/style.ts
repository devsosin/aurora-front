import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  StyleSpecification,
} from 'maplibre-gl';
import type { DayLine } from './ribbon';
import { ribbons } from './ribbon';

/** The source with the map itself */
export const TILE_SOURCE = 'tiles';
/** The source with a line per day */
export const ROUTE_SOURCE = 'route';

const PALETTE = {
  light: {
    land: '#E6EAE8',
    green: '#D6E2D6',
    town: '#DFE4E3',
    water: '#B9D0D9',
    minor: '#F0F3F2',
    major: '#FAFBFA',
    edge: '#CDD6D4',
    rail: '#A9B6BA',
    text: '#566468',
    halo: '#EEF1F0',
  },
  dark: {
    land: '#1B2225',
    green: '#1D2C28',
    town: '#20292C',
    water: '#0F2731',
    minor: '#273135',
    major: '#344044',
    edge: '#1B2225',
    rail: '#445257',
    text: '#96A3A7',
    halo: '#171D20',
  },
};

const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a>, ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';

const classes = (...names: string[]): ExpressionSpecification => [
  'in',
  ['get', 'class'],
  ['literal', names],
];

/** Farther away there are only countries: roads and towns would cover them. */
const CITY_ZOOM = 7;

/** Line width from zoom 10 to 16 */
const width = (from: number, to: number): ExpressionSpecification => [
  'interpolate',
  ['exponential', 1.5],
  ['zoom'],
  10,
  from,
  16,
  to,
];

/** A quiet map: land, water, roads, the route, and town names in Korean, else in English. */
export function mapStyle(dark: boolean, lines: DayLine[]): StyleSpecification {
  const color = PALETTE[dark ? 'dark' : 'light'];
  const from = (layer: string) => ({ source: TILE_SOURCE, 'source-layer': layer });
  const line = (
    id: string,
    layer: string,
    filter: FilterSpecification,
    lineColor: string,
    lineWidth: ExpressionSpecification,
  ): LayerSpecification => ({
    id,
    type: 'line',
    ...from(layer),
    filter,
    paint: { 'line-color': lineColor, 'line-width': lineWidth },
  });
  const ribbon = (id: string, lineWidth: number, opacity: number): LayerSpecification => ({
    id,
    type: 'line',
    source: ROUTE_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': lineWidth, 'line-opacity': opacity },
  });
  const majorRoads = classes('motorway', 'trunk', 'primary', 'secondary');

  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      [TILE_SOURCE]: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
        attribution: ATTRIBUTION,
      },
      [ROUTE_SOURCE]: { type: 'geojson', data: ribbons(lines) },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': color.land } },
      {
        id: 'green',
        type: 'fill',
        ...from('landcover'),
        filter: classes('wood', 'grass', 'wetland'),
        paint: { 'fill-color': color.green },
      },
      {
        id: 'town',
        type: 'fill',
        ...from('landuse'),
        filter: classes('residential', 'commercial', 'industrial'),
        paint: { 'fill-color': color.town, 'fill-opacity': 0.6 },
      },
      { id: 'park', type: 'fill', ...from('park'), paint: { 'fill-color': color.green } },
      { id: 'water', type: 'fill', ...from('water'), paint: { 'fill-color': color.water } },
      line('river', 'waterway', classes('river', 'canal'), color.water, width(1, 5)),
      {
        ...line(
          'minor-road',
          'transportation',
          classes('minor', 'service', 'tertiary'),
          color.minor,
          width(0.4, 9),
        ),
        minzoom: 12,
      },
      {
        ...line('road-edge', 'transportation', majorRoads, color.edge, width(1.8, 17)),
        minzoom: CITY_ZOOM,
      },
      {
        ...line('road', 'transportation', majorRoads, color.major, width(1, 14)),
        minzoom: CITY_ZOOM,
      },
      {
        ...line('rail', 'transportation', classes('rail', 'transit'), color.rail, width(0.8, 2)),
        minzoom: CITY_ZOOM,
      },
      {
        ...line(
          'border',
          'boundary',
          ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
          color.edge,
          width(1, 1),
        ),
        maxzoom: CITY_ZOOM,
      },
      ribbon('route-ribbon', 16, dark ? 0.32 : 0.2),
      ribbon('route-line', 3.5, 1),
      {
        id: 'town-name',
        type: 'symbol',
        minzoom: CITY_ZOOM,
        ...from('place'),
        filter: [
          'all',
          classes('city', 'town', 'suburb', 'quarter'),
          ['any', ['has', 'name:ko'], ['has', 'name:en']],
        ],
        layout: {
          'text-field': ['coalesce', ['get', 'name:ko'], ['get', 'name:en']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 14, 14],
          'text-padding': 12,
        },
        paint: {
          'text-color': color.text,
          'text-halo-color': color.halo,
          'text-halo-width': 1.4,
        },
      },
    ],
  };
}
