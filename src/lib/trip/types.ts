import type { Companion, PlacePin } from '../api/types';

/** What to ask an AI about before leaving, in the order of the question */
export const CHECK_ITEMS = [
  { key: 'hours', label: '영업시간과 휴무일' },
  { key: 'book', label: '예약과 입장권' },
  { key: 'way', label: '장소 사이 이동 방법과 시간' },
  { key: 'closed', label: '임시 휴업, 공사, 행사' },
  { key: 'rain', label: '비가 올 때 대신 갈 곳' },
] as const;

export type CheckItem = (typeof CHECK_ITEMS)[number]['key'];

/** The city belongs to the place: a day and a trip can have places of several. */
export interface TripPlace extends PlacePin {
  /** As the API spells it, for the page of the place */
  city: string;
}

/** A trip that the user plans. A place is in it at most once. */
export interface Trip {
  /** Made in the browser and never changed. Empty only in `EMPTY_TRIP` */
  id: string;
  /** Given by the user. Empty: the trip goes by its cities */
  name: string;
  /** No day is empty */
  days: TripPlace[][];
  /** By place ID, only of places in `days` */
  notes: Record<string, string>;
  /** First day, `YYYY-MM-DD`, or empty */
  date: string;
  companion: Companion | null;
  items: CheckItem[];
  /** The pasted answer of the AI */
  answer: string;
  /** Place IDs in the order they were numbered when the question was copied */
  asked: number[];
}

/** The order of places in someone's blog post. Never made up. */
export interface TravellerRoute {
  articleId: number;
  city: string;
  sourceUrl: string;
  companions: Companion[];
  duration: string | null;
  stops: PlacePin[];
}

/**
 * Kept without a day ("날짜 미정"), for all trips. One that is also in the current trip shows only
 * there.
 */
export interface SavedPlace extends PlacePin {
  city: string;
  authorCount: number;
  reason: string | null;
  /** What was written about it while it was on a day. The version before this one leaves it out */
  note?: string;
}

/** Saved things are kept whole: there is no request for them by ID. */
export interface TripData {
  trips: Trip[];
  /** Where new places go. Empty: a new trip, which is kept from its first place on */
  currentId: string;
  places: SavedPlace[];
  routes: TravellerRoute[];
}

export const EMPTY_TRIP: Trip = {
  id: '',
  name: '',
  days: [],
  notes: {},
  date: '',
  companion: null,
  items: ['hours', 'book', 'way', 'closed'],
  answer: '',
  asked: [],
};

export const EMPTY_DATA: TripData = { trips: [], currentId: '', places: [], routes: [] };
