import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { citiesQuery } from '../lib/api/queries';
import type { Companion } from '../lib/api/types';
import { hasPlace } from '../lib/trip/days';
import { datedCount } from '../lib/trip/kept';
import { currentTrip, useTrips } from '../lib/trip/store';
import type { TravellerRoute } from '../lib/trip/types';
import { TAKE_TRIP, WITH, durationLabel } from '../lib/words';
import styles from './RouteStory.module.css';
import { Icon } from './Icon';
import { photoOf } from './photos';
import { chooseRouteDay, keepRoute, routeTitle, startFrom } from './routeActions';
import { hasRouteCard } from './screen';
import { ButtonLink, primaryButton, secondaryButton } from './ui';

const PHOTOS = 5;

interface RouteStoryProps {
  route: TravellerRoute;
  /** With whom the user looks for routes */
  wanted?: Companion;
  shown: boolean;
  /** `moves`: the map goes there. It stays when the pointer only passes. */
  onShow: (moves: boolean) => void;
}

/** The order of places in one blog post: a look at it on the map, and a start for one's own. */
export function RouteStory({ route, wanted, shown, onShow }: RouteStoryProps) {
  const navigate = useNavigate();
  const cities = useQuery(citiesQuery);
  const data = useTrips();
  const trip = currentTrip(data);
  const { days, routes } = trip;
  const { city, stops, companions, duration } = route;
  const title = routeTitle(route);
  /** Without a place on a day the course can be the trip at once. */
  const isEmpty = datedCount(trip) === 0;
  const isKept =
    !isEmpty &&
    (routes.some((kept) => kept.articleId === route.articleId) ||
      stops.every((stop) => hasPlace(days, stop.id)));
  const photos = stops.flatMap((stop) => photoOf(stop.id) ?? []).slice(0, PHOTOS);
  const facts = [...companions.map((c) => WITH[c]), duration && durationLabel(duration)];

  return (
    <article
      className={shown ? `${styles.story} ${styles.shown}` : styles.story}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') onShow(false);
      }}
    >
      <h2>
        <button
          type="button"
          aria-label={`${title}, 지도에서 보기`}
          aria-pressed={shown}
          onClick={() => {
            onShow(true);
          }}
        >
          {title}
        </button>
      </h2>
      <p className={styles.facts}>{[...facts, `${stops.length}곳`].filter(Boolean).join(', ')}</p>
      {photos.length > 0 && (
        <div className={styles.film}>
          {photos.map((photo) => (
            <img
              key={photo.url}
              // One photo alone is as wide as the panel.
              src={photos.length > 1 ? photo.small : photo.url}
              alt=""
              loading="lazy"
            />
          ))}
        </div>
      )}
      <p className={styles.stops}>{stops.map((stop) => stop.name).join(', ')}</p>
      <div className={styles.actions}>
        <button
          type="button"
          className={isKept ? `${secondaryButton} ${styles.kept}` : primaryButton}
          aria-label={isKept ? `${title}, 담았어요. 날짜 정하기` : undefined}
          aria-haspopup={isKept ? 'dialog' : undefined}
          onClick={(event) => {
            const centres = cities.data ?? [];
            if (isKept) chooseRouteDay(route, centres, wanted, event.currentTarget);
            else if (!isEmpty) keepRoute(route, centres, wanted, event.currentTarget);
            else {
              startFrom(route, centres, wanted);
              void navigate({
                to: hasRouteCard() ? '/city/$city' : '/city/$city/my-route',
                params: { city },
              });
            }
          }}
        >
          {isKept ? (
            <>
              <Icon name="check" />
              담았어요
              <Icon name="down" />
            </>
          ) : isEmpty ? (
            TAKE_TRIP
          ) : (
            '내 일정에 담기'
          )}
        </button>
        <ButtonLink href={route.sourceUrl}>블로그 후기 보기</ButtonLink>
      </div>
    </article>
  );
}
