import { direction, distanceKm, distanceLabel } from '../geo';
import { WITH } from '../words';
import type { CityCentre } from './cities';
import { citiesOf, whereIs } from './cities';
import type { Trip, TripPlace } from './types';
import { CHECK_ITEMS } from './types';

/** "3월 2일 월요일", so many days after the first */
export function dayLabel(first: string, days: number) {
  const [year = 0, month = 1, day = 1] = first.split('-').map(Number);
  const date = new Date(year, month - 1, day + days);
  const weekday = '일월화수목금토'[date.getDay()] ?? '';
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${weekday}요일`;
}

/** "2027년 3월 2일" */
export const longDate = (date: string) => {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return `${year}년 ${month}월 ${day}일`;
};

/** What the user pastes into their own AI. Places are numbered through all days. */
export function buildQuestion(trip: Trip, centres: readonly CityCentre[] = []) {
  const { days, date, companion } = trip;
  const cities = citiesOf(days.flat());
  // The first line names the city. A place says its own only where that does not.
  const nameOf = (place: TripPlace) => {
    const where = whereIs(place, centres);
    const isSaid = place.name.includes(where) || (cities.length === 1 && cities[0] === where);
    return isSaid ? place.name : `${place.name}, ${where}`;
  };
  let number = 0;
  const route = days.map((day, i) => {
    const title = `${i + 1}일차${date && ` (${dayLabel(date, i)})`}`;
    const places = day.flatMap((place, at) => {
      const next = day[at + 1];
      const line = `[${++number}] ${nameOf(place)}`;
      return next
        ? [line, `↓ ${direction(place, next)}으로 ${distanceLabel(distanceKm(place, next))}`]
        : [line];
    });
    return [title, ...places].join('\n');
  });
  const items = CHECK_ITEMS.filter((item) => trip.items.includes(item.key));
  const intro = [
    `${date && `${longDate(date)}부터 `}${days.length}일 동안 ${cities.join(', ')}에서 여행해요.`,
    companion && `${WITH[companion]} 가요.`,
  ];
  const hasWays = days.some((day) => day.length > 1);
  return [
    `${intro.filter(Boolean).join(' ')}\n아래 일정과 코스를 웹에서 검색해 점검해 주세요.${hasWays ? '\n↓ 옆에는 다음 장소까지의 방향과 직선거리를 적었어요.' : ''}`,
    ...route,
    `코스에서 확인할 것
- 장소를 도는 순서가 괜찮은지
- 왔던 길을 되돌아가거나 멀리 돌아가는 곳이 있는지
- 날짜별 일정을 하루 안에 다 돌 수 있는지`,
    ...(items.length
      ? [`장소마다 확인할 것\n${items.map((item) => `- ${item.label}`).join('\n')}`]
      : []),
    `지켜 주세요
- 공식 사이트를 먼저 보고, 확인한 날짜와 출처 링크를 적어 주세요.
- 확인하지 못한 것은 추측하지 말고 "확인 못 함"이라고 적어 주세요.
- 지점이 여러 곳이거나 이름이 같은 곳이 있으면, 앞뒤 장소와의 방향과 거리를 보고 맞는 곳을 고른 뒤, 어느 곳을 골랐는지 적어 주세요.
- 순서를 바꾸는 편이 나으면 이유와 함께 제안만 해 주세요.
- 답변은 코스 점검부터 날짜별로 써 주세요. 예: 1일차: 내용
- 그다음 장소마다 한 줄로 쓰고, 줄 앞에 장소 번호를 붙여 주세요. 예: [1] 내용`,
  ].join('\n\n');
}

/**
 * `[1]` at the start of a line, also as a list item, a heading or in bold. What it says ends where
 * the next place, a day or the check of the course begins.
 */
const NUMBERED =
  /^[\s*#-]*\[(\d+)\][*:\s]*([\s\S]*?)(?=^[\s*#-]*(?:\[\d+\]|\d+일차[*\s]*(?:[:(]|$)|코스 점검)|$(?![\s\S]))/gm;

/**
 * The notes of an answer by place ID. `asked` has the numbered places: the route may have changed
 * since the question was copied.
 */
export function readAnswer(answer: string, asked: readonly number[]): Record<string, string> {
  const notes: Record<string, string> = {};
  for (const [, number, content = ''] of answer.replaceAll('\r\n', '\n').matchAll(NUMBERED)) {
    const id = asked[Number(number) - 1];
    const note = content.replaceAll('**', '').trim();
    if (id === undefined || !note) continue;
    notes[id] = notes[id] ? `${notes[id]}\n${note}` : note;
  }
  return notes;
}
