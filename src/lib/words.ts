import type { Companion, DayTrip, Reason, View } from './api/types';

export const WITH: Record<Companion, string> = {
  parents: '부모님과',
  kids: '아이와',
  couple: '연인과',
  friends: '친구와',
  solo: '혼자',
};

export const VIEW_LABEL: Record<View, string> = {
  top: '추천',
  first: '첫 방문',
  ...WITH,
  repeat: '재방문',
};

export const isView = (value: unknown): value is View =>
  typeof value === 'string' && Object.hasOwn(VIEW_LABEL, value);

export const isCompanion = (value: unknown): value is Companion =>
  typeof value === 'string' && Object.hasOwn(WITH, value);

export const companionOf = (view: View): Companion | undefined =>
  isCompanion(view) ? view : undefined;

/** The API's names have no spaces. */
export const durationLabel = (duration: string) =>
  duration.replace(/박(?=\d)/, '박 ').replace('이상', ' 이상');

const CATEGORY_LABEL: Record<string, string> = {
  관광명소: '명소',
  쇼핑몰: '쇼핑',
  교통시설: '교통',
};

export const categoryLabel = (category: string) => CATEGORY_LABEL[category] ?? category;

/** `count`: with the places that have no day yet */
export const countLabel = (days: readonly unknown[][], count = days.flat().length) =>
  `${days.length}일, ${count}곳`;

/** `where`: for a list with places of several cities and regions */
export const placeMeta = (category: string, authorCount: number, where?: string | null) =>
  [where, categoryLabel(category), authorCount > 0 && `${authorCount}명이 다녀왔어요`]
    .filter(Boolean)
    .join(', ');

/** Of the page of a place. Straight, and it says so: the way there is longer. */
export const dayTripLabel = ({ distanceKm }: DayTrip, city: string) =>
  `당일치기 · ${city} 도심에서 직선거리 ${distanceKm}km`;

/** All end in a vowel: '나' and '로' go with each of them. */
const BY = new Map([
  ['tour', '투어'],
  ['car', '렌터카'],
  ['train', '기차'],
  ['bus', '버스'],
]);

/** "투어나 렌터카로 많이 가요", or null when no way is known */
export function dayTripBy({ by }: DayTrip) {
  const ways = (by ?? []).flatMap((way) => BY.get(way) ?? []).slice(0, 2);
  return ways.length > 0 ? `${ways.join('나 ')}로 많이 가요` : null;
}

/** Lines come with or without a full stop: show all without. */
export const line = (text: string) => text.trim().replace(/\.$/, '');

/** "아이와 간 후기 보기", of the companion one looks for when the article has several. */
export const sourceLabel = (reason: Pick<Reason, 'companions'>, wanted?: Companion) => {
  const who = wanted && reason.companions.includes(wanted) ? wanted : reason.companions[0];
  return who ? `${WITH[who]} 간 후기 보기` : '블로그 후기 보기';
};

/** Of a place that is kept for a trip, while its day is not chosen */
export const UNDATED = '날짜 미정';

/** The page with the question for an AI, and the button that leads there */
export const CHECK_TITLE = 'AI로 일정 & 코스 점검하기';

// ── Also in the guide of a first visit, which shows them as they are on the pages ──

export const ASK_CITY = '어디로 가세요?';
export const CITY_SEARCH = '도시나 나라 이름';
export const KEEP = '일정에 담기';
export const KEPT = '담았어요';
export const GIVE_DAY = '날짜 정하기';
export const TAKE_TRIP = '내 일정으로 가져오기';
export const TRIP_TAKEN = '내 일정으로 가져왔어요';
export const QUESTION = '질문';
export const COPY_QUESTION = '질문 복사하기';
export const QUESTION_COPIED = '질문을 복사했어요';

/** `trip`: "내 일정", or which one when there are several */
export const keptIn = (trip: string) => `${trip}에 ${KEPT}`;

/** `cities`: as `cityList` has them */
export const sharedTitle = (cities: string) => `공유받은 ${cities} 일정`;
