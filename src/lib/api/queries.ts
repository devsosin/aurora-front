import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { Bounds } from '../area';
import type { ThemeKey } from '../themes';
import { themeNames } from '../themes';
import { get, post } from './client';
import type {
  City,
  CityRoutesPage,
  Companion,
  FoundPlace,
  MapPicksPage,
  PicksPage,
  PlaceDetail,
  ReasonsPage,
  ReportAnswer,
  View,
} from './types';

export const REASONS_PER_PAGE = 10;

export const citiesQuery = queryOptions({
  queryKey: ['cities'],
  queryFn: ({ signal }) => get<City[]>('/v1/cities', {}, signal),
});

/** What the places of the map are chosen by */
export interface Choice {
  view: View;
  themes: ThemeKey[];
  /** A label such as "봄 벚꽃". The API only knows the season: the rest is up to whoever asks */
  season?: string;
}

/**
 * The best places of a city: where its map starts, which seasons it is known for, and its day trips.
 * Page 0 is the chosen list, the others have the rest.
 */
export const cityPicksQuery = (
  city: string,
  { view, themes }: Pick<Choice, 'view' | 'themes'> = { view: 'top', themes: [] },
  page = 0,
) =>
  queryOptions({
    queryKey: ['picks', city, view, themes, page],
    queryFn: ({ signal }) =>
      get<PicksPage>(
        `/v1/cities/${encodeURIComponent(city)}/picks`,
        { view, themes: themeNames(themes), page: page || undefined },
        signal,
      ),
  });

/**
 * The best places of a part of the map, page by page. `bounds` are rounded (`roundedBounds`). It
 * does not try again by itself: somebody who drags the map asks often enough.
 */
export const mapPicksQuery = (bounds: Bounds, { view, themes, season }: Choice) =>
  infiniteQueryOptions({
    queryKey: ['map-picks', bounds, view, themes, season ?? null],
    queryFn: ({ pageParam, signal }) =>
      get<MapPicksPage>(
        '/v1/map/picks',
        {
          ...bounds,
          view,
          themes: themeNames(themes),
          season: season?.split(' ')[0],
          page: pageParam,
        },
        signal,
      ),
    retry: false,
    initialPageParam: 0,
    getNextPageParam: (last, _pages, page) => (last.hasMore ? page + 1 : undefined),
  });

/** The most the API sends on a page */
const MOST_PLACES = 50;

/**
 * The places that most people went to, 70 in two requests. A shared route finds most of its places
 * here, and asks only for the others one by one.
 */
export const popularQuery = (city: string) =>
  queryOptions({
    queryKey: ['popular', city],
    queryFn: async ({ signal }) => {
      const path = `/v1/cities/${encodeURIComponent(city)}/picks`;
      const pages = await Promise.all(
        [0, 1].map((page) =>
          get<PicksPage>(path, { view: 'top', page, pageSize: MOST_PLACES }, signal),
        ),
      );
      return pages.flatMap((page) => page.places);
    },
  });

/** The most the API sends: the duration is filtered here, which it cannot do. */
const ROUTES_PER_PAGE = 50;

export const routesQuery = (city: string, companion?: Companion, theme?: ThemeKey) =>
  infiniteQueryOptions({
    queryKey: ['routes', city, companion ?? null, theme ?? null],
    queryFn: ({ pageParam, signal }) =>
      get<CityRoutesPage>(
        `/v1/cities/${encodeURIComponent(city)}/routes`,
        {
          companion,
          themes: themeNames(theme ? [theme] : []),
          page: pageParam,
          pageSize: ROUTES_PER_PAGE,
        },
        signal,
      ),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, page) => (last.hasMore ? page + 1 : undefined),
  });

/** In all cities without one */
export const searchQuery = (city: string | undefined, name: string) =>
  queryOptions({
    queryKey: ['search', city ?? null, name],
    queryFn: ({ signal }) => get<FoundPlace[]>('/v1/places/search', { name, city }, signal),
    enabled: name !== '',
  });

export const placeQuery = (id: number, companion: Companion | undefined) =>
  queryOptions({
    queryKey: ['place', id, companion ?? null],
    queryFn: ({ signal }) => get<PlaceDetail>(`/v1/places/${id}`, { companion }, signal),
  });

export const getReasons = (
  id: number,
  params: { companion?: Companion; page: number; pageSize: number },
  signal: AbortSignal,
) => get<ReasonsPage>(`/v1/places/${id}/reasons`, params, signal);

export const sendReport = (id: number, answer: ReportAnswer) =>
  post(`/v1/places/${id}/reports`, { answer });
