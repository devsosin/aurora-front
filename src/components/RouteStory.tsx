import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { citiesQuery } from '../lib/api/queries';
import type { Companion } from '../lib/api/types';
import { useTrips } from '../lib/trip/store';
import type { TravellerRoute } from '../lib/trip/types';
import { WITH, durationLabel } from '../lib/words';
import styles from './RouteStory.module.css';
import { photoOf } from './photos';
import { startFrom, toggleSavedRoute } from './routeActions';
import { SaveButton } from './routeButtons';
import { hasRouteCard } from './screen';
import { ButtonLink, Button } from './ui';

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
  const isSaved = useTrips().routes.some((saved) => saved.articleId === route.articleId);
  const { city, stops, companions, duration } = route;
  const title = `${stops[0]?.name ?? ''}에서 ${stops.at(-1)?.name ?? ''}까지`;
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
        <Button
          primary
          onClick={() => {
            startFrom(route, cities.data ?? [], wanted, () => {
              void navigate({
                to: hasRouteCard() ? '/city/$city' : '/city/$city/my-route',
                params: { city },
              });
            });
          }}
        >
          내 일정으로 가져오기
        </Button>
        <ButtonLink href={route.sourceUrl}>블로그 후기 보기</ButtonLink>
        <SaveButton
          name={title}
          saved={isSaved}
          onToggle={() => {
            toggleSavedRoute(route);
          }}
        />
      </div>
    </article>
  );
}
