import { useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { PlaceRow } from '../../components/PlaceRow';
import { RouteStory } from '../../components/RouteStory';
import { useCity, useCityView } from '../../components/destination';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { usePageTitle } from '../../components/usePageTitle';
import { useTrips } from '../../lib/trip/store';
import { placeMeta } from '../../lib/words';
import styles from './saved.module.css';

/** All cities, the open one first. The map shows the open one. */
export function SavedPage(): ReactNode {
  const city = useCity();
  const search = useSearch({ from: '__root__' });
  const { places, routes } = useTrips();
  const [shownId, setShownId] = useState<{ id: number; moved: number }>();
  const shown = routes.find((route) => route.articleId === shownId?.id);

  const here = useMemo(() => places.filter((place) => place.city === city), [places, city]);
  const cityView = useCityView(city);
  useShowOnMap({
    view: here.length === 0 && !shown ? cityView : null,
    places: here,
    preview: shown?.stops,
    frame: `saved|${city}|${(shown && shownId?.moved) ?? ''}`,
  });
  usePageTitle('저장한 장소와 코스');
  usePanelPage(`saved|${city}`, { title: '저장한 장소와 코스', restores: true });

  const cities = [...new Set([city, ...places.map((p) => p.city), ...routes.map((r) => r.city)])]
    .map((name) => ({
      name,
      places: places.filter((place) => place.city === name),
      routes: routes.filter((route) => route.city === name),
    }))
    .filter((group) => group.places.length + group.routes.length > 0);
  const needsNames = cities.length > 1 || (cities[0] && cities[0].name !== city);

  return (
    <>
      <div className={styles.head}>
        <h1 tabIndex={-1}>저장한 장소와 코스</h1>
        <p>
          {cities.length > 0
            ? `장소 ${places.length}곳, 여행 코스 ${routes.length}개`
            : '장소나 여행 코스를 저장하면 여기에 모여요.'}
        </p>
      </div>
      {cities.map((group) => (
        <section key={group.name}>
          {needsNames && <h2 className={styles.city}>{group.name}</h2>}
          <ul>
            {group.places.map((place) => (
              <PlaceRow
                key={place.id}
                place={place}
                city={group.name}
                search={group.name === city ? search : {}}
                reason={place.reason ?? undefined}
                meta={placeMeta(place.category, place.authorCount)}
              />
            ))}
          </ul>
          {group.routes.map((route) => (
            <RouteStory
              key={route.articleId}
              route={route}
              shown={route === shown}
              onShow={(moves) => {
                // The map is in another city: only a press may bring it there.
                if (!moves && group.name !== city) return;
                setShownId((old) => ({
                  id: route.articleId,
                  moved: moves ? route.articleId : (old?.moved ?? 0),
                }));
              }}
            />
          ))}
        </section>
      ))}
    </>
  );
}
