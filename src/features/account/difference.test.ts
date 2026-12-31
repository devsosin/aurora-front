import { describe, expect, it } from 'vitest';
import { EMPTY_TRIP, type Trip, type TripPlace } from '../../lib/trip/types';
import { differenceOf } from './difference';

const stop = (id: number, name: string): TripPlace => ({
  id,
  name,
  category: 'sight',
  lat: 1,
  lng: 2,
  city: '오사카',
});
const [a, b, c, d] = [stop(1, '가'), stop(2, '나'), stop(3, '다'), stop(4, '라')];
const trip = (over: Partial<Trip> = {}): Trip => ({
  ...EMPTY_TRIP,
  id: 'o',
  days: [[a, b]],
  ...over,
});
const both = (mine: Partial<Trip>, theirs: Partial<Trip> = {}) => [
  differenceOf(trip(mine), trip(theirs)),
  differenceOf(trip(theirs), trip(mine)),
];

describe('what sets one version apart', () => {
  it('names the places that only one has, two at most', () => {
    expect(
      both({ days: [[a, b, c, d, stop(5, '마')]] }, { days: [[a, b, stop(6, '바')]] }),
    ).toEqual(['여기에만 있는 곳: 다, 라 외 1곳', '여기에만 있는 곳: 바']);
  });

  it('counts places without a day too', () => {
    expect(both({ places: [{ ...c, authorCount: 1, reason: null }] })).toEqual([
      '여기에만 있는 곳: 다',
      '여기에만 있는 곳은 없어요',
    ]);
  });

  it.each<[string, Partial<Trip>, Partial<Trip>, string[]]>([
    [
      'another day',
      { days: [[a], [b]] },
      { days: [[a, b], []] },
      ['2일차에 있는 곳: 나', '1일차에 있는 곳: 나'],
    ],
    [
      'no day',
      { days: [[a]], places: [{ ...b, authorCount: 1, reason: null }] },
      {},
      ['날짜 미정인 곳: 나', '1일차에 있는 곳: 나'],
    ],
    ['the order', { days: [[b, a]] }, {}, ['1일차 순서: 나 → 가', '1일차 순서: 가 → 나']],
    [
      'a memo',
      { notes: { 1: '저녁에 가기' } },
      {},
      ["'가' 메모: 저녁에 가기", "'가' 메모가 없어요"],
    ],
    ['the dates', { date: '2027-01-02' }, {}, ['여행 날짜가 달라요', '여행 날짜가 달라요']],
    ['the name', { name: '봄' }, {}, ['일정 이름이 달라요', '일정 이름이 달라요']],
    [
      'who comes along',
      { companion: 'friends' },
      {},
      ['함께 가는 사람: 친구와', '함께 가는 사람을 고르지 않았어요'],
    ],
    [
      'the question for the AI',
      { answer: '좋아요' },
      {},
      ['AI에게 확인할 내용이 달라요', 'AI에게 확인할 내용이 달라요'],
    ],
  ])('says %s', (_, mine, theirs, lines) => {
    expect(both(mine, theirs)).toEqual(lines);
  });
});
