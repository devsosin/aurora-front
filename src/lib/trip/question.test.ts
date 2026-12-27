import { expect, it } from 'vitest';
import { stop } from '../../test/fixtures';
import { buildQuestion, readAnswer } from './question';
import { EMPTY_TRIP } from './types';

const days = [[stop(11, '탑', { lat: 1.0110000000000001 }), stop(12, '공원')], [stop(13, '시장')]];

it('asks about the numbered places of all days', () => {
  const question = buildQuestion({
    ...EMPTY_TRIP,
    days,
    date: '2027-02-28',
    companion: 'parents',
    items: ['rain'],
  });
  expect(question).toContain('2027-02-28부터 가상시에서 2일 동안 여행해요. 부모님과 가요.');
  expect(question).toContain('1일차 (2월 28일 일요일)\n[1] 탑 (1.011, 1)\n[2] 공원');
  expect(question).toContain('2일차 (3월 1일 월요일)\n[3] 시장');
  expect(question).toContain('확인할 것\n- 비가 올 때 대신 갈 곳\n\n');
});

it('says where the places are when a day goes through several cities', () => {
  const dayTrip = [[stop(11, '성'), stop(12, '절', { city: '옛시' }), stop(13, '역')]];
  const question = buildQuestion({ ...EMPTY_TRIP, days: dayTrip });
  expect(question).toMatch(/^가상시, 옛시에서 1일 동안 여행해요\.\n/);
  expect(question).toContain(
    '[1] 성 (가상시, 1.011, 1)\n[2] 절 (옛시, 1.012, 1)\n[3] 역 (가상시, 1.013, 1)',
  );
});

it('leaves out what the user did not say', () => {
  const question = buildQuestion({ ...EMPTY_TRIP, days, items: [] });
  expect(question).toMatch(/^가상시에서 2일 동안 여행해요\.\n/);
  expect(question).toContain('\n\n1일차\n');
  expect(question).not.toContain('확인할 것');
});

it('reads an answer, however the lines are marked', () => {
  const answer =
    '확인했어요.\n\n[1] 9시부터\n- **[2]** **무료**\n  https://park.example\r\n### [3]: 월요일 휴무\n[9] 없는 곳\n[1] 예약 필요';
  expect(readAnswer(answer, [11, 12, 13])).toEqual({
    11: '9시부터\n예약 필요',
    12: '무료\n  https://park.example',
    13: '월요일 휴무',
  });
  expect(readAnswer('번호 없이 쓴 답', [11])).toEqual({});
});
