import { showNews } from '../components/toast';
import { getTrips } from '../lib/trip/store';

const KEY = 'aurora-knows-kept';

/**
 * What was saved before "저장" became a part of the trip is there now: said once, to whoever has
 * something saved when this version opens for the first time.
 */
export function tellWhereSavedIs() {
  try {
    if (localStorage.getItem(KEY) !== null) return;
    localStorage.setItem(KEY, '1');
  } catch {
    return; // It would be said each time.
  }
  const { places, routes } = getTrips();
  if (places.length + routes.length === 0) return;
  showNews("저장한 장소와 코스는 이제 '내 일정'에 있어요.");
}
