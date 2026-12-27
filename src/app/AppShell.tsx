import {
  CatchBoundary,
  Link,
  Outlet,
  useNavigate,
  useParams,
  useRouter,
  useRouterState,
  useSearch,
} from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { PREVIEW_COLOR, dayColor } from '../components/dayColor';
import { MapLoading } from '../components/MapMessage';
import type { MapPlace } from '../components/mapStage';
import { EMPTY_STAGE, MapStageContext } from '../components/mapStage';
import type { PanelLine } from '../components/panel';
import { PanelContext, createPanel } from '../components/panel';
import type { PanelHeight } from '../components/panelStops';
import { ChoiceView } from '../components/ChoiceView';
import { ToastView } from '../components/ToastView';
import { RouteCard } from '../features/route/RouteCard';
import { APP_NAME, TAGLINE } from '../components/usePageTitle';
import type { PlacePin } from '../lib/api/types';
import { useColorScheme } from '../lib/colorScheme';
import { DEFAULT_CITY, toRoutesSearch } from '../lib/search';
import { useTrip } from '../lib/trip/store';
import { MapUnavailable } from './MapUnavailable';
import { useAfterList } from './useAfterList';
import styles from './AppShell.module.css';

const MapView = lazy(() => import('../features/map/MapView'));

/** Pages that are not about the places of the city, by route */
const PAGES: Record<string, 'routes' | 'saved' | 'my-route' | 'shared' | 'check' | undefined> = {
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
  const { city: openCity } = useParams({ strict: false });
  const city = openCity ?? DEFAULT_CITY;
  const page = useRouterState({ select: (state) => PAGES[state.matches.at(-1)?.routeId ?? ''] });
  const search = useSearch({ from: '__root__' });
  const navigate = useNavigate();
  const router = useRouter();
  const { dark, toggle } = useColorScheme();
  const showsMap = useAfterList();
  const [stage, setStage] = useState(EMPTY_STAGE);
  const [hovered, setHovered] = useState<number | null>(null);
  /** Where the panel rests on a phone, null where it is no sheet over the map */
  const [height, setHeight] = useState<PanelHeight | null>(null);
  const [line, setLine] = useState<PanelLine>({ title: city });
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
  const place = ({ id, city: own = city }: MapPlace) =>
    ({
      to: '/city/$city/place/$placeId',
      params: { city: own, placeId: String(id) },
      search: own === city ? search : {},
    }) as const;

  return (
    <MapStageContext value={mapStage}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <Link className={styles.logo} to="/" aria-label={`${APP_NAME} 첫 화면`}>
            <img src="/logo.png" alt="" width="32" height="32" />
            <span>{APP_NAME}</span>
            <span className={styles.tagline}>- {TAGLINE}</span>
          </Link>
          <nav className={styles.nav} aria-label="메뉴">
            <Link
              to="/city/$city"
              params={{ city }}
              search={search}
              activeOptions={{ exact: true }}
              aria-current={page === undefined ? 'page' : undefined}
            >
              장소
            </Link>
            <Link to="/city/$city/routes" params={{ city }} search={toRoutesSearch(search)}>
              여행 코스
            </Link>
            <Link to="/city/$city/saved" params={{ city }} search={search}>
              저장
            </Link>
          </nav>
          <button
            type="button"
            className={styles.scheme}
            onClick={toggle}
            aria-label={dark ? '낮 화면으로 바꾸기' : '밤 화면으로 바꾸기'}
          >
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
          <Link
            className={styles.myRoute}
            to="/city/$city/my-route"
            params={{ city }}
            search={search}
          >
            내 일정 {placeCount}
          </Link>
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
                      dark={dark}
                      onHover={setHovered}
                      onOpen={(pin) => void navigate(place(pin))}
                      hrefOf={(pin) => router.buildLocation(place(pin)).href}
                    />
                  </PanelContext>
                ) : (
                  <MapLoading />
                )}
              </Suspense>
            </CatchBoundary>
            {openCity && page !== 'my-route' && page !== 'shared' && (
              <aside className={styles.card} aria-label="내 일정">
                <RouteCard city={city} search={search} onRoutes={page === 'routes'} />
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
