import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { use, useEffect, useMemo } from 'react';
import { NO_PLACES, useMapList } from '../../components/area';
import { TargetTrip } from '../../components/TargetTrip';
import { useCity } from '../../components/destination';
import { useShowOnMap } from '../../components/mapStage';
import { PanelContext, usePanelPage } from '../../components/panel';
import { hidden, tabs } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import type { Bounds } from '../../lib/area';
import { isElsewhere } from '../../lib/area';
import { citiesQuery, searchQuery } from '../../lib/api/queries';
import type { ListSearch } from '../../lib/search';
import { writtenLine } from '../../lib/search';
import { VIEW_LABEL } from '../../lib/words';
import { CityPicker } from './CitiesPage';
import { FoundList } from './FoundList';
import { PickedList } from './PickedList';
import { isOfFew } from './few';
import { PlaceSearch } from './PlaceSearch';
import { SeasonPicker } from './SeasonPicker';
import { ThemePicker } from './ThemePicker';
import styles from './city.module.css';
import { summary } from './summary';

/** The area that the page has started at the top with. It outlives the page: one comes back to it. */
let startedAt: Bounds | null = null;

export function CityPage(): ReactNode {
  const city = useCity();
  const { isUnknown } = useMapList();
  // Without the list of the cities nobody knows: a search may still find something.
  const { q } = useSearch({ from: '__root__' });
  const { isSuccess } = useQuery(citiesQuery);
  return isUnknown && (isSuccess || !q) ? <CityPicker missing={city} /> : <PlacesPage />;
}

/** The places of the part of the map that can be seen. */
function PlacesPage(): ReactNode {
  const city = useCity();
  const search = useSearch({ from: '__root__' });
  const { theme: themes = [], view = 'top', season, q = '' } = search;
  const navigate = useNavigate();
  const panel = use(PanelContext);
  const { listed, frame, view: mapView, where, seasonal } = useMapList();

  const cities = useQuery(citiesQuery);
  // Between cities a name can be anywhere.
  const searched = where ? (where.city ?? undefined) : city;
  const found = useQuery(searchQuery(searched, q));

  const places = listed?.places ?? NO_PLACES;
  const reasons = useMemo(
    () =>
      new Map(
        places.flatMap((place) => {
          const text = writtenLine(place, search) ?? place.reason?.text;
          return text ? [[place.id, text] as const] : [];
        }),
      ),
    [places, search],
  );
  const dayTrips = useMemo(
    () => new Map(places.flatMap(({ id, dayTrip }) => (dayTrip ? [[id, dayTrip] as const] : []))),
    [places],
  );
  useShowOnMap({
    places: q ? (found.data ?? NO_PLACES) : places,
    frame: q ? `search|${q}` : frame,
    view: q ? null : mapView,
  });
  const title = where ? where.name : city;
  usePageTitle(title ?? '장소 이름으로 찾기');

  const line = q
    ? found.data && `'${q}' 검색 결과 ${found.data.length}곳`
    : listed && summary(listed, isOfFew(listed, where, cities.data));
  usePanelPage('places', { title: line || '장소', restores: true });

  // After a small move the list changes little, and stays where it was scrolled to.
  const bounds = listed?.bounds;
  useEffect(() => {
    if (!bounds || (startedAt && !isElsewhere(startedAt, bounds))) return;
    if (startedAt) panel.toTop();
    startedAt = bounds;
  }, [panel, bounds]);

  const show = (next: ListSearch, replace = false) =>
    void navigate({ to: '/city/$city', params: { city }, search: next, replace });

  const openViews =
    cities.data
      ?.find((one) => one.city === city)
      ?.views.filter((status) => status.open || status.view === view) ?? [];

  return (
    <>
      <div className={styles.head}>
        {/* The name is seen in the header. Whoever only hears the page is told here again. */}
        <h1 className={styles.summary} tabIndex={-1}>
          {title && <span className={hidden}>{title} </span>}
          <span aria-live="polite">{line || '\u00a0'}</span>
        </h1>
        <TargetTrip />
        <ThemePicker
          chosen={themes}
          onChange={(theme) => {
            show({ ...search, theme, q: undefined });
          }}
        />
        <PlaceSearch
          value={q}
          scope={[view, themes.join()].join('|')}
          onSearch={(name) => {
            show({ ...search, q: name }, true);
          }}
        />
      </div>
      {openViews.length > 1 && (
        <div className={tabs} role="group" aria-label="추천 기준">
          {openViews.map((status) => (
            <button
              key={status.view}
              type="button"
              aria-pressed={status.view === view}
              onClick={() => {
                show({ ...search, view: status.view, q: undefined });
              }}
            >
              {VIEW_LABEL[status.view]}
            </button>
          ))}
        </div>
      )}
      {!q && view === 'top' && (
        <SeasonPicker
          seasonal={seasonal}
          chosen={season}
          onChange={(next) => {
            show({ ...search, season: next });
          }}
        />
      )}
      {q ? (
        <FoundList
          city={searched}
          fallback={city}
          name={q}
          search={search}
          reasons={reasons}
          dayTrips={dayTrips}
        />
      ) : (
        <PickedList city={city} search={search} onChange={show} />
      )}
    </>
  );
}
