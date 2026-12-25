import { Link, Outlet, useNavigate, useParams, useRouter, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { EMPTY_STAGE, MapStageContext } from '../components/mapStage';
import { PanelContext, createPanel } from '../components/panel';
import { useColorScheme } from '../lib/colorScheme';
import { DEFAULT_CITY } from '../lib/search';
import styles from './AppShell.module.css';

// The map library is large: the list must not wait for it.
const MapView = lazy(() => import('../features/map/MapView'));

export function AppShell(): ReactNode {
  const { city = DEFAULT_CITY } = useParams({ strict: false });
  const search = useSearch({ from: '__root__' });
  const navigate = useNavigate();
  const router = useRouter();
  const { dark, toggle } = useColorScheme();
  const [stage, setStage] = useState(EMPTY_STAGE);
  const [hovered, setHovered] = useState<number | null>(null);
  const [panel] = useState(createPanel);
  // Must stay the same: a new one is detached for a moment while a page opens.
  const attachPanel = useCallback(
    (element: HTMLElement | null) => {
      panel.attach(element);
    },
    [panel],
  );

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
          <Link className={styles.logo} to="/">
            <img src="/logo.png" alt="" width="32" height="32" />
            <span>Aurora</span>
          </Link>
          <nav className={styles.nav} aria-label="메뉴">
            <Link to="/city/$city" params={{ city }} search={search} aria-current="page">
              장소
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
        </header>
        <div className={styles.main}>
          <main ref={attachPanel} className={styles.panel} tabIndex={-1}>
            <PanelContext value={panel}>
              <Outlet />
            </PanelContext>
          </main>
          <div className={styles.map}>
            <Suspense>
              <MapView
                stage={stage}
                hovered={hovered}
                dark={dark}
                onHover={setHovered}
                onOpen={(id) => void navigate(place(id))}
                hrefOf={(id) => router.buildLocation(place(id)).href}
              />
            </Suspense>
          </div>
        </div>
      </div>
    </MapStageContext>
  );
}
