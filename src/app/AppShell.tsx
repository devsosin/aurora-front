import {
  CatchBoundary,
  Link,
  Outlet,
  useNavigate,
  useRouter,
  useRouterState,
  useSearch,
} from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { PREVIEW_COLOR, dayColor } from '../components/dayColor';
import { cityLink, lastCity, rememberCity, useCity } from '../components/destination';
import { MapLoading } from '../components/MapMessage';
import type { MapPlace } from '../components/mapStage';
import { EMPTY_STAGE, MapStageContext } from '../components/mapStage';
import type { PanelLine } from '../components/panel';
import { PanelContext, createPanel } from '../components/panel';
import type { PanelHeight } from '../components/panelStops';
import { ChoiceView } from '../components/ChoiceView';
import { ToastView } from '../components/ToastView';
import { hideToast, showToast } from '../components/toast';
import { RouteCard } from '../features/route/RouteCard';
import { APP_NAME, TAGLINE } from '../components/usePageTitle';
import { citiesQuery, picksQuery } from '../lib/api/queries';
import type { City, PlacePin } from '../lib/api/types';
import { useColorScheme } from '../lib/colorScheme';
import type { ListSearch } from '../lib/search';
import { toRoutesSearch } from '../lib/search';
import { useTrip } from '../lib/trip/store';
import { MapUnavailable } from './MapUnavailable';
import { useAfterList } from './useAfterList';
import styles from './AppShell.module.css';

const MapView = lazy(() => import('../features/map/MapView'));

type Page = 'cities' | 'place' | 'routes' | 'saved' | 'my-route' | 'shared' | 'check';

/** Pages that are not about the places of the city, by route */
const PAGES: Record<string, Page | undefined> = {
  '/': 'cities',
  '/cities': 'cities',
  '/city/$city/place/$placeId': 'place',
  '/city/$city/routes': 'routes',
  '/city/$city/saved': 'saved',
  '/city/$city/my-route': 'my-route',
  '/city/$city/shared': 'shared',
  '/city/$city/check': 'check',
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
    if (here) rememberCity(here.city);
  }, [here]);

  // To the next city on the map: the same page there. A name that is searched holds the city.
  const client = useQueryClient();
  const followsMap = page === undefined && !search.q;
  const way = useMemo(
    () =>
      here && cities.data && (page === undefined || page === 'routes')
        ? { here, cities: cities.data, followsMap }
        : null,
    [here, cities.data, page, followsMap],
  );
  const nextCity = (next: City) =>
    cityLink(next, { ...search, page: page === 'routes' ? page : undefined });
  // What it says is no longer so in another city.
  const arrival = useRef<{ city: string; id: number }>(null);
  useEffect(
    () => () => {
      if (arrival.current?.city === openCity) hideToast(arrival.current.id);
    },
    [openCity],
  );
  const goOn = (next: City, byMap: boolean) => {
    panel.stayAside();
    void navigate(nextCity(next));
    if (!byMap || !here) return;
    const before = cityLink(here, search);
    const id = showToast(`이제 ${next.city} 장소를 보여 드려요`, () => {
      panel.stayAside();
      void navigate(before);
    });
    arrival.current = { city: next.city, id };
  };
  const prepare = (next: City) => {
    const { view = 'top', theme = [] } = nextCity(next).search;
    // Without an answer the page of the city says so, and offers to try again.
    return client.infiniteQuery(picksQuery(next.city, view, theme)).then(noop, noop);
  };

  const { days } = useTrip();
  const lines = useMemo(
    () =>
      stage.preview
        ? [{ places: stage.preview, color: PREVIEW_COLOR }]
        : (stage.shared ?? days).map((places, day) => ({ places, color: dayColor(day) })),
    [stage.preview, stage.shared, days],
  );
  const placeCount = days.flat().length;

  const [day, setDay] = useState<PlacePin[] | null>(null);
  const showDay = useCallback(
    (places: PlacePin[]) => {
      panel.uncover();
      setDay([...places]);
    },
    [panel],
  );
  const mapStage = useMemo(() => ({ setStage, hovered, setHovered, showDay }), [hovered, showDay]);
  const linkOf = ({ id, city: own = openCity, opens }: MapPlace) => {
    // Its page takes the place of the question.
    if (opens) return { ...cityLink(opens, { ...search, page: pageOfCity }), replace: true };
    return {
      to: '/city/$city/place/$placeId',
      params: { city: own, placeId: String(id) },
      search: own === openCity ? search : {},
    } as const;
  };

  return (
    <MapStageContext value={mapStage}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <Link className={styles.logo} to="/" aria-label={`${APP_NAME} 첫 화면`}>
            <img src="/logo.png" alt="" width="32" height="32" />
            <span>{APP_NAME}</span>
            <span className={styles.tagline}>- {TAGLINE}</span>
          </Link>
          {city && <CityButton city={city} page={page} search={search} pageOfCity={pageOfCity} />}
          {city && page !== 'cities' && (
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
              <Link to="/city/$city/routes" params={{ city }} search={toRoutesSearch(search)}>
                여행 코스
              </Link>
              <Link
                className={styles.saved}
                to="/city/$city/saved"
                params={{ city }}
                search={search}
              >
                저장
              </Link>
              <Link
                className={styles.myRoute}
                to="/city/$city/my-route"
                params={{ city }}
                search={search}
              >
                내 일정 {placeCount}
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
        </header>
        <div className={page === 'check' ? `${styles.main} ${styles.reading}` : styles.main}>
          <main
            ref={attachPanel}
            className={styles.panel}
            data-height={height ?? undefined}
            tabIndex={-1}
          >
            <div className={styles.bar}>
              <p className={styles.strip} data-title={line.title} data-note={line.note} />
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
                <Outlet />
              </PanelContext>
            </div>
          </main>
          <div className={styles.map} inert={height === 'high'}>
            <CatchBoundary getResetKey={() => 'map'} errorComponent={MapUnavailable}>
              <Suspense fallback={<MapLoading />}>
                {showsMap ? (
                  <PanelContext value={panel}>
                    <MapView
                      stage={stage}
                      lines={lines}
                      day={day}
                      hovered={hovered}
                      city={city}
                      dark={dark}
                      way={way}
                      height={height}
                      onHover={setHovered}
                      onGo={goOn}
                      hrefOfCity={(next) => router.buildLocation(nextCity(next)).href}
                      prepare={prepare}
                      onOpen={(pin) => void navigate(linkOf(pin))}
                      hrefOf={(pin) => router.buildLocation(linkOf(pin)).href}
                    />
                  </PanelContext>
                ) : (
                  <MapLoading />
                )}
              </Suspense>
            </CatchBoundary>
            {openCity && page !== 'my-route' && page !== 'shared' && (
              <aside className={styles.card} aria-label="내 일정">
                <RouteCard city={openCity} search={search} onRoutes={page === 'routes'} />
              </aside>
            )}
          </div>
        </div>
        <ToastView />
        <ChoiceView />
      </div>
    </MapStageContext>
  );
}

interface CityButtonProps {
  city: string;
  page: Page | undefined;
  search: ListSearch;
  /** While one chooses: the page that a city opens */
  pageOfCity: ListSearch['page'];
}

/** Where one goes. It leads to the other cities, and from there back to this one. */
function CityButton({ city, page, search, pageOfCity }: CityButtonProps) {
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
  const { theme, view, with: companion, topic } = search;
  return (
    <Link
      className={styles.city}
      to="/cities"
      search={{
        theme,
        view,
        with: companion,
        topic,
        page: page === 'routes' || page === 'saved' ? page : undefined,
      }}
      aria-label={`${city}, 도시 바꾸기`}
    >
      <span>{city}</span>
      <Icon name="down" />
    </Link>
  );
}

const noop = () => undefined;
