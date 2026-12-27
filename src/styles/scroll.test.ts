import { globSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const sheets = globSync('src/**/*.css').map((file) => readFileSync(file, 'utf8'));

/** The rules without a rule in them */
const rules = sheets.flatMap((css) =>
  [...css.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)/g)].map(
    ([, name = '', body = '']) => ({ name: name.trim(), body }),
  ),
);

// jsdom has no layout, so this reads the rules: hidden text (absolute) far down a list that scrolls
// makes the whole page scroll, unless the list is what it is placed in.
it('places what is absolute in the box that scrolls, not in the page', () => {
  const boxes = rules.filter(({ body }) => /overflow(-y)?:[^;]*(auto|scroll)/.test(body));
  expect(boxes.map(({ name }) => name)).toEqual(expect.arrayContaining(['.panel', '.cardBody']));
  const loose = boxes.filter(({ body }) => !/position: (relative|absolute|fixed)/.test(body));
  expect(loose.map(({ name }) => name)).toEqual([]);
});
