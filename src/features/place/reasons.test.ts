import { expect, it } from 'vitest';
import { reason } from '../../test/fixtures';
import { inServerOrder, lastPage, warningsOf } from './reasons';

it('orders by companion, then puts lines that advise against the place last', () => {
  const reasons = [
    reason('비추천', { companions: ['kids'] }),
    reason('누구나'),
    reason('아이도 좋아함', { companions: ['kids'] }),
  ];
  expect(inServerOrder(reasons, 'kids').map((r) => r.text)).toEqual([
    '아이도 좋아함',
    '비추천',
    '누구나',
  ]);
  expect(inServerOrder(reasons).map((r) => r.text)).toEqual(['누구나', '아이도 좋아함', '비추천']);
});

it('warns with one line per companion, the wanted one first', () => {
  const warnings = warningsOf(
    [
      reason('비추천 하나', { companions: ['kids', 'parents'] }),
      reason('비추천 둘', { companions: ['kids'] }),
      reason('누군지 모르는 비추천'),
    ],
    'parents',
  );
  expect(warnings.map((w) => [w.companion, w.reason.text])).toEqual([
    ['parents', '비추천 하나'],
    ['kids', '비추천 하나'],
  ]);
});

it.each([1, 10, 11, 50, 51, 101, 161])('finds a full last page of %i reasons', (count) => {
  const { page, pageSize } = lastPage(count);
  expect(pageSize).toBeLessThanOrEqual(50);
  expect((page + 1) * pageSize).toBeGreaterThanOrEqual(count);
  expect(count - page * pageSize).toBeGreaterThanOrEqual(Math.min(count, 25));
});
