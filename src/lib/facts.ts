import type { PlaceFact, PlaceStatus } from './api/types';

/** The most serious first */
const STATES = ['closed', 'paused', 'partial'] as const;

type StateFact = PlaceFact & { kind: PlaceStatus['kind'] };

const isState = (fact: PlaceFact): fact is StateFact => STATES.some((state) => state === fact.kind);

/** What keeps one from going there as usual, if anything does. */
export const stateOf = (facts: PlaceFact[]): StateFact | undefined => {
  const states = facts.filter(isState);
  return STATES.flatMap((kind) => states.filter((fact) => fact.kind === kind))[0];
};

/**
 * A restaurant or a cafe about which no one has looked up whether it still runs: hours, a fee or a
 * booking alone do not say so.
 */
export const isUnconfirmed = (category: string, facts: PlaceFact[]) =>
  (category === '식당' || category === '카페') &&
  !facts.some((fact) => fact.kind === 'open' || isState(fact));

/** "12월 27일", with the year when it is not this one. */
export function dateText(date: string, today = new Date()) {
  const [year = 0, month = 0, day = 0] = date.split('-').map(Number);
  return `${year === today.getFullYear() ? '' : `${year}년 `}${month}월 ${day}일`;
}

/** The state in one short line, for the lists and as the title of the notice. */
export function statusLine({ kind, endsOn }: Pick<PlaceStatus, 'kind' | 'endsOn'>, today?: Date) {
  if (kind === 'closed') return '폐업했어요';
  const until = endsOn && `${dateText(endsOn, today)}까지`;
  if (kind === 'paused') return until ? `${until} 쉬어요` : '지금은 쉬고 있어요';
  return `${until ?? '지금은'} 일부만 열어요`;
}

/** Facts of the same source and day, to name both once. */
export function bySource(facts: PlaceFact[]): PlaceFact[][] {
  const groups = new Map<string, PlaceFact[]>();
  for (const fact of facts) {
    const key = [fact.sourceUrl, fact.sourceLabel, fact.checkedOn].join('|');
    groups.set(key, [...(groups.get(key) ?? []), fact]);
  }
  return [...groups.values()];
}

/** Only web pages: the address was written by hand or by a program. */
export const sourceHref = (url: string | null) =>
  url && /^https?:\/\//i.test(url) ? url : undefined;
