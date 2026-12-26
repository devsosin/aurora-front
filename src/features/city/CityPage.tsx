import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMemo, useRef } from 'react';
import { Icon } from '../../components/Icon';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { Notice, sourceLink, tabs } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { isNotFound } from '../../lib/api/client';
import { citiesQuery, picksQuery, searchQuery } from '../../lib/api/queries';
import type { PickedPlace } from '../../lib/api/types';
import type { ListSearch } from '../../lib/search';
import { DEFAULT_CITY, writtenLine } from '../../lib/search';
import { placesInSeason } from '../../lib/seasons';
import { VIEW_LABEL } from '../../lib/words';
import { FoundList } from './FoundList';
import { PickedList } from './PickedList';
import { PlaceSearch } from './PlaceSearch';
import { SeasonPicker } from './SeasonPicker';
import { ThemePicker } from './ThemePicker';
import styles from './city.module.css';
import { summary } from './summary';

export function CityPage(): ReactNode {
  const { city } = useParams({ from: '/city/$city' });
  const search = useSearch({ from: '__root__' });
  const { theme: themes = [], view = 'top', season, q = '' } = search;
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);

  const cities = useQuery(citiesQuery);
  const picks = useInfiniteQuery(picksQuery(city, view, themes));
  // The same request. While another list loads, the themes stay as they were instead of blinking.
  const known = useInfiniteQuery({
    ...picksQuery(city, view, themes),
    placeholderData: keepPreviousData,
  });
  const found = useQuery(searchQuery(city, q));

  const picked = useMemo(
    () => picks.data?.pages.flatMap((page) => page.places) ?? [],
    [picks.data],
  );
  const reasons = new Map(
    picked.flatMap((p) => {
      const text = writtenLine(p, search) ?? p.reason?.text;
      return text ? [[p.id, text] as const] : [];
    }),
  );
  const inSeason = q ? NONE : placesInSeason(picks.data?.pages[0]?.seasonal, season);
  // The places of the season first: on the map they win where pins are crowded.
  const listed = useMemo(() => {
    const all: PickedPlace[] = [...inSeason, ...picked];
    return [...new Map(all.map((place) => [place.id, place])).values()];
  }, [inSeason, picked]);
  useShowOnMap({
    places: q ? (found.data ?? NONE) : listed,
    lead: inSeason.length,
    frame: [city, view, themes.join(), season, q].join('|'),
  });
  const isStart = city === DEFAULT_CITY && !q && view === 'top' && themes.length === 0;
  usePageTitle(isStart ? undefined : city);
  usePanelPage(`city|${city}`, true);

  const show = (next: ListSearch, replace = false) =>
    void navigate({ to: '/city/$city', params: { city }, search: next, replace });

  if (isNotFound(picks.error)) {
    return (
      <Notice
        alert
        title={`${city} 후기는 아직 없어요`}
        actions={
          <Link className={sourceLink} to="/cities">
            다른 도시 고르기
          </Link>
        }
      />
    );
  }

  const first = picks.data?.pages[0];
  const knownFirst = known.data?.pages[0];
  const openViews = cities.data?.find((c) => c.city === city)?.views.filter((v) => v.open) ?? [];
  const line = q
    ? found.data && `'${q}' 검색 결과 ${found.data.length}곳`
    : first?.view.open && summary(first, themes);

  return (
    <>
      <div className={styles.head}>
        <h1 ref={heading} tabIndex={-1}>
          <Link
            className={styles.city}
            to="/cities"
            search={{ theme: search.theme, view: search.view }}
            aria-label={`${city}, 도시 바꾸기`}
          >
            {city}
            <Icon name="down" />
          </Link>
        </h1>
        <p className={styles.summary} aria-live="polite">
          {line || '\u00a0'}
        </p>
        <ThemePicker
          chosen={themes}
          counts={knownFirst?.themes}
          onChange={(theme) => {
            show({ theme, view, season });
          }}
        />
        <PlaceSearch
          // Choosing a theme or a view ends the search.
          key={q ? 'searching' : `${city}|${view}|${themes.join()}`}
          value={q}
          onSearch={(name) => {
            show({ theme: themes, view, season, q: name }, true);
          }}
        />
      </div>
      {openViews.length > 0 && (
        <div className={tabs} role="group" aria-label="추천 기준">
          {openViews.map((status) => (
            <button
              key={status.view}
              type="button"
              aria-pressed={status.view === view}
              onClick={() => {
                show({ theme: themes, view: status.view, season });
              }}
            >
              {VIEW_LABEL[status.view]}
            </button>
          ))}
        </div>
      )}
      {!q && view === 'top' && (
        <SeasonPicker
          seasonal={knownFirst?.city === city ? knownFirst.seasonal : undefined}
          chosen={season}
          themes={themes}
          onChange={(next) => {
            show({ theme: themes, view, season: next });
          }}
          onGone={() => heading.current?.focus()}
        />
      )}
      {q ? (
        <FoundList city={city} name={q} search={search} reasons={reasons} />
      ) : (
        <PickedList city={city} view={view} themes={themes} season={season} onChange={show} />
      )}
    </>
  );
}

const NONE: never[] = [];
