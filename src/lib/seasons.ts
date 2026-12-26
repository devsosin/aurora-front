import type { PickedPlace, SeasonLabel, SeasonalPlaces } from './api/types';

const SEASONS = ['봄', '여름', '가을', '겨울'];

/** "봄 벚꽃": on the buttons, and in the URL */
export const seasonKey = ({ when, what }: Pick<SeasonLabel, 'when' | 'what'>) => `${when} ${what}`;

/** Which labels there are is up to the API: here only the form counts. */
export const isSeasonKey = (value: unknown): value is string =>
  typeof value === 'string' && SEASONS.some((when) => value.startsWith(`${when} `));

/** Always the same one: it is a dependency of memos. */
const NO_PLACES: PickedPlace[] = [];

/** The places of the chosen label. Older servers send no labels. */
export const placesInSeason = (seasonal: SeasonalPlaces[] | undefined, key: string | undefined) =>
  seasonal?.find((group) => seasonKey(group) === key)?.places ?? NO_PLACES;

/** One line: "봄 벚꽃, 3명이 이야기함", or "겨울 크리스마스 마켓 3명, 조명 2명". */
export function seasonLine(seasons: SeasonLabel[]) {
  const [first] = seasons;
  if (!first) return '';
  if (seasons.length === 1) return `${seasonKey(first)}, ${first.authorCount}명이 이야기함`;
  return seasons
    .map((label, i) => {
      const name = label.when === seasons[i - 1]?.when ? label.what : seasonKey(label);
      return `${name} ${label.authorCount}명`;
    })
    .join(', ');
}

/** What to know about the time, by a word in the label. The first that fits counts. */
const NOTES: [RegExp, string][] = [
  [/벚꽃|라벤더/, '꽃 피는 때는 해마다 달라요. 가기 전에 확인하세요.'],
  [/단풍/, '단풍 드는 때는 해마다 달라요. 가기 전에 확인하세요.'],
  [/설경/, '눈 쌓이는 때는 해마다 달라요. 가기 전에 확인하세요.'],
  [/망고/, '생망고가 나오는 때는 해마다 달라요. 철이 아니면 냉동 망고를 쓰기도 해요.'],
  [/마켓|조명|불꽃|축제|스케이트/, '여는 날은 해마다 달라요. 가기 전에 확인하세요.'],
];
const OTHER_NOTE = '가기 전에 때가 맞는지 확인하세요.';

export const seasonNote = (what: string) =>
  NOTES.find(([word]) => word.test(what))?.[1] ?? OTHER_NOTE;

/** The labels of a place by season, in the order of the year. */
export const bySeason = <T extends SeasonLabel>(labels: T[]) =>
  SEASONS.map((when) => ({ when, labels: labels.filter((label) => label.when === when) })).filter(
    (season) => season.labels.length > 0,
  );
