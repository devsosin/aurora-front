// Small and made up: no collected data in this public repository.
import type {
  City,
  CityRoute,
  MapPickedPlace,
  MapPicksPage,
  PickedPlace,
  PlacePin,
  PicksPage,
  PlaceDetail,
  PlaceFact,
  Reason,
  View,
  ViewStatus,
} from '../lib/api/types';
import type { SavedPlace, Trip, TripData, TripPlace } from '../lib/trip/types';
import { EMPTY_TRIP } from '../lib/trip/types';

type Picks = PicksPage & Pick<MapPicksPage, 'center'>;

const VIEWS: View[] = ['top', 'first', 'parents', 'kids', 'couple', 'friends', 'solo', 'repeat'];

export const status = (view: View, open = true): ViewStatus => ({
  view,
  open,
  closedReason: open ? null : { code: 'NOT_ENOUGH_AUTHORS', message: '작성자가 적습니다.' },
  authorCount: 40,
  placeCount: 2,
});

export const city = (name: string, country: string, open: View[]): City => ({
  city: name,
  country,
  lat: 1,
  lng: 1,
  articleCount: 50,
  authorCount: 40,
  placeCount: 30,
  views: VIEWS.map((view) => status(view, open.includes(view))),
});

export const reason = (text: string, over: Partial<Reason> = {}): Reason => ({
  text,
  articleId: 1,
  sourceUrl: 'https://blog.example/1',
  companions: [],
  ...over,
});

export const picked = (id: number, name: string, over: Partial<PickedPlace> = {}): PickedPlace => ({
  id,
  name,
  category: '관광명소',
  lat: 1 + id / 1000,
  lng: 1,
  authorCount: 12,
  reason: reason(`${name}에 가는 이유.`),
  companions: [],
  ...over,
});

export const pin = (id: number, name: string, over: Partial<PlacePin> = {}): PlacePin => ({
  id,
  name,
  category: '관광명소',
  lat: 1 + id / 1000,
  lng: 1,
  ...over,
});

export const cityRoute = (
  articleId: number,
  stops: (PlacePin | null)[],
  over: Partial<CityRoute> = {},
): CityRoute => ({
  articleId,
  sourceUrl: `https://blog.example/${articleId}`,
  companions: [],
  duration: null,
  stops: stops.map((place) => ({ place })),
  ...over,
});

/** Answers for a city, and for the map with its middle there */
export const picks = (
  places: (PickedPlace & Partial<MapPickedPlace>)[],
  over: Partial<Picks> = {},
): Picks => ({
  city: '가상시',
  center: { name: '가상시', city: '가상시' },
  view: status('top'),
  places,
  hasMore: false,
  total: places.length,
  ...over,
});

export const place = (over: Partial<PlaceDetail> = {}): PlaceDetail => ({
  id: 9001,
  name: '바람 언덕',
  aliases: [],
  category: '관광명소',
  lat: 1,
  lng: 1,
  themes: [],
  authorCount: 20,
  inCity: null,
  reasons: [reason('바람이 시원해요.')],
  articles: [],
  ...over,
});

export const fact = (over: Partial<PlaceFact> = {}): PlaceFact => ({
  kind: 'paused',
  text: '지붕을 고치고 있어요.',
  startsOn: null,
  endsOn: null,
  sourceUrl: 'https://news.example/1',
  sourceLabel: '휴관 기사 보기',
  checkedOn: '2026-12-27',
  ...over,
});

/** A place of the user's trip */
export const stop = (id: number, name: string, over: Partial<TripPlace> = {}): TripPlace => ({
  ...pin(id, name),
  city: '가상시',
  ...over,
});

/** What the browser kept in version 1: a trip per city */
export function keepOld(trips: Record<string, unknown>) {
  localStorage.clear();
  localStorage.setItem('aurora-trips', JSON.stringify({ version: 1, trips }));
  window.dispatchEvent(new StorageEvent('storage'));
}

/** What version 2 kept: places without a day, and courses, for all trips */
export function keepVersion2(data: Partial<TripData> & Pick<Partial<Trip>, 'places' | 'routes'>) {
  localStorage.setItem(
    'aurora-trips-v2',
    JSON.stringify({ version: 2, trips: [], currentId: '', places: [], routes: [], ...data }),
  );
  window.dispatchEvent(new StorageEvent('storage'));
}

/** Trips as they are kept now. The first one is open. Their IDs are `t1`, `t2` and so on. */
export function keepTrips(...trips: Partial<Trip>[]) {
  const all = trips.map((trip, i) => ({ ...EMPTY_TRIP, id: `t${i + 1}`, ...trip }));
  localStorage.setItem(
    'aurora-trips-v3',
    JSON.stringify({ version: 3, trips: all, currentId: all[0]?.id ?? '' }),
  );
  window.dispatchEvent(new StorageEvent('storage'));
}

export const undated = (id: number, name: string, over: Partial<SavedPlace> = {}): SavedPlace => ({
  ...pin(id, name),
  city: '가상시',
  authorCount: 1,
  reason: null,
  ...over,
});

/** What it keeps now */
export const kept = () =>
  JSON.parse(localStorage.getItem('aurora-trips-v3') ?? '{"trips":[],"currentId":""}') as TripData;
export const keptTrip = () => kept().trips.find(({ id }) => id === kept().currentId);
