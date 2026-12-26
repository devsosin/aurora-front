import { expect, it } from 'vitest';
import { label } from '../test/seasons';
import { bySeason, seasonLine, seasonName, seasonNote, seasonPlaces } from './seasons';

const SCHEDULE = '행사 기간은 해마다 다르니 가기 전에 확인하세요.';
const ICE = '제철이 아니면 냉동 망고가 나올 수 있어요.';

it.each([
  ['봄 벚꽃', '벚꽃', '벚꽃 보기 좋은 곳', '개화 시기는 해마다 다르니 가기 전에 확인하세요.'],
  ['가을 단풍', '단풍', '단풍 보기 좋은 곳', '단풍 시기는 해마다 다르니 가기 전에 확인하세요.'],
  ['겨울 일루미네이션', '겨울 일루미네이션', '겨울 일루미네이션을 볼 수 있는 곳', SCHEDULE],
  ['겨울 크리스마스 마켓', '크리스마스 마켓', '크리스마스 마켓이 열리는 곳', SCHEDULE],
  ['겨울 새해 불꽃놀이', '새해 불꽃놀이', '새해 불꽃놀이를 볼 수 있는 곳', SCHEDULE],
  ['여름 맥주 축제', '여름 맥주 축제', '여름 맥주 축제가 열리는 곳', SCHEDULE],
  ['여름 생망고 빙수', '생망고 빙수', '생망고 빙수를 먹을 수 있는 곳', ICE],
  [
    '겨울 설경',
    '겨울 설경',
    '겨울 설경 즐기기 좋은 곳',
    '시기는 해마다 다르니 가기 전에 확인하세요.',
  ],
])('words %s', (key, name, places, note) => {
  expect([seasonName(key), seasonPlaces(key), seasonNote(key)]).toEqual([name, places, note]);
});

it('says the labels of a place in one line', () => {
  expect(seasonLine([])).toBe('');
  expect(seasonLine([label('봄', '벚꽃', 3)])).toBe('3명이 벚꽃 이야기를 남겼어요');
  expect(seasonLine([label('겨울', '크리스마스 마켓', 3), label('겨울', '일루미네이션', 2)])).toBe(
    '크리스마스 마켓 3명, 겨울 일루미네이션 2명',
  );
});

it('orders seasons as in the year', () => {
  const seasons = bySeason([label('겨울', '일루미네이션', 2), label('봄', '벚꽃', 3)]);
  expect(seasons.map(({ when }) => when)).toEqual(['봄', '겨울']);
});
