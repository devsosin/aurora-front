import { WITH } from '../words';
import { citiesOf } from './cities';
import type { Trip, TripPlace } from './types';
import { CHECK_ITEMS } from './types';

/** "3월 2일 월요일", so many days after the first */
export function dayLabel(first: string, days: number) {
  const [year = 0, month = 1, day = 1] = first.split('-').map(Number);
  const date = new Date(year, month - 1, day + days);
  const weekday = '일월화수목금토'[date.getDay()] ?? '';
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${weekday}요일`;
}

/** About a metre: the stored numbers have a long tail. */
const short = (degrees: number) => Number(degrees.toFixed(5));

/** What the user pastes into their own AI. Places are numbered through all days. */
export function buildQuestion(trip: Trip) {
  const { days, date, companion } = trip;
  const cities = citiesOf(days.flat());
  // Of several cities each place says its own: names alone can be anywhere.
  const cityOf = (place: TripPlace) => (cities.length > 1 ? `${place.city}, ` : '');
  let number = 0;
  const route = days.map((day, i) => {
    const title = `${i + 1}일차${date && ` (${dayLabel(date, i)})`}`;
    const places = day.map(
      (p) => `[${++number}] ${p.name} (${cityOf(p)}${short(p.lat)}, ${short(p.lng)})`,
    );
    return [title, ...places].join('\n');
  });
  const items = CHECK_ITEMS.filter((item) => trip.items.includes(item.key));
  const intro = [
    `${date && `${date}부터 `}${days.length}일 동안 ${cities.join(', ')}에서 여행해요.`,
    companion && `${WITH[companion]} 가요.`,
  ];
  return [
    `${intro.filter(Boolean).join(' ')}\n아래 일정을 웹에서 검색해 점검해 주세요.`,
    ...route,
    ...(items.length ? [`확인할 것\n${items.map((item) => `- ${item.label}`).join('\n')}`] : []),
    `지켜 주세요
- 공식 사이트를 먼저 보고, 확인한 날짜와 출처 링크를 적어 주세요.
- 확인하지 못한 것은 추측하지 말고 "확인 못 함"이라고 적어 주세요.
- 순서를 바꾸는 편이 나으면 이유와 함께 제안만 해 주세요.
- 답변은 장소마다 한 줄로 쓰고, 줄 앞에 장소 번호를 붙여 주세요. 예: [1] 내용`,
  ].join('\n\n');
}

/** `[1]` at the start of a line, also as a list item, a heading or in bold */
const NUMBERED = /^[\s*#-]*\[(\d+)\][*:\s]*([\s\S]*?)(?=^[\s*#-]*\[\d+\]|$(?![\s\S]))/gm;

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
