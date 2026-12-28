import type { CityRoute } from '../../lib/api/types';
import { addPlace, toPin } from '../../lib/trip/days';
import type { TravellerRoute } from '../../lib/trip/types';

/**
 * The places of a post that are on the map, each at its first visit, in the order of the post.
 * null when that leaves no route.
 */
export function toTravellerRoute(city: string, route: CityRoute): TravellerRoute | null {
  const stops = route.stops
    .flatMap(({ place }) => (place ? toPin(place) : []))
    .reduce<TravellerRoute['stops'][]>(addPlace, [])
    .flat();
  if (stops.length < 2) return null;
  const { articleId, sourceUrl, companions, duration } = route;
  // The API has the text "null" for some of the unknown ones.
  return {
    articleId,
    city,
    sourceUrl,
    companions,
    duration: duration === 'null' ? null : duration,
    stops,
  };
}
