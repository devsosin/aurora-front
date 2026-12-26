import { expect, it } from 'vitest';
import { label } from '../test/seasons';
import { bySeason, seasonLine, seasonNote } from './seasons';

it('says a label in one line, and names a season once', () => {
  expect(seasonLine([])).toBe('');
  expect(seasonLine([label('봄', '벚꽃', 3)])).toBe('봄 벚꽃, 3명이 이야기함');
  expect(seasonLine([label('봄', '벚꽃', 3), label('가을', '단풍', 2)])).toBe(
    '봄 벚꽃 3명, 가을 단풍 2명',
  );
  expect(seasonLine([label('겨울', '크리스마스 마켓', 3), label('겨울', '조명', 2)])).toBe(
    '겨울 크리스마스 마켓 3명, 조명 2명',
  );
});

it.each([
  ['벚꽃', '꽃 피는 때는 해마다 달라요. 가기 전에 확인하세요.'],
  ['단풍', '단풍 드는 때는 해마다 달라요. 가기 전에 확인하세요.'],
  ['새해 불꽃놀이', '여는 날은 해마다 달라요. 가기 전에 확인하세요.'],
  ['크리스마스 마켓', '여는 날은 해마다 달라요. 가기 전에 확인하세요.'],
  ['조명·장식', '여는 날은 해마다 달라요. 가기 전에 확인하세요.'],
  ['맥주 축제', '여는 날은 해마다 달라요. 가기 전에 확인하세요.'],
  ['생망고', '생망고가 나오는 때는 해마다 달라요. 철이 아니면 냉동 망고를 쓰기도 해요.'],
  ['처음 보는 것', '가기 전에 때가 맞는지 확인하세요.'],
])('has a note on the time of %s', (what, note) => {
  expect(seasonNote(what)).toBe(note);
});

it('orders seasons as in the year', () => {
  const seasons = bySeason([label('겨울', '조명', 2), label('봄', '벚꽃', 3)]);
  expect(seasons.map(({ when }) => when)).toEqual(['봄', '겨울']);
});
