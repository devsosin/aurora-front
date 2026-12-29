import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { Listed, MapList } from '../components/area';
import { CENTRE_ZOOM } from '../components/destination';

import { CARD_WIDTH, hasRouteCard, isNarrow } from '../components/screen';
import { inFirstView } from '../features/map/pins';
import type { Bounds, Layout, View, Where } from '../lib/area';
import {
  MAX_NAMED_KM,
  boundsOf,
  fitView,
  isElsewhere,
  isWithin,
  nextWhere,
  parseView,
  roundedBounds,
  sideKm,
  uncovered,
} from '../lib/area';
import { isNotFound } from '../lib/api/client';
import type { Choice } from '../lib/api/queries';
import { cityPicksQuery, mapPicksQuery } from '../lib/api/queries';
import type { City, MapPicksPage, PickedPlace, PicksPage, PlacePin } from '../lib/api/types';
import { withDayTrips } from '../lib/dayTrips';
import type { ListSearch } from '../lib/search';
import { seasonKey } from '../lib/seasons';
import type { ThemeKey } from '../lib/themes';

/** Closest that the map starts in a city, and for one place */
const CITY_ZOOM = 14;
const PLACE_ZOOM = 12.6;
/** Around the places of a city: pins with their names, on a phone the signs above them */
const AROUND = {
  narrow: { top: 80, bottom: 40, side: 50 },
  wide: { top: 60, bottom: 60, side: 60 },
};
/** The bar of a phone's browser comes and goes: that is not another map. */
const SAME_HEIGHT = 0.15;
/** Where nothing has a size, as in the tests */
const SCREEN = { width: 800, height: 600 };
const NO_THEMES: ThemeKey[] = [];

/** What lies over the map now. The map is there before its library is. */
export function useMapLayout(covered: () => number) {
  const [layout, setLayout] = useState<Layout | null>(null);
  const mapPart = useRef<HTMLElement | null>(null);
  const cardPart = useRef<HTMLElement | null>(null);
  const measure = useCallback(() => {
    if (!mapPart.current) return;
    const { clientWidth, clientHeight } = mapPart.current;
    const card = cardPart.current;
    setLayout((old) => {
      // Hidden: it will come back as it was.
      if (old && !(clientWidth && clientHeight)) return old;
      const next: Layout = {
        width: clientWidth || SCREEN.width,
        height: clientHeight || SCREEN.height,
        covered: covered(),
        card:
          card && hasRouteCard()
            ? { width: CARD_WIDTH, height: card.offsetTop + card.offsetHeight }
            : null,
      };
      return JSON.stringify(old) === JSON.stringify(next) ? old : next;
    });
  }, [covered]);
  const attachMap = useCallback(
    (map: HTMLDivElement) => {
      mapPart.current = map;
      measure();
      const sizes = new ResizeObserver(measure);
      sizes.observe(map);
      return () => {
        mapPart.current = null;
        sizes.disconnect();
      };
    },
    [measure],
  );
  const attachCard = useCallback((card: HTMLElement) => {
    cardPart.current = card;
    return () => {
      cardPart.current = null;
    };
  }, []);
  return { layout, measure, attachMap, attachCard };
}

/** Fixed while the map stays: moving the panel must not change the list. */
interface Area {
  frame: string;
  view: View;
  bounds: Bounds;
  /** Under the card with the route, which lies on the map */
  hole: Bounds | null;
  layout: Layout;
}

const areaOf = (frame: string, view: View, layout: Layout): Area => {
  const { box, hole } = uncovered(layout);
  return {
    frame,
    view,
    bounds: roundedBounds(boundsOf(view, layout, box)),
    hole: hole && boundsOf(view, layout, hole),
    layout,
  };
};

const isResized = (a: Layout, b: Layout) =>
  a.width !== b.width || Math.abs(a.height - b.height) > a.height * SAME_HEIGHT;

/** The city as a whole: where its map starts */
const viewOfCity = (picks: PicksPage | undefined, centre: City | undefined, layout: Layout) =>
  fitView(
    inFirstView(picks?.places ?? [], isNarrow()),
    layout,
    isNarrow() ? AROUND.narrow : AROUND.wide,
    CITY_ZOOM,
  ) ??
  (picks && centre && { lat: centre.lat, lng: centre.lng, zoom: CENTRE_ZOOM });

const isPlain = ({ view, themes, season }: Choice) =>
  view === 'top' && themes.length === 0 && !season;

/** What the city's own list says, until the map has an answer */
const fromCity = (picks: PicksPage, bounds: Bounds, choice: Choice): Listed => ({
  bounds,
  choice,
  places: picks.places.map((place) => ({ ...place, city: picks.city })),
  total: picks.places.length,
  hasMore: false,
  isInstead: false,
});

function fromMap(
  pages: MapPicksPage[],
  area: Area,
  choice: Choice,
  isInstead: boolean,
  trips: { picks: PickedPlace[]; city: string; isWhole: boolean },
): Listed {
  const all = pages.flatMap((page) => page.places);
  const { hole } = area;
  const seen = all.filter(
    (place) =>
      !(hole && isWithin(place, hole)) &&
      // The API was only asked for the season.
      (!choice.season || place.seasons?.some((label) => seasonKey(label) === choice.season)),
  );
  const places = withDayTrips(seen, trips.picks, trips.city, trips.isWhole);
  return {
    bounds: area.bounds,
    choice,
    places,
    total: Math.max(0, (pages[0]?.total ?? 0) - (all.length - places.length)),
    hasMore: pages.at(-1)?.hasMore ?? false,
    isInstead,
  };
}

interface Options {
  /** In the address. Empty on pages without places */
  city: string;
  search: ListSearch;
  /** The same as the API knows it */
  centre: City | undefined;
  /** Whose page is open */
  selected: PlacePin | undefined;
  layout: Layout | null;
  /** What the map itself calls its middle, for places the API has no name for */
  label: { frame: string; name: string | null } | null;
}

/**
 * The places of the part of the map that can be seen. All of it comes from the address and the size
 * of the screen, so the list does not wait for the map, and works without it.
 */
export function useMapPlaces({ city, centre, search, selected, layout, label }: Options) {
  const { at, view: chosen = 'top', season } = search;
  const themes = search.theme ?? NO_THEMES;
  const themeKey = themes.join();
  const choice = useMemo<Choice>(
    () => ({ view: chosen, themes, season }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the router makes a new array each time
    [chosen, themeKey, season],
  );

  // ── Where the map is ──
  const picks = useQuery({ ...cityPicksQuery(city), enabled: city !== '' });
  const isMissing = isNotFound(picks.error);
  const isFar = !at && isMissing && selected !== undefined;
  const frame = at ? `at|${at}` : isFar ? `place|${selected.id}` : `city|${city}`;
  const [area, setArea] = useState<Area | null>(null);
  const isAreaOld = area?.frame !== frame;
  if (city && layout && (isAreaOld || isResized(area.layout, layout))) {
    const view = !isAreaOld
      ? area.view
      : at
        ? parseView(at)
        : isFar
          ? { lat: selected.lat, lng: selected.lng, zoom: PLACE_ZOOM }
          : viewOfCity(picks.data, centre, layout);
    if (view) setArea(areaOf(frame, view, layout));
  }
  const here = city && area?.frame === frame ? area : null;

  // ── What is there ──
  const query = useInfiniteQuery({
    ...mapPicksQuery(here?.bounds ?? NOWHERE, choice),
    enabled: here !== null,
  });
  const isEmptyView = chosen !== 'top' && query.data?.pages[0]?.total === 0;
  const instead = useInfiniteQuery({
    ...mapPicksQuery(here?.bounds ?? NOWHERE, { ...choice, view: 'top' }),
    enabled: here !== null && isEmptyView,
  });
  const answer = isEmptyView ? instead : query;
  const { data } = answer;

  // The map has no day trips of a city, or does not say that they are: the city's own lists do.
  const isWhole = useMemo(() => {
    if (!here || !at) return here !== null;
    const whole = viewOfCity(picks.data, centre, here.layout);
    return whole !== undefined && !isElsewhere(areaOf('', whole, here.layout).bounds, here.bounds);
  }, [here, at, picks.data, centre]);
  const isOfCity = !at || data?.pages[0]?.center.city === city;
  const tripView = isEmptyView ? 'top' : chosen;
  const ofCity = useQueries({
    queries: Array.from(
      { length: (isOfCity && !season && data?.pages.length) || 1 },
      (_, page) => ({
        ...cityPicksQuery(city, { view: tripView, themes }, page),
        enabled: here !== null && !isMissing,
        // The list can do without them.
        retry: false,
      }),
    ),
    combine: joinPicks,
  });
  const listedNow = useMemo(
    () =>
      here && data && !(isOfCity && ofCity.isPending)
        ? fromMap(data.pages, here, choice, isEmptyView, {
            picks: isOfCity ? tripsOf(ofCity.pages, season) : [],
            city,
            isWhole,
          })
        : null,
    [here, data, choice, isEmptyView, isOfCity, ofCity, season, city, isWhole],
  );
  const [last, setLast] = useState<Listed | null>(null);
  const first =
    !last && here && picks.data && !at && isPlain(choice)
      ? fromCity(picks.data, here.bounds, choice)
      : null;
  if (listedNow ? listedNow !== last : first) setLast(listedNow ?? first);
  const isFailed = !listedNow && (answer.isError || (picks.isError && !isMissing && !here));

  // ── What it is called ──
  const [where, setWhere] = useState<(Where & { at: View; frame: string }) | null>(null);
  if (here && where?.frame !== frame) {
    const found = nameOf(here, city, isMissing, query.data?.pages[0], label);
    if (found) {
      const next = { ...found, at: here.view, frame };
      // A city that was chosen is called that. Otherwise the name must not flicker.
      setWhere(at ? { ...nextWhere(where, next, sideKm(here.bounds)), frame } : next);
    }
  }

  const retry = () => {
    if (here) void answer.refetch();
    else void picks.refetch();
  };
  const list: MapList = {
    view: here?.view ?? null,
    // Not before the view is known: the map would take the places that are still listed for it.
    frame: here ? frame : '',
    listed: last,
    isFailed,
    retry,
    more: {
      load: () => void answer.fetchNextPage(),
      isLoading: answer.isFetchingNextPage,
      isFailed: answer.isFetchNextPageError,
    },
    where,
    seasonal: where?.city === city ? picks.data?.seasonal : undefined,
    isRegion: isMissing,
    isUnknown: !at && !selected && (isMissing || (picks.isSuccess && !here && !centre)),
  };
  const isNameless =
    here !== null && where?.frame !== frame && query.data?.pages[0]?.center.name === null;
  return {
    list,
    /** The map is asked what it calls this area. */
    asked: isNameless ? here : null,
    /** The name is about the map as it is now. */
    isSettled: where?.frame === frame,
    /** What to call the map while that is not known: nothing, rather than a wrong name */
    name: where ? where.name : !at || query.isError ? city : query.isPending ? '' : null,
  };
}

const joinPicks = (results: UseQueryResult<PicksPage>[]) => ({
  pages: results.flatMap(({ data }) => data ?? []),
  isPending: results.some(({ isLoading }) => isLoading),
});

/** The city's list, or that of a season, which has all its places on the first page */
const tripsOf = (pages: PicksPage[], season: string | undefined) =>
  season
    ? (pages[0]?.seasonal?.find((label) => seasonKey(label) === season)?.places ?? [])
    : pages.flatMap(({ places }) => places);

const NOWHERE: Bounds = { north: 0, south: 0, east: 0, west: 0 };

/** Undefined while it is not known yet */
function nameOf(
  { frame, bounds }: Area,
  city: string,
  isMissing: boolean,
  page: MapPicksPage | undefined,
  label: Options['label'],
): Where | undefined {
  if (!frame.startsWith('at|')) return { name: city, city: isMissing ? null : city };
  if (!page) return undefined;
  if (page.center.name !== null) return page.center;
  if (sideKm(bounds) > MAX_NAMED_KM) return { name: null, city: null };
  return label?.frame === frame ? { name: label.name, city: null } : undefined;
}
