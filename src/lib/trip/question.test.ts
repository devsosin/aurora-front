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
  expect(question).toContain('2027년 2월 28일부터 2일 동안 가상시에서 여행해요. 부모님과 가요.');
  expect(question).toContain('1일차 (2월 28일 일요일)\n[1] 탑\n↓ 북쪽으로 100m\n[2] 공원\n\n');
  expect(question).toContain('2일차 (3월 1일 월요일)\n[3] 시장');
  expect(question).toContain('장소마다 확인할 것\n- 비가 올 때 대신 갈 곳\n\n');
});

const OSAKA = { city: '오사카', lat: 34.669, lng: 135.503 };
const KYOTO = { city: '교토', lat: 35.004, lng: 135.767 };

it('leaves a day without a place in its order', () => {
  const [first = [], second = []] = days;
  const all = [first, [], second];
  const question = buildQuestion({ ...EMPTY_TRIP, days: all, date: '2027-02-28' });
  expect(question).toContain('2월 28일부터 3일 동안 가상시에서 여행해요.');
  expect(question).toContain('2일차 (3월 1일 월요일)\n아직 장소를 정하지 않았어요.\n\n3일차');
  expect(question).toContain('3일차 (3월 2일 화요일)\n[3] 시장');
});

it('says the city only of a place where nothing else does', () => {
  const dayTrip = [
    [stop(11, '오사카성', OSAKA), stop(12, '시장', KYOTO), stop(13, '교토 타워', KYOTO)],
    [stop(14, '시장', OSAKA)],
  ];
  const question = buildQuestion({ ...EMPTY_TRIP, days: dayTrip }, [OSAKA, KYOTO]);
  expect(question).toMatch(/^2일 동안 오사카, 교토에서 여행해요\.\n/);
  expect(question).toContain(
    '[1] 오사카성\n↓ 북동쪽으로 44.4km\n[2] 시장, 교토\n↓ 북쪽으로 50m\n[3] 교토 타워\n',
  );
  expect(question).toContain('2일차\n[4] 시장, 오사카\n\n');
});

it('says how far outside of the city a place is that is listed under it', () => {
  const deer = stop(11, '사슴공원', { city: '오사카', lat: 34.685, lng: 135.843 });
  const days = [[stop(12, '시장', OSAKA), deer]];
  const question = buildQuestion({ ...EMPTY_TRIP, days }, [KYOTO, OSAKA]);
  expect(question).toContain('[1] 시장\n');
  expect(question).toContain('[2] 사슴공원, 오사카에서 동쪽으로 31km');
  expect(buildQuestion({ ...EMPTY_TRIP, days })).toContain('[2] 사슴공원\n');
});

it('asks about the course, whatever else is chosen', () => {
  const question = buildQuestion({ ...EMPTY_TRIP, days, items: [] });
  expect(question).toContain('코스에서 확인할 것\n- 장소를 도는 순서가 괜찮은지');
});

it('leaves out what the user did not say', () => {
  const question = buildQuestion({ ...EMPTY_TRIP, days, items: [] });
  expect(question).toMatch(/^2일 동안 가상시에서 여행해요\.\n/);
  expect(question).toContain('\n\n1일차\n');
  expect(question).not.toContain('장소마다 확인할 것');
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

it('leaves what is said about the course out of the notes', () => {
  const answer =
    '## 코스 점검\n1일차: [2]부터 가세요.\n\n[1] 9시부터\n2일차에는 쉬어요\n\n**2일차**\n[2] 무료\n\n코스 점검\n2일차: 여유로워요.';
  expect(readAnswer(answer, [11, 12])).toEqual({ 11: '9시부터\n2일차에는 쉬어요', 12: '무료' });
});

it('calls all of 제주 by its name, and no other city so far from its middle', () => {
  const middle = { city: '제주', lat: 33.38, lng: 126.55 };
  const peak = stop(13, '성산일출봉', { city: '제주', lat: 33.458, lng: 126.942 });
  const question = buildQuestion({ ...EMPTY_TRIP, days: [[peak]] }, [middle]);
  expect(question).toContain('[1] 성산일출봉\n');
  expect(question).not.toContain('에서 동쪽으로');

  const elsewhere = { ...middle, city: '가상시' };
  const far = buildQuestion({ ...EMPTY_TRIP, days: [[{ ...peak, city: '가상시' }]] }, [elsewhere]);
  expect(far).toContain('[1] 성산일출봉, 가상시에서 동쪽으로 37km');
});
