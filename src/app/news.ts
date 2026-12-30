import { showNews } from '../components/toast';
import { tripName } from '../lib/trip/cities';
import type { Moved } from '../lib/trip/version2';
import { takeMoved } from '../lib/trip/storage';
import { getTrips } from '../lib/trip/store';

const KEY = 'aurora-knows-kept';
const KEY_OWN = 'aurora-knows-own';
/** More names than this would make the message too long. */
const NAMED = 3;

/** True the first time only. Not when it cannot be kept: it would be said each time. */
function isFirst(key: string) {
  try {
    if (localStorage.getItem(key) !== null) return false;
    localStorage.setItem(key, '1');
    return true;
  } catch {
    return false;
  }
}

/**
 * One message at most: where the places without a day went when they became those of one trip each, or
 * else what every trip had before. What was saved before "저장" became a part of the trip is there now: said once, to whoever has
 * something saved when this version opens for the first time.
 */
export function tellWhereSavedIs() {
  const moved = takeMoved();
  const isNew = isFirst(KEY);
  if (moved && isFirst(KEY_OWN)) {
    showNews(whereText(moved));
    return;
  }
  const { trips } = getTrips();
  if (!isNew || trips.every(({ places, routes }) => places.length + routes.length === 0)) return;
  showNews("저장한 장소와 코스는 이제 '내 일정'에 있어요.");
}

function whereText({ hasPlaces, hasRoutes, tripIds }: Moved) {
  const { trips } = getTrips();
  const what = !hasRoutes
    ? "'날짜 미정'인 곳을"
    : hasPlaces
      ? "'날짜 미정'인 곳과 담아 둔 여행 코스를"
      : '담아 둔 여행 코스를';
  const names = trips
    .filter(({ id }) => tripIds.includes(id))
    .map((trip) => `'${tripName(trip, trips)}'`);
  const others = names.length - NAMED;
  const where = `${names.slice(0, NAMED).join(', ')}${others > 0 ? ` 외 ${others}개` : ''}`;
  return `${what} ${where} 일정에 ${names.length > 1 ? '나눠 ' : '옮겨 '}담았어요.`;
}
