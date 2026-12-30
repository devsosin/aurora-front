import { describe, expect, it, vi } from 'vitest';
import { keepVersion2, pin, stop, undated } from '../../test/fixtures';
import { tripName } from './cities';
import { lastDate, rangeLabel } from './dates';
import { loadTrips, saveTrips, takeMoved } from './storage';
import type { TravellerRoute, Trip, TripData } from './types';
import { EMPTY_DATA, EMPTY_TRIP } from './types';

const KEY_2 = 'aurora-trips-v2';
const KEY = 'aurora-trips-v3';

/** As version 2 wrote it, without what is new */
const trip = (id: string, over: Partial<Trip> = {}) =>
  Object.fromEntries(
    Object.entries({ ...EMPTY_TRIP, id, ...over }).filter(
      ([key]) => !['places', 'routes', 'opened', 'afterEnd'].includes(key),
    ),
  ) as unknown as Trip;
const at = (id: number, city: string) => stop(id, `곳${id}`, { city });
const saved = (id: number, city: string, note?: string) =>
  undated(id, `곳${id}`, { city, ...(note && { note }) });
const course = (articleId: number, city: string): TravellerRoute => ({
  articleId,
  city,
  sourceUrl: `https://blog.example/${articleId}`,
  companions: [],
  duration: null,
  stops: [pin(91, 'a'), pin(92, 'b')],
});
/** Each trip by its name, with what waits in it */
const waiting = ({ trips }: TripData) =>
  Object.fromEntries(
    trips.map((one) => [
      tripName(one, trips),
      [...one.places.map(({ id }) => id), ...one.routes.map(({ articleId }) => articleId)],
    ]),
  );

const osaka = trip('o', { days: [[at(1, '오사카')], [at(2, '교토')]], notes: { 1: '9시부터' } });
const paris = trip('p', { days: [[at(3, '파리')]] });
const places = [saved(11, '파리'), saved(12, '교토'), saved(13, '후쿠오카'), saved(14, '방콕')];
const routes = [course(101, '오사카'), course(102, '방콕')];

describe('what belonged to all trips before', () => {
  it('goes to one new trip when there is none', () => {
    keepVersion2({ places, routes });
    const data = loadTrips();
    expect(data.trips).toHaveLength(1);
    expect(data.trips[0]).toMatchObject({ places, routes, days: [], name: '' });
    expect(data.currentId).toBe(data.trips[0]?.id);
    // Nothing looks different: there is nothing to tell.
    expect(takeMoved()).toBeNull();
  });

  it('all stays in the only trip, of whatever city', () => {
    keepVersion2({ trips: [osaka], currentId: 'o', places, routes });
    const data = loadTrips();
    expect(data).toEqual({
      trips: [{ ...osaka, places, routes, opened: 2, afterEnd: '' }],
      currentId: 'o',
    });
    expect(takeMoved()).toBeNull();
  });

  it('goes to the trips of its cities, and what is left together into a new one', () => {
    keepVersion2({ trips: [osaka, paris], currentId: 'p', places, routes });
    const data = loadTrips();
    expect(waiting(data)).toEqual({
      '오사카, 교토': [12, 101],
      파리: [11],
      '후쿠오카, 방콕': [13, 14, 102],
    });
    expect(data.currentId).toBe('p');
    expect(takeMoved()).toEqual({
      hasPlaces: true,
      hasRoutes: true,
      tripIds: ['p', 'o', data.trips[2]?.id],
    });
    expect(takeMoved()).toBeNull();
  });

  it('is left in the only trip that is empty', () => {
    const plan = trip('e', { name: '봄에' });
    keepVersion2({ trips: [osaka, plan, paris], currentId: 'p', places, routes });
    expect(waiting(loadTrips())).toEqual({
      '오사카, 교토': [12, 101],
      봄에: [13, 14, 102],
      파리: [11],
    });
    // With two of them nobody can tell which one.
    localStorage.removeItem(KEY);
    keepVersion2({ trips: [plan, { ...plan, id: 'f', name: '가을에' }], places, routes });
    expect(waiting(loadTrips())).toMatchObject({ 봄에: [], 가을에: [] });
    expect(loadTrips().trips).toHaveLength(3);
  });

  it('is left in the new trip that was open', () => {
    keepVersion2({ trips: [osaka], currentId: '', places: places.slice(1, 3) });
    const data = loadTrips();
    expect(waiting(data)).toEqual({ '오사카, 교토': [12], 후쿠오카: [13] });
    expect(data.currentId).toBe(data.trips[1]?.id);
  });

  it('leaves the days of a trip with a first day as they are: that is its range', () => {
    keepVersion2({ trips: [{ ...osaka, date: '2027-01-16' }, paris], currentId: 'o', places: [] });
    const [dated, plain] = loadTrips().trips;
    expect(dated).toMatchObject({ date: '2027-01-16', days: osaka.days, notes: osaka.notes });
    expect(dated && rangeLabel(dated.date, lastDate(dated), '2026-12-30')).toBe(
      '1월 16일~17일 · 2일',
    );
    expect(plain).toMatchObject({ date: '', days: paris.days });
  });

  it('prefers the open trip, then the latest, and one that is over last', () => {
    const again = trip('a', { name: '다시', days: [[at(4, '파리')]] });
    const over = trip('b', { name: '옛날', days: [[at(5, '파리')]], date: '2020-01-01' });
    const load = (currentId: string, place = saved(11, '파리')) => {
      localStorage.removeItem(KEY);
      keepVersion2({ trips: [paris, again, over, osaka], currentId, places: [place] });
      return waiting(loadTrips());
    };
    expect(load('p')).toMatchObject({ 파리: [11], 다시: [], 옛날: [] });
    expect(load('o')).toMatchObject({ 파리: [], 다시: [11], 옛날: [] });
    // It was there in the trip that is over, and is wanted again.
    localStorage.removeItem(KEY);
    keepVersion2({ trips: [over, osaka], currentId: 'o', places: [saved(5, '파리')] });
    expect(waiting(loadTrips())).toMatchObject({ 옛날: [], 파리: [5] });
  });

  it('is not there twice when it has a day, and leaves its note', () => {
    keepVersion2({
      trips: [osaka, paris],
      currentId: 'o',
      places: [saved(1, '오사카', '예약함'), saved(3, '파리', '무료')],
    });
    const { trips } = loadTrips();
    expect(trips.flatMap((one) => one.places)).toEqual([]);
    expect(trips.map(({ notes }) => notes)).toEqual([{ 1: '9시부터\n예약함' }, { 3: '무료' }]);
  });
});

describe('the change to version 3', () => {
  const old = { trips: [osaka, paris], currentId: 'p', places, routes };

  it('happens once, and leaves the old data as it was', () => {
    keepVersion2(old);
    const text = localStorage.getItem(KEY_2);
    const first = loadTrips();
    saveTrips({ ...first, currentId: 'o' });
    keepVersion2({ ...old, places: [] }); // A tab with the old app
    expect(loadTrips()).toEqual({ ...first, currentId: 'o' });
    expect(takeMoved()).toBeNull();
    keepVersion2(old);
    expect(localStorage.getItem(KEY_2)).toBe(text);
  });

  it('ends the same in two tabs that open at once', async () => {
    keepVersion2(old);
    // Each tab has its own store. The second one reads before the first one has written.
    localStorage.removeItem(KEY);
    const mine = loadTrips();
    localStorage.removeItem(KEY);
    vi.resetModules();
    const other = await import('./store');
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(other.getTrips()).toEqual(loadTrips());
    expect(waiting(other.getTrips())).toEqual(waiting(mine));
  });

  it('is done again when it could not be written', () => {
    localStorage.setItem(KEY_2, JSON.stringify({ version: 2, ...old }));
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(loadTrips().trips).toHaveLength(3);
    write.mockRestore();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(loadTrips().trips).toHaveLength(3);
    expect(localStorage.getItem(KEY)).not.toBeNull();
  });

  it('loses only what is broken', () => {
    localStorage.setItem(
      KEY_2,
      JSON.stringify({
        version: 2,
        trips: [osaka, { id: 'x', days: 'none' }, 7],
        currentId: 'gone',
        places: [saved(12, '교토'), { id: 3 }, null, pin(5, 'no city')],
        routes: [course(101, '오사카'), { ...course(102, '방콕'), stops: [] }],
      }),
    );
    expect(waiting(loadTrips())).toEqual({ '오사카, 교토': [12, 101], '새 일정': [] });
  });

  it.each(['{cut off', '[]', '{"version":9}'])('leaves %s alone', (text) => {
    localStorage.setItem(KEY_2, text);
    expect(loadTrips()).toEqual(EMPTY_DATA);
    saveTrips(EMPTY_DATA);
    expect(localStorage.getItem(KEY_2)).toBe(text);
  });

  it('is done again from the old data when the new one is unreadable', () => {
    keepVersion2(old);
    localStorage.setItem(KEY, '{cut off');
    expect(loadTrips().trips).toHaveLength(3);
    expect(localStorage.getItem('aurora-trips-v3-unread')).toBe('{cut off');
  });
});
