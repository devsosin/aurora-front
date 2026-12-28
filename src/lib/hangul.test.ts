import { expect, it } from 'vitest';
import { hasTyped } from './hangul';

it.each(['ㅇ', '오', '옷', '오사', '오샄', '오사카', '사카', ' 오사 카'])(
  'finds 오사카 with %s',
  (typed) => {
    expect(hasTyped('오사카', typed)).toBe(true);
  },
);

it('finds nothing else', () => {
  expect(hasTyped('오사카', '오사가')).toBe(false);
  expect(hasTyped('교토', '도쿄')).toBe(false);
});
