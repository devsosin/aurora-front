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
import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { PREVIEW_COLOR, dayColor } from '../components/dayColor';
import { MapLoading } from '../components/MapMessage';
import { EMPTY_STAGE, MapStageContext } from '../components/mapStage';
import { PanelContext, createPanel } from '../components/panel';
import { ToastView } from '../components/ToastView';
import { RouteCard } from '../features/route/RouteCard';
import { APP_NAME, TAGLINE } from '../components/usePageTitle';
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
  const [isMapCovered, setMapCovered] = useState(false);
  const [panel] = useState(() => createPanel(setMapCovered));
  // Must stay the same: a new one is detached for a moment while a page opens.
  const attachPanel = useCallback((element: HTMLElement) => panel.attach(element), [panel]);

  const { days } = useTrip(city);
  const lines = useMemo(
    () =>
      stage.preview
        ? [{ places: stage.preview, color: PREVIEW_COLOR }]
        : (stage.shared ?? days).map((places, day) => ({ places, color: dayColor(day) })),
    [stage.preview, stage.shared, days],
  );
  const placeCount = days.flat().length;

  const mapStage = useMemo(() => ({ setStage, hovered, setHovered }), [hovered]);
  const place = (id: number) =>
    ({
      to: '/city/$city/place/$placeId',
      params: { city, placeId: String(id) },
      search,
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
          <main ref={attachPanel} className={styles.panel} tabIndex={-1}>
            <div className={styles.gap} />
            <div className={styles.sheet} data-full={isMapCovered || undefined}>
              <div className={styles.bar}>
                <button
                  type="button"
                  className={styles.handle}
                  aria-label={isMapCovered ? '지도 다시 보기' : '지도 가리고 넓게 보기'}
                  onClick={panel.toggle}
                />
              </div>
              <div className={styles.page}>
                <PanelContext value={panel}>
                  <Outlet />
                </PanelContext>
              </div>
            </div>
          </main>
          <div className={styles.map} inert={isMapCovered}>
            <CatchBoundary getResetKey={() => 'map'} errorComponent={MapUnavailable}>
              <Suspense fallback={<MapLoading />}>
                {showsMap ? (
                  <MapView
                    stage={stage}
                    lines={lines}
                    hovered={hovered}
                    dark={dark}
                    onHover={setHovered}
                    onOpen={(id) => void navigate(place(id))}
                    hrefOf={(id) => router.buildLocation(place(id)).href}
                  />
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
      </div>
    </MapStageContext>
  );
}
