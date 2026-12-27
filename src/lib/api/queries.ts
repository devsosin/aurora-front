import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { ThemeKey } from '../themes';
import { themeNames } from '../themes';
import { get, post } from './client';
import type {
  City,
  CityRoutesPage,
  Companion,
  FoundPlace,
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

/** Page 0 is the chosen list, the pages after it have the other places. */
export const picksQuery = (city: string, view: View, themes: ThemeKey[]) =>
  infiniteQueryOptions({
    queryKey: ['picks', city, view, themes],
    queryFn: ({ pageParam, signal }) =>
      get<PicksPage>(
        `/v1/cities/${encodeURIComponent(city)}/picks`,
        { view, themes: themeNames(themes), page: pageParam },
        signal,
      ),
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

export const searchQuery = (city: string, name: string) =>
  queryOptions({
    queryKey: ['search', city, name],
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
