import {
  CatchBoundary,
  Link,
  Outlet,
  useNavigate,
  useRouter,
  useRouterState,
  useSearch,
} from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { PREVIEW_COLOR, dayColor } from '../components/dayColor';
import { cityLink, lastCity, rememberCity, useCity } from '../components/destination';
import { connectLogin, takeAfterSignIn } from '../components/install/login';
import { LoginEntry } from '../components/LoginLinks';
import { AccountEntry } from '../features/account/AccountEntry';
import { SyncTalk } from '../features/account/SyncTalk';
import { MapListContext } from '../components/area';
import { isFirstVisit } from '../components/guide/visit';
import { InstallView } from '../components/install/InstallView';
import { MapLoading } from '../components/MapMessage';
import type { MapPlace } from '../components/mapStage';
import { EMPTY_STAGE, MapStageContext } from '../components/mapStage';
import type { PanelLine } from '../components/panel';
import { PanelContext, createPanel } from '../components/panel';
import type { PanelHeight } from '../components/panelStops';
import { ChoiceView } from '../components/ChoiceView';
import { DatesView } from '../components/DatesView';
import { ToastView } from '../components/ToastView';
import { TripOnMap } from '../features/route/TripOnMap';
import { APP_NAME, TAGLINE } from '../components/usePageTitle';
import { citiesQuery } from '../lib/api/queries';
import type { City, PlacePin } from '../lib/api/types';
import type { View } from '../lib/area';
import { formatView } from '../lib/area';
import { useColorScheme } from '../lib/colorScheme';
import type { ListSearch } from '../lib/search';
import { toRoutesSearch } from '../lib/search';
import { isPlanned, otherMarks } from '../lib/trip/marks';
import { hasKept, placeCount } from '../lib/trip/kept';
import { useTrip, useTrips } from '../lib/trip/store';
import type { SavedPlace, TravellerRoute, Trip } from '../lib/trip/types';
import { MapUnavailable } from './MapUnavailable';
import { hideNews } from '../components/toast';
import { useIsTripList } from '../components/tripSteps';
import { tellWhereSavedIs } from './news';
import { useAfterList } from './useAfterList';
import { useMapLayout, useMapPlaces } from './useMapPlaces';
import styles from './AppShell.module.css';

const MapView = lazy(() => import('../features/map/MapView'));

type Page = 'cities' | 'place' | 'routes' | 'my-route' | 'shared' | 'check' | 'legal' | 'account';

/** Pages that are not about the places of the city, by route */
const PAGES: Record<string, Page | undefined> = {
  '/': 'cities',
  '/cities': 'cities',
  '/city/$city/place/$placeId': 'place',
  '/city/$city/routes': 'routes',
  '/city/$city/my-route': 'my-route',
  '/city/$city/shared': 'shared',
  '/city/$city/check': 'check',
  '/privacy': 'legal',
  '/terms': 'legal',
  '/login': 'account',
  '/signup': 'account',
  '/password': 'account',
};

/** What the handle does next */
const HANDLE_LABEL: Record<PanelHeight, string> = {
  low: '내용 펼쳐 보기',
  middle: '지도 가리고 넓게 보기',
  high: '지도 다시 보기',
};

export function AppShell(): ReactNode {
  const openCity = useCity();
  const city = openCity || lastCity();
  const page = useRouterState({ select: (state) => PAGES[state.matches.at(-1)?.routeId ?? ''] });
  const { page: pageOfCity, ...search } = useSearch({ from: '__root__' });
  const navigate = useNavigate();
  const router = useRouter();
  const { dark, toggle } = useColorScheme();
  /** A form or a long text: nothing of the city is in the header. */
  const isText = page === 'legal' || page === 'account';
  useEffect(() => {
    connectLogin(() => void router.navigate({ to: '/login' }));
  }, [router]);
  // Whoever leaves the login otherwise does not come back to what was to follow it.
  useEffect(() => {
    if (!isText) takeAfterSignIn();
  }, [isText]);
  const showsMap = useAfterList();
  const [stage, setStage] = useState(EMPTY_STAGE);
  const [hovered, setHovered] = useState<number | null>(null);
  /** Where the panel rests on a phone, null where it is no sheet over the map */
  const [height, setHeight] = useState<PanelHeight | null>(null);
  const [line, setLine] = useState<PanelLine>({ title: '' });
  const [panel] = useState(() => createPanel(setHeight, setLine));
  // Must stay the same: a new one is detached for a moment while a page opens.
  const attachPanel = useCallback((element: HTMLElement) => panel.attach(element), [panel]);

  useEffect(
    () =>
      router.history.subscribe(({ action }) => {
        panel.travel(action.type !== 'PUSH' && action.type !== 'REPLACE');
      }),
    [router, panel],
  );

  const cities = useQuery(citiesQuery);
  const here = cities.data?.find((one) => one.city === openCity);
  useEffect(() => {
    if (!here) return;
    // A link to one place or to the courses is not yet a choice of the city.
    rememberCity(here.city, page === undefined || !isFirstVisit());
  }, [here, page]);

  // What the panel covers changes with its height, without another size of the map.
  const covered = useCallback(() => panel.covered(), [panel]);
  const { layout, measure, attachMap } = useMapLayout(covered);
  useEffect(measure, [measure, height]);

  const hasPlaces = page === undefined || page === 'place';
  const [label, setLabel] = useState<{ frame: string; name: string | null } | null>(null);
  const { list, asked, isSettled, name } = useMapPlaces({
    city: hasPlaces ? openCity : '',
    centre: here,
    search,
    selected: stage.places.find(({ id }) => id === stage.selectedId),
    layout,
    label,
  });
  const { where, view } = list;
  /** The page asks for another city instead: there is nothing to follow, and no page of this one. */
  const isMissing = list.isUnknown && page === undefined && cities.isSuccess;
  // While a name is searched, the map shows what was found.
  const follows = hasPlaces && !search.q && !isMissing;
  const onRest = (next: View) => {
    measure();
    void navigate({
      to: '.',
      search: (old) => ({ ...old, at: formatView(next) }),
      // Where the page leads back to stays the same.
      state: true,
      replace: true,
    });
  };
  // The courses and the views belong to a city: the address goes along.
  const cityOfMap = search.at && isSettled ? where?.city : undefined;
  const { at } = search;
  useEffect(() => {
    if (page !== undefined || !openCity || !cityOfMap || cityOfMap === openCity) return;
    void navigate({
      to: '/city/$city',
      params: { city: cityOfMap },
      search: (old) => ({ ...old, at }),
      replace: true,
    });
  }, [navigate, page, openCity, cityOfMap, at]);

  const way = useMemo(() => {
    if (!cities.data) return null;
    if (page === 'routes') return here ? { here, cities: cities.data } : null;
    if (page !== undefined) return null;
    if (!at) return here ? { here, cities: cities.data } : null;
    return view && { here: { ...view, city: where?.city ?? '' }, cities: cities.data };
  }, [cities.data, page, here, at, view, where?.city]);
  const nextCity = (next: City) =>
    cityLink(next, { ...search, page: page === 'routes' ? page : undefined });

  // An address can name a region, such as that of a place of the trip. Only cities have courses.
  const isRegion = cities.data !== undefined && openCity !== '' && !here;
  const courseCity = (isRegion && lastCity()) || city || '';

  useEffect(tellWhereSavedIs, []);
  const trips = useTrips();
  const trip = useTrip();
  const { days, places: waiting, routes } = trip;
  const count = placeCount(trip);
  const isTripList = useIsTripList();

  // ── The trip on the map ──
  const [isTripOpen, setIsTripOpen] = useState(false);
  const isKept = hasKept(trips);
  // When something is kept again, the button comes back, and not the card.
  if (isTripOpen && !isKept) setIsTripOpen(false);
  const hasTripOnMap = isKept && openCity !== '' && !isMissing && page !== 'my-route';
  const tripOnMap = !hasTripOnMap ? 'nothing' : isTripOpen ? 'card' : 'button';

  // A trip that is over is on the map only when one looks at it.
  const showsTrip =
    isPlanned(trip) || tripOnMap === 'card' || page === 'my-route' || page === 'check';
  const others = useMemo(() => otherMarks(trips), [trips]);

  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [looked, setLooked] = useState<{ route: TravellerRoute; from: string } | null>(null);
  const canLook = page === 'my-route' || tripOnMap === 'card';
  const shownRoute =
    looked?.from === pathname && canLook && routes.includes(looked.route) ? looked.route : null;
  const preview = shownRoute?.stops ?? stage.preview;
  const lines = useMemo(
    () =>
      preview
        ? [{ places: preview, color: PREVIEW_COLOR }]
        : (stage.shared ?? (showsTrip ? days : NO_DAYS)).map((places, day) => ({
            places,
            color: dayColor(day),
          })),
    [preview, stage.shared, days, showsTrip],
  );
  const hidesUndated = !showsTrip || preview !== null || stage.shared !== null || page === 'cities';
  const undated = useMemo(() => (hidesUndated ? NO_PLACES : waiting), [hidesUndated, waiting]);

  const [day, setDay] = useState<PlacePin[] | null>(null);
  const showDay = useCallback(
    (places: PlacePin[]) => {
      panel.uncover();
      setDay([...places]);
    },
    [panel],
  );
  const showRoute = useCallback(
    (route: TravellerRoute | null) => {
      setLooked(route && { route, from: pathname });
      if (route) showDay(route.stops);
    },
    [pathname, showDay],
  );
  const mapStage = useMemo(
    () => ({ setStage, hovered, setHovered, showDay, shownRoute, showRoute }),
    [hovered, showDay, shownRoute, showRoute],
  );
  const inList = useMemo(() => new Set(stage.places.map(({ id }) => id)), [stage.places]);
  const linkOf = ({ id, city: ownCity, opens }: MapPlace) => {
    // Its page takes the place of the question.
    if (opens) return { ...cityLink(opens, { ...search, page: pageOfCity }), replace: true };
    const own = ownCity ?? openCity;
    // A place of the trip can be far from the list: its page then starts a new one around it.
    const kept = own === openCity ? { ...search, at: undefined } : {};
    return {
      to: '/city/$city/place/$placeId',
      params: { city: own, placeId: String(id) },
      search: inList.has(id) ? search : kept,
    } as const;
  };
  const isReading = page === 'check' || isText;

  return (
    <MapStageContext value={mapStage}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <Link className={styles.logo} to="/" aria-label={`${APP_NAME} 첫 화면`}>
            <img src="/logo.png" alt="" width="32" height="32" />
            <span>{APP_NAME}</span>
            <span className={styles.tagline}>- {TAGLINE}</span>
          </Link>
          {city && !isText && !isMissing && (
            <CityButton
              city={city}
              name={hasPlaces && openCity ? name : city}
              page={page}
              search={search}
              pageOfCity={pageOfCity}
            />
          )}
          {city && page !== 'cities' && !isText && !isMissing && (
            <nav className={styles.nav} aria-label="메뉴">
              <Link
                to="/city/$city"
                params={{ city }}
                search={search}
                activeOptions={{ exact: true }}
                aria-current={page === undefined || page === 'place' ? 'page' : undefined}
              >
                장소
              </Link>
              <Link
                to="/city/$city/routes"
                params={{ city: courseCity }}
                search={toRoutesSearch(search)}
              >
                여행 코스
              </Link>
              <Link
                className={styles.myRoute}
                to="/city/$city/my-route"
                params={{ city }}
                search={search}
                onClick={(event) => {
                  hideNews();
                  if (!isTripList) return;
                  // The trip is one step back from its list.
                  event.preventDefault();
                  router.history.back();
                }}
              >
                내 일정 {count > 0 && <b>{count}</b>}
              </Link>
            </nav>
          )}
          <button
            type="button"
            className={styles.scheme}
            onClick={toggle}
            aria-label={dark ? '낮 화면으로 바꾸기' : '밤 화면으로 바꾸기'}
          >
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
          {!isText && (
            <>
              <LoginEntry />
              <AccountEntry />
            </>
          )}
        </header>
        <div className={isReading ? `${styles.main} ${styles.reading}` : styles.main}>
          <main
            ref={attachPanel}
            className={styles.panel}
            data-height={height ?? undefined}
            tabIndex={-1}
          >
            <div className={styles.bar}>
              <p className={styles.strip} data-title={line.title} />
              <div className={styles.view} />
              <button
                type="button"
                className={styles.handle}
                aria-label={HANDLE_LABEL[height ?? 'middle']}
                onClick={panel.toggle}
              />
            </div>
            <div className={styles.page}>
              <PanelContext value={panel}>
                <MapListContext value={list}>
                  <Outlet />
                </MapListContext>
              </PanelContext>
            </div>
          </main>
          <div ref={attachMap} className={styles.map} inert={height === 'high'}>
            <CatchBoundary getResetKey={() => 'map'} errorComponent={MapUnavailable}>
              <Suspense fallback={<MapLoading />}>
                {showsMap ? (
                  <PanelContext value={panel}>
                    <MapView
                      stage={stage}
                      lines={lines}
                      undated={undated}
                      others={others}
                      trip={tripOnMap}
                      day={day}
                      hovered={hovered}
                      city={city}
                      start={here}
                      dark={dark}
                      way={way}
                      height={height}
                      onHover={setHovered}
                      onRest={follows ? onRest : null}
                      asked={asked}
                      onLabel={setLabel}
                      onGo={(next) => {
                        // The list stays open while another city comes into it. A page of its own does not.
                        if (page === 'routes') panel.stayAside();
                        void navigate(nextCity(next));
                      }}
                      hrefOfCity={(next) => router.buildLocation(nextCity(next)).href}
                      onOpen={(pin) => void navigate(linkOf(pin))}
                      hrefOf={(pin) => router.buildLocation(linkOf(pin)).href}
                    />
                  </PanelContext>
                ) : (
                  <MapLoading />
                )}
              </Suspense>
            </CatchBoundary>
            {hasTripOnMap && (
              <TripOnMap
                city={openCity}
                search={search}
                isOpen={isTripOpen}
                onToggle={() => {
                  hideNews();
                  setIsTripOpen(!isTripOpen);
                }}
                onGo={
                  // These two are not about a city.
                  page === 'check' || page === 'shared'
                    ? undefined
                    : (next) =>
                        void navigate({
                          to: page === 'routes' ? '/city/$city/routes' : '/city/$city',
                          params: { city: next },
                          search: { ...search, at: undefined, q: undefined },
                        })
                }
              />
            )}
          </div>
        </div>
        <ToastView />
        <SyncTalk isAway={page === 'account'} />
        <ChoiceView />
        <DatesView />
        <InstallView />
      </div>
    </MapStageContext>
  );
}

interface CityButtonProps {
  city: string;
  /** What the map shows: null for more than one city or region, empty while it is not known */
  name: string | null;
  page: Page | undefined;
  search: ListSearch;
  /** While one chooses: the page that a city opens */
  pageOfCity: ListSearch['page'];
}

/** Where one goes. It leads to the other cities, and from there back to this one. */
function CityButton({ city, name, page, search, pageOfCity }: CityButtonProps) {
  const router = useRouter();
  const navigate = useNavigate();
  if (page === 'cities') {
    const close = () => {
      if (router.history.canGoBack()) router.history.back();
      else {
        const to = pageOfCity ? (`/city/$city/${pageOfCity}` as const) : '/city/$city';
        void navigate({ to, params: { city }, search, replace: true });
      }
    };
    return (
      <button
        type="button"
        className={styles.city}
        aria-label={`${city}, 도시 고르기 닫기`}
        onClick={close}
      >
        <span>{city}</span>
        <Icon name="close" />
      </button>
    );
  }
  const { theme, view, season, with: companion, topic } = search;
  return (
    <Link
      className={styles.city}
      to="/cities"
      search={{
        theme,
        view,
        season,
        with: companion,
        topic,
        page: page === 'routes' ? page : undefined,
      }}
      aria-label={name ? `${name}, 도시 바꾸기` : CHOOSE}
    >
      <span>{name ?? CHOOSE}</span>
      <Icon name="down" />
    </Link>
  );
}

const CHOOSE = '도시 고르기';
const NO_PLACES: SavedPlace[] = [];
const NO_DAYS: Trip['days'] = [];
