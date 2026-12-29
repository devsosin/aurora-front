import { useQuery } from '@tanstack/react-query';
import { use } from 'react';
import { MapStageContext } from '../../components/mapStage';
import { chooseRouteDay, routeTitle } from '../../components/routeActions';
import { citiesQuery } from '../../lib/api/queries';
import { hasPlace } from '../../lib/trip/days';
import { useTrip, useTrips } from '../../lib/trip/store';
import type { TravellerRoute } from '../../lib/trip/types';
import { WITH, durationLabel } from '../../lib/words';
import styles from './route.module.css';

/** The courses of other travellers that wait for their days */
export function KeptRoutes() {
  const { routes } = useTrips();
  const cities = useQuery(citiesQuery);
  const { shownRoute, showRoute } = use(MapStageContext);
  if (routes.length === 0) return null;
  return (
    <section className={styles.courses}>
      <h3 className={styles.zoneHead}>
        담아 둔 여행 코스 <b>{routes.length}</b>
      </h3>
      <ul>
        {routes.map((route) => {
          const isShown = shownRoute?.articleId === route.articleId;
          return (
            <li key={route.articleId}>
              <button
                type="button"
                aria-label={`${routeTitle(route)}, 지도에서 보기`}
                aria-pressed={isShown}
                onClick={() => {
                  showRoute(isShown ? null : route);
                }}
              >
                <b>{routeTitle(route)}</b>
                <About route={route} />
              </button>
              <button
                type="button"
                className={styles.when}
                aria-label={`${routeTitle(route)}, 날짜 정하기`}
                aria-haspopup="dialog"
                onClick={(event) => {
                  chooseRouteDay(route, cities.data ?? [], undefined, event.currentTarget);
                }}
              >
                날짜 정하기
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function About({ route }: { route: TravellerRoute }) {
  const { days } = useTrip();
  const { city, companions, duration, stops } = route;
  const had = stops.filter(({ id }) => hasPlace(days, id)).length;
  const facts = [
    city,
    ...companions.map((companion) => WITH[companion]),
    duration && durationLabel(duration),
    `${stops.length}곳`,
  ];
  return (
    <small>
      {facts.filter(Boolean).join(', ')}
      {had > 0 &&
        (had === stops.length ? '. 모두 날짜를 정했어요' : `. ${had}곳은 날짜를 정했어요`)}
    </small>
  );
}
