import { NEW_TRIP, tripName } from '../lib/trip/cities';
import { lastDate, monthDay } from '../lib/trip/dates';
import { hasSeveral } from '../lib/trip/kept';
import { currentTrip, getTrips, updateTrips } from '../lib/trip/store';
import type { Trip } from '../lib/trip/types';
import type { Toast } from './toast';
import { showToast } from './toast';

const NOT_KEPT = '이 브라우저에 저장하지 못했어요. 창을 닫으면 사라져요.';

/** Runs a change, says so, and offers to undo it. */
export function tell(change: () => boolean, text: string | (() => string), more?: Toast['more']) {
  const old = getTrips();
  const kept = change();
  const said = typeof text === 'string' ? text : text();
  showToast(
    kept ? said : `${said.replace(/\.$/, '')}. ${NOT_KEPT}`,
    () => {
      updateTrips(old);
    },
    more,
  );
}

/** ". 마지막 날은 1월 19일로 바뀌었어요.", when a trip with dates got one more day */
export const longerText = (old: Trip, now: Trip) =>
  now.date && now.days.length > old.days.length
    ? `. 마지막 날은 ${monthDay(lastDate(now))}로 바뀌었어요.`
    : '';

/** "'오사카' 일정". A new one has no name to put in quotes. It always ends in "일정" */
export function nameOf(trip: Trip) {
  const name = tripName(trip, getTrips().trips);
  return name === NEW_TRIP ? name : `'${name}' 일정`;
}

/** The open trip: only with others does it need its name. */
export const nameOfOpen = () => {
  const data = getTrips();
  return hasSeveral(data) ? nameOf(currentTrip(data)) : '내 일정';
};
