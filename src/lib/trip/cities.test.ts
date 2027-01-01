import { expect, it } from 'vitest';
import { pin } from '../../test/fixtures';
import { cityAt } from './cities';

const 제주 = { city: '제주', lat: 33.38, lng: 126.55 };
const OSAKA = { city: '오사카', lat: 34.669, lng: 135.503 };
/** 38 km east of the middle of 제주 */
const peak = pin(1, '성산일출봉', { lat: 33.458, lng: 126.942 });

it('finds a stop anywhere on 제주 in it, also in a course of another city', () => {
  expect(cityAt(peak, [OSAKA, 제주], '부산')).toBe('제주');
});

it('reaches 20 km around every other city', () => {
  const deer = pin(2, '사슴공원', { lat: 34.685, lng: 135.843 });
  expect(cityAt(deer, [OSAKA, 제주], '교토')).toBe('교토');
});
