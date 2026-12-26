import type { PickedPlace, SeasonLabel, SeasonalPlaces } from './api/types';

const SEASONS = ['봄', '여름', '가을', '겨울'];

/** "봄 벚꽃": in the URL. People see `seasonName`. */
export const seasonKey = ({ when, what }: Pick<SeasonLabel, 'when' | 'what'>) => `${when} ${what}`;

/** Which labels there are is up to the API: here only the form counts. */
export const isSeasonKey = (value: unknown): value is string =>
  typeof value === 'string' && SEASONS.some((when) => value.startsWith(`${when} `));

/** Always the same one: it is a dependency of memos. */
const NO_PLACES: PickedPlace[] = [];

/** The places of the chosen label. Older servers send no labels. */
export const placesInSeason = (seasonal: SeasonalPlaces[] | undefined, key: string | undefined) =>
  seasonal?.find((group) => seasonKey(group) === key)?.places ?? NO_PLACES;

/** How a label is shown and what its places are called, by key. Without the season where it is clear. */
const LABELS: Record<string, { name: string; places: string } | undefined> = {
  '봄 벚꽃': { name: '벚꽃', places: '벚꽃 보기 좋은 곳' },
  '가을 단풍': { name: '단풍', places: '단풍 보기 좋은 곳' },
  '겨울 일루미네이션': {
    name: '겨울 일루미네이션',
    places: '겨울 일루미네이션을 볼 수 있는 곳',
  },
  '겨울 크리스마스 마켓': { name: '크리스마스 마켓', places: '크리스마스 마켓이 열리는 곳' },
  '겨울 새해 불꽃놀이': { name: '새해 불꽃놀이', places: '새해 불꽃놀이를 볼 수 있는 곳' },
  '여름 맥주 축제': { name: '여름 맥주 축제', places: '여름 맥주 축제가 열리는 곳' },
  '여름 생망고 빙수': { name: '생망고 빙수', places: '생망고 빙수를 먹을 수 있는 곳' },
};

export const seasonName = (key: string) => LABELS[key]?.name ?? key;

/** Always ends with "곳". */
export const seasonPlaces = (key: string) => LABELS[key]?.places ?? `${key} 즐기기 좋은 곳`;

/** One line: "3명이 벚꽃 이야기를 남겼어요", or "크리스마스 마켓 3명, 겨울 일루미네이션 2명". */
export function seasonLine(seasons: SeasonLabel[]) {
  const [first] = seasons;
  if (!first) return '';
  if (seasons.length === 1) {
    return `${first.authorCount}명이 ${seasonName(seasonKey(first))} 이야기를 남겼어요`;
  }
  return seasons
    .map((label) => `${seasonName(seasonKey(label))} ${label.authorCount}명`)
    .join(', ');
}

/** What to know about the time, by a word in the label. The first that fits counts. */
const NOTES: [RegExp, string][] = [
  [/벚꽃/, '개화 시기는 해마다 다르니 가기 전에 확인하세요.'],
  [/단풍/, '단풍 시기는 해마다 다르니 가기 전에 확인하세요.'],
  [/일루미네이션|마켓|불꽃놀이|축제/, '행사 기간은 해마다 다르니 가기 전에 확인하세요.'],
  [/망고/, '제철이 아니면 냉동 망고가 나올 수 있어요.'],
];
const OTHER_NOTE = '시기는 해마다 다르니 가기 전에 확인하세요.';

export const seasonNote = (what: string) =>
  NOTES.find(([word]) => word.test(what))?.[1] ?? OTHER_NOTE;

/** The labels of a place by season, in the order of the year. */
export const bySeason = <T extends SeasonLabel>(labels: T[]) =>
  SEASONS.map((when) => ({ when, labels: labels.filter((label) => label.when === when) })).filter(
    (season) => season.labels.length > 0,
  );
